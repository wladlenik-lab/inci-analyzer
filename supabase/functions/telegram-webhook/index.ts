// @ts-nocheck
// Supabase Edge Function: Telegram Webhook — Stars payments + bot menu commands
// Deploy: supabase functions deploy telegram-webhook
//
// SECURITY AUDIT (August 2026):
//   ✅ Webhook secret MANDATORY (rejects if not configured)
//   ✅ Amount validation against PRICE_MAP
//   ✅ Currency validation (XTR only)
//   ✅ Dedup via UNIQUE constraint (atomic, no race condition)
//   ✅ Thank-you only sent on full success
//   ✅ Profile errors properly handled (not found vs real DB error)
//   ✅ CORS: the webhook is called server-to-server by Telegram and gated by the
//      X-Telegram-Bot-Api-Secret-Token header, which is NOT listed in
//      Access-Control-Allow-Headers — so a browser can never forge a cross-origin
//      call and the wildcard origin is inert here.
//   ✅ Bot menu (/start, /app, /premium, /link, /help) sends Mini App buttons;
//      account linking + silent login live in the `telegram-miniapp` function.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  PRICE_MAP,
  EXPECTED_CURRENCY,
  isValidPayload,
  isValidAmount,
  monthsForPayload,
} from '../_shared/pricing.ts';

interface TelegramUpdate {
  update_id: number;
  pre_checkout_query?: {
    id: string;
    from: { id: number; first_name: string };
    currency: string;
    total_amount: number;
    invoice_payload: string;
  };
  message?: {
    message_id: number;
    from: { id: number; first_name: string };
    chat: { id: number };
    successful_payment?: {
      currency: string;
      total_amount: number;
      invoice_payload: string;
      telegram_payment_charge_id: string;
      provider_payment_charge_id: string;
    };
    text?: string;
  };
  callback_query?: {
    id: string;
    from: { id: number; first_name: string };
    data: string;
    message?: { chat: { id: number } };
  };
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

// SEC-12: сравнение секрета за постоянное время — обычный `!==` возвращает
// управление на первом несовпавшем байте и теоретически позволяет побайтовый
// timing-подбор секрета вебхука.
function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const ab = enc.encode(a);
  const bb = enc.encode(b);
  if (ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) diff |= ab[i] ^ bb[i];
  return diff === 0;
}

// =============================================================================
// Pricing + payload/amount/currency validators live in ../_shared/pricing.ts
// (single source of truth shared with telegram-miniapp) — see the import above.
// Prevents attack: pay 1 Star with "premium_year" payload → get 12 months.
// =============================================================================

function jsonResp(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// =============================================================================
// BOT MENU — inline keyboards for /start and friends.
// The Mini App buttons use `web_app` (open the PWA inside Telegram); the last
// row uses `url` to open the same app in an external browser.
// =============================================================================
function mainMenuKeyboard(appUrl: string) {
  return {
    inline_keyboard: [
      [{ text: '📱 Открыть приложение', web_app: { url: `${appUrl}/` } }],
      [{ text: '⭐ Купить Premium', web_app: { url: `${appUrl}/?screen=premium` } }],
      [{ text: '🌐 Открыть в браузере', url: `${appUrl}/` }],
    ],
  };
}

function welcomeText(appUrl: string): string {
  return (
    '👋 Привет! Это <b>INCI Analyzer</b> — анализатор состава косметики по базе EU CosIng.\n\n' +
    'Разбирай составы INCI, подбирай средства в «Мэтч» и проверяй совместимость своей косметички.\n\n' +
    '📱 Приложение открывается прямо в Telegram — вход и синхронизация автоматические.\n' +
    '⭐ Все базовые разборы бесплатны. Premium — поддержка проекта и ранний доступ к новым функциям.\n\n' +
    `Ссылка на сайт: ${appUrl}/`
  );
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  // ==========================================================================
  // SECURITY: Mandatory env checks
  // ==========================================================================
  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const webhookSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  // Встроенный секрет Supabase — SUPABASE_SERVICE_ROLE_KEY;
  // SUPABASE_SERVICE_KEY — legacy-fallback (нестандартный, мог быть задан вручную).
  const supabaseServiceKey =
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_KEY');
  // Public PWA URL used by the Mini App / browser buttons in the bot menu.
  const publicAppUrl = (Deno.env.get('PUBLIC_APP_URL') ?? '').replace(
    /\/+$/,
    '',
  );

  if (!botToken) {
    console.error('CRITICAL: TELEGRAM_BOT_TOKEN not set');
    return jsonResp({ error: 'Server misconfigured' }, 500);
  }

  // SECURITY FIX #1: Webhook secret is MANDATORY, not optional
  if (!webhookSecret) {
    console.error('CRITICAL: TELEGRAM_WEBHOOK_SECRET not set — rejecting all requests');
    return jsonResp({ error: 'Webhook secret not configured' }, 500);
  }

  if (!supabaseUrl || !supabaseServiceKey) {
    console.error('CRITICAL: SUPABASE_URL or SUPABASE_SERVICE_KEY not set');
    return jsonResp({ error: 'Server misconfigured' }, 500);
  }

  // ==========================================================================
  // SECURITY: Verify Telegram webhook secret
  // ==========================================================================
  const secretHeader = req.headers.get('X-Telegram-Bot-Api-Secret-Token');
  if (!secretHeader || !constantTimeEqual(secretHeader, webhookSecret)) {
    console.warn('Unauthorized webhook request — secret mismatch');
    return jsonResp({ error: 'Unauthorized' }, 401);
  }

  // Parse JSON body
  let update: TelegramUpdate;
  try {
    update = await req.json();
  } catch {
    return jsonResp({ error: 'Invalid JSON body' }, 400);
  }

  // Helper for safe Telegram API calls with timeout
  async function sendTelegram(method: string, body: unknown): Promise<boolean> {
    const url = `https://api.telegram.org/bot${botToken}/${method}`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);
      if (!res.ok) {
        const text = await res.text();
        console.error(`Telegram API error ${method}:`, text);
        return false;
      }
      return true;
    } catch (err: any) {
      clearTimeout(timeoutId);
      if (err.name === 'AbortError') {
        console.error(`Telegram API timeout ${method}`);
      } else {
        console.error(`Telegram API network error ${method}:`, err.message);
      }
      return false;
    }
  }

  // ==========================================================================
  // PRE-CHECKOUT QUERY (user clicked "Pay" — validate before charging)
  // ==========================================================================
  if (update.pre_checkout_query) {
    const pcq = update.pre_checkout_query;
    const payloadValid = isValidPayload(pcq.invoice_payload);
    const amountValid = payloadValid && isValidAmount(pcq.invoice_payload, pcq.total_amount);
    const currencyValid = pcq.currency === EXPECTED_CURRENCY;
    const ok = payloadValid && amountValid && currencyValid;

    if (!ok) {
      console.warn('Pre-checkout rejected:', {
        payload: pcq.invoice_payload,
        amount: pcq.total_amount,
        currency: pcq.currency,
      });
    }

    await sendTelegram('answerPreCheckoutQuery', {
      pre_checkout_query_id: pcq.id,
      ok,
      error_message: ok ? undefined : 'Оплата отклонена: неверная сумма или тип подписки',
    });

    return jsonResp({ ok });
  }

  // ==========================================================================
  // SUCCESSFUL PAYMENT (money received — grant premium)
  // ==========================================================================
  if (update.message?.successful_payment) {
    const payment = update.message.successful_payment;
    const telegramUserId = update.message.from.id;
    const chatId = update.message.chat.id;

    // Track overall success for thank-you message
    let premiumGranted = false;
    let failureReason = '';

    // SECURITY FIX #2 & #5: Validate payload, amount, AND currency
    if (!isValidPayload(payment.invoice_payload)) {
      failureReason = `Invalid payload: ${payment.invoice_payload}`;
      console.error(failureReason);
    } else if (!isValidAmount(payment.invoice_payload, payment.total_amount)) {
      failureReason = `Amount mismatch: expected ${PRICE_MAP[payment.invoice_payload]}, got ${payment.total_amount}`;
      console.error(failureReason);
    } else if (payment.currency !== EXPECTED_CURRENCY) {
      failureReason = `Currency mismatch: expected ${EXPECTED_CURRENCY}, got ${payment.currency}`;
      console.error(failureReason);
    }

    if (failureReason) {
      await sendTelegram('sendMessage', {
        chat_id: chatId,
        text: '❌ Оплата получена, но тип подписки не распознан. Обратитесь в поддержку.',
      });
      return jsonResp({ error: failureReason }, 400);
    }

    // All validations passed — process the payment IDEMPOTENTLY.
    //
    // MONEY-SAFETY ORDERING (critical): the `payments` row is inserted FIRST and
    // acts as the idempotency gate via its UNIQUE(provider_charge_id). Premium is
    // granted ONLY on a fresh insert. A duplicate webhook delivery — Telegram
    // retries whenever it does not receive a 2xx in time — therefore can never
    // extend `subscription_expiry` a second time for the same charge.
    const chargeId = payment.telegram_payment_charge_id;
    try {
      const supabase = createClient(supabaseUrl, supabaseServiceKey);

      // Resolve the linked account by telegram_id (written by the Mini App
      // silent login in telegram-miniapp).
      const { data: profileData, error: profileError } = await supabase
        .from('user_profiles')
        .select('user_id, subscription_expiry')
        .eq('telegram_id', telegramUserId)
        .maybeSingle();

      // Distinguish "not found" (PGRST116) from a real DB error.
      if (profileError && profileError.code !== 'PGRST116') {
        failureReason = `Profile lookup error: ${profileError.message}`;
        console.error(failureReason);
      }

      const userId = profileData?.user_id;
      const nowIso = new Date().toISOString();

      // 1) Idempotency gate — record the charge first. user_id is nullable, so
      //    the money is ALWAYS auditable even if the account is not linked yet.
      const { error: paymentError } = await supabase.from('payments').insert({
        user_id: userId ?? null,
        telegram_user_id: telegramUserId,
        amount: payment.total_amount,
        currency: payment.currency,
        status: 'completed',
        provider_charge_id: chargeId,
        payload: payment.invoice_payload,
        created_at: nowIso,
      });

      if (paymentError) {
        if (paymentError.code === '23505') {
          // This exact charge was already processed. Do NOT grant/extend again
          // and do NOT send a second thank-you — the first delivery did.
          console.warn('Duplicate payment ignored (idempotent):', chargeId);
          return jsonResp({ ok: true, duplicate: true });
        }
        failureReason = `Payment insert error: ${paymentError.message}`;
        console.error(failureReason);
      } else if (!userId) {
        // Charge recorded, but no linked account to grant premium to. This is
        // exceptional (the Mini App links telegram_id before payment); keep the
        // audit row and alert support for a manual grant.
        failureReason = `No user found for telegram_id: ${telegramUserId}`;
        console.warn(failureReason);
      } else {
        // 2) Grant premium — extend from max(now, currentExpiry) so legitimate
        //    renewals stack, but only ever once per charge (gated above).
        const now = new Date();
        const monthsToAdd = monthsForPayload(payment.invoice_payload);
        const currentExpiryStr = profileData?.subscription_expiry;
        const baseDate =
          currentExpiryStr && new Date(currentExpiryStr) > now ? new Date(currentExpiryStr) : now;
        const expiry = new Date(baseDate);
        expiry.setMonth(expiry.getMonth() + monthsToAdd);

        // service_role bypasses RLS + the privilege-escalation trigger.
        const { error: updateError } = await supabase
          .from('user_profiles')
          .update({
            is_premium: true,
            subscription_tier: 'premium',
            subscription_expiry: expiry.toISOString(),
            updated_at: nowIso,
          })
          .eq('user_id', userId);

        if (updateError) {
          // Money is recorded (audit intact) but the grant failed -> alert support.
          failureReason = `Profile update error: ${updateError.message}`;
          console.error(failureReason);
        } else {
          premiumGranted = true;
        }
      }
    } catch (supabaseErr: any) {
      failureReason = `Unexpected error: ${supabaseErr.message}`;
      console.error(failureReason);
    }

    // Only send the thank-you when premium was actually granted.
    if (premiumGranted) {
      await sendTelegram('sendMessage', {
        chat_id: chatId,
        text: '✅ Спасибо за поддержку! Статус Premium активирован в INCI Analyzer.',
      });
      return jsonResp({ ok: true });
    }

    // Payment received but premium not granted — notify support (audit row kept).
    await sendTelegram('sendMessage', {
      chat_id: chatId,
      text: '⚠️ Оплата получена, но возникла ошибка при активации подписки. Свяжитесь с поддержкой.',
    });
    console.error(`Payment processed but premium NOT granted. Reason: ${failureReason}`);
    return jsonResp({ ok: true, warning: 'Premium not granted', reason: failureReason }, 200);
  }

  // ==========================================================================
  // CALLBACK QUERY (inline button presses that are not web_app/url)
  // ==========================================================================
  if (update.callback_query) {
    await sendTelegram('answerCallbackQuery', { callback_query_id: update.callback_query.id });
    return jsonResp({ ok: true });
  }

  // ==========================================================================
  // BOT COMMANDS (/start, /app, /premium, /link, /help) — menu + Mini App entry
  // ==========================================================================
  if (update.message?.text) {
    const chatId = update.message.chat.id;
    // Split the command token from its argument and strip the "@botname" suffix:
    //   "/start@inci_bot premium" -> command "/start", startArg "premium".
    const [cmdToken, ...argTokens] = update.message.text.trim().split(/\s+/);
    const command = (cmdToken ?? '').split('@')[0].toLowerCase();
    const startArg = argTokens.join(' ').trim().toLowerCase();
    // Deep link: a browser hand-off (t.me/<bot>?start=premium) arrives as the
    // text "/start premium". Honour it exactly like /premium so the Mini App
    // opens straight on the upgrade screen instead of the generic menu.
    const wantsPremium =
      command === '/premium' || (command === '/start' && startArg === 'premium');

    if (command === '/link') {
      await sendTelegram('sendMessage', {
        chat_id: chatId,
        text: `🔗 ${publicAppUrl}/\n\nНажми и удерживай ссылку, чтобы скопировать.`,
        disable_web_page_preview: true,
      });
      return jsonResp({ ok: true });
    }

    if (wantsPremium) {
      await sendTelegram('sendMessage', {
        chat_id: chatId,
        text:
          '⭐ <b>INCI Premium</b>\n\n' +
          'Добровольная поддержка проекта, обновление баз EU CosIng и каталога, значок Premium в профиле и ранний доступ к новым функциям.\n' +
          '99 Stars / месяц · 990 Stars / год (разовая оплата без автопродления)\n\n' +
          'Оплата откроется в приложении:',
        parse_mode: 'HTML',
        reply_markup: {
          inline_keyboard: [
            [{ text: '⭐ Купить Premium', web_app: { url: `${publicAppUrl}/?screen=premium` } }],
            [{ text: '📱 Открыть приложение', web_app: { url: `${publicAppUrl}/` } }],
          ],
        },
      });
      return jsonResp({ ok: true });
    }

    if (command === '/app') {
      await sendTelegram('sendMessage', {
        chat_id: chatId,
        text: '📱 Нажми, чтобы открыть INCI Analyzer:',
        reply_markup: {
          inline_keyboard: [
            [{ text: '📱 Открыть приложение', web_app: { url: `${publicAppUrl}/` } }],
          ],
        },
      });
      return jsonResp({ ok: true });
    }

    // /start, /help and any other text -> welcome menu.
    await sendTelegram('sendMessage', {
      chat_id: chatId,
      text: welcomeText(publicAppUrl),
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      reply_markup: mainMenuKeyboard(publicAppUrl),
    });
    return jsonResp({ ok: true });
  }

  // Unknown update type — acknowledge but do nothing
  return jsonResp({ ok: true });
});

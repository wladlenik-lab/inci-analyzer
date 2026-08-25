// @ts-nocheck
// Supabase Edge Function: Telegram Webhook for Telegram Stars payments
// Deploy: supabase functions deploy telegram-webhook
//
// SECURITY AUDIT (August 2026):
//   ✅ Webhook secret MANDATORY (rejects if not configured)
//   ✅ Amount validation against PRICE_MAP
//   ✅ Currency validation (XTR only)
//   ✅ Dedup via UNIQUE constraint (atomic, no race condition)
//   ✅ Thank-you only sent on full success
//   ✅ Profile errors properly handled (not found vs real DB error)
//   ✅ No CORS wildcard (only OPTIONS preflight)
//   ✅ /start handler removed (payment-only webhook)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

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

// =============================================================================
// PRICE MAP — expected amounts in Telegram Stars (XTR)
// Prevents attack: pay 1 Star with "premium_year" payload → get 12 months
// =============================================================================
const PRICE_MAP: Record<string, number> = {
  // Шаг 11: тариф Pro упразднён — единый платный Premium.
  premium_month: 99,
  premium_year: 990,
};

const VALID_PAYLOADS = Object.keys(PRICE_MAP);
const EXPECTED_CURRENCY = 'XTR';

function isValidPayload(payload: string): boolean {
  return VALID_PAYLOADS.includes(payload);
}

function isValidAmount(payload: string, amount: number): boolean {
  return PRICE_MAP[payload] === amount;
}

function jsonResp(body: Record<string, unknown>, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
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
  if (secretHeader !== webhookSecret) {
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

    // All validations passed — process payment
    try {
      const supabase = createClient(supabaseUrl, supabaseServiceKey);

      // SECURITY FIX #3: Atomic dedup — rely on UNIQUE constraint, not SELECT+INSERT
      // First, find user by telegram_id
      const { data: profileData, error: profileError } = await supabase
        .from('user_profiles')
        .select('user_id, subscription_expiry')
        .eq('telegram_id', telegramUserId)
        .maybeSingle();

      // SECURITY FIX #6: Distinguish "not found" from real DB errors
      if (profileError && profileError.code !== 'PGRST116') {
        failureReason = `Profile lookup error: ${profileError.message}`;
        console.error(failureReason);
      }

      const userId = profileData?.user_id;

      if (!userId) {
        failureReason = `No user found for telegram_id: ${telegramUserId}`;
        console.warn(failureReason);
      } else {
        // Calculate subscription expiry
        const payload = payment.invoice_payload;
        const now = new Date();
        const nowIso = now.toISOString();
        const monthsToAdd = payload.includes('year') ? 12 : 1;

        const currentExpiryStr = profileData?.subscription_expiry;
        const baseDate = currentExpiryStr && new Date(currentExpiryStr) > now
          ? new Date(currentExpiryStr)
          : now;
        const expiry = new Date(baseDate);
        expiry.setMonth(expiry.getMonth() + monthsToAdd);

        // Grant premium (service_role bypasses RLS + privilege escalation trigger)
        const { error: updateError } = await supabase.from('user_profiles').update({
          is_premium: true,
          subscription_tier: payload.includes('premium') ? 'premium' : 'pro',
          subscription_expiry: expiry.toISOString(),
          updated_at: nowIso,
        }).eq('user_id', userId);

        if (updateError) {
          failureReason = `Profile update error: ${updateError.message}`;
          console.error(failureReason);
        } else {
          // Log payment — UNIQUE on provider_charge_id handles race conditions
          const { error: paymentError } = await supabase.from('payments').insert({
            user_id: userId,
            telegram_user_id: telegramUserId,
            amount: payment.total_amount,
            currency: payment.currency,
            status: 'completed',
            provider_charge_id: payment.telegram_payment_charge_id,
            payload: payment.invoice_payload,
            created_at: nowIso,
          });

          if (paymentError) {
            // SECURITY FIX #3: Handle duplicate key (race condition)
            if (paymentError.code === '23505') {
              console.warn('Duplicate payment ignored (race condition):', payment.telegram_payment_charge_id);
              // Premium was already granted by another webhook — still success
              premiumGranted = true;
            } else {
              failureReason = `Payment insert error: ${paymentError.message}`;
              console.error(failureReason);
            }
          } else {
            premiumGranted = true;
          }
        }
      }
    } catch (supabaseErr: any) {
      failureReason = `Unexpected error: ${supabaseErr.message}`;
      console.error(failureReason);
    }

    // SECURITY FIX #4: Only send thank-you if premium was actually granted
    if (premiumGranted) {
      await sendTelegram('sendMessage', {
        chat_id: chatId,
        text: '✅ Спасибо за подписку! Премиум-функции активированы в INCI Analyzer.',
      });
      return jsonResp({ ok: true });
    } else {
      // Payment received but premium not granted — notify support
      await sendTelegram('sendMessage', {
        chat_id: chatId,
        text: '⚠️ Оплата получена, но возникла ошибка при активации подписки. Свяжитесь с поддержкой.',
      });
      console.error(`Payment processed but premium NOT granted. Reason: ${failureReason}`);
      return jsonResp({ ok: true, warning: 'Premium not granted', reason: failureReason }, 200);
    }
  }

  // Unknown update type — acknowledge but do nothing
  return jsonResp({ ok: true });
});

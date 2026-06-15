// @ts-nocheck
// Supabase Edge Function: Telegram Webhook for Telegram Stars payments
// Deploy: supabase functions deploy telegram-webhook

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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const webhookSecret = Deno.env.get('TELEGRAM_WEBHOOK_SECRET');

  if (!botToken) {
    return new Response(JSON.stringify({ error: 'TELEGRAM_BOT_TOKEN not set' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Optional: verify secret token from webhook setup
  const secretHeader = req.headers.get('X-Telegram-Bot-Api-Secret-Token');
  if (webhookSecret && secretHeader !== webhookSecret) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  let update: TelegramUpdate;
  try {
    update = await req.json();
  } catch (parseErr: any) {
    return new Response(JSON.stringify({ error: 'Invalid JSON body' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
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

  // Known valid invoice payloads
  const VALID_PAYLOADS = ['premium_month', 'premium_year', 'pro_month', 'pro_year'];

  function isValidPayload(payload: string): boolean {
    return VALID_PAYLOADS.includes(payload);
  }

  // Handle pre-checkout query (user clicked "Pay" in Telegram)
  if (update.pre_checkout_query) {
    const payload = update.pre_checkout_query.invoice_payload;
    const isValid = isValidPayload(payload);
    if (!isValid) {
      console.warn('Invalid pre-checkout payload:', payload);
    }
    await sendTelegram('answerPreCheckoutQuery', {
      pre_checkout_query_id: update.pre_checkout_query.id,
      ok: isValid,
      error_message: isValid ? undefined : 'Недоступный тип подписки',
    });
    return new Response(JSON.stringify({ ok: isValid }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Handle successful payment
  if (update.message?.successful_payment) {
    const payment = update.message.successful_payment;
    const telegramUserId = update.message.from.id;
    const chatId = update.message.chat.id;

    // Validate payload before processing
    if (!isValidPayload(payment.invoice_payload)) {
      console.error('Invalid payment payload:', payment.invoice_payload);
      await sendTelegram('sendMessage', {
        chat_id: chatId,
        text: '❌ Оплата получена, но тип подписки не распознан. Обратитесь в поддержку.',
      });
      return new Response(JSON.stringify({ error: 'Invalid payload' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    // Initialize Supabase admin client
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_KEY');

    if (supabaseUrl && supabaseServiceKey) {
      try {
        const supabase = createClient(supabaseUrl, supabaseServiceKey);

        // Deduplication: check if this charge was already processed
        const { data: existingPayment } = await supabase
          .from('payments')
          .select('id')
          .eq('provider_charge_id', payment.telegram_payment_charge_id)
          .maybeSingle();

        if (existingPayment) {
          console.warn('Duplicate payment webhook ignored:', payment.telegram_payment_charge_id);
          return new Response(JSON.stringify({ ok: true, deduplicated: true }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          });
        }

        // Find user by telegram_id
        const { data: profileData, error: profileError } = await supabase
          .from('user_profiles')
          .select('user_id, subscription_expiry')
          .eq('telegram_id', telegramUserId)
          .single();

        if (profileError) {
          console.error('Supabase profile lookup error:', profileError.message);
        }

        const userId = profileData?.user_id;

        if (userId) {
          // Grant premium based on invoice_payload
          const payload = payment.invoice_payload;
          const now = new Date();
          const nowIso = now.toISOString();

          // Calculate expiry: extend from current expiry if it's in the future, else from now
          const monthsToAdd = payload.includes('year') ? 12 : 1;
          const currentExpiryStr = profileData?.subscription_expiry;
          const baseDate = currentExpiryStr && new Date(currentExpiryStr) > now
            ? new Date(currentExpiryStr)
            : now;
          const expiry = new Date(baseDate);
          expiry.setMonth(expiry.getMonth() + monthsToAdd);

          const { error: updateError } = await supabase.from('user_profiles').update({
            is_premium: true,
            subscription_tier: payload.includes('premium') ? 'premium' : 'pro',
            subscription_expiry: expiry.toISOString(),
            updated_at: nowIso,
          }).eq('user_id', userId);

          if (updateError) {
            console.error('Supabase profile update error:', updateError.message);
          }

          // Log payment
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
            console.error('Supabase payment insert error:', paymentError.message);
          }
        } else {
          console.warn('No user found for telegram_id:', telegramUserId);
        }
      } catch (supabaseErr: any) {
        console.error('Supabase error during payment processing:', supabaseErr.message);
      }
    } else {
      console.error('SUPABASE_URL or SUPABASE_SERVICE_KEY not set');
    }

    // Send thank-you message to chat (not from.id — handles group chats correctly)
    await sendTelegram('sendMessage', {
      chat_id: chatId,
      text: '✅ Спасибо за подписку! Премиум-функции активированы в INCI Analyzer.',
    });

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Handle /start command or callback queries
  if (update.message?.text === '/start' || update.callback_query) {
    const chatId = update.message?.chat?.id || update.callback_query?.message?.chat?.id || update.callback_query?.from?.id;
    if (chatId) {
      await sendTelegram('sendMessage', {
        chat_id: chatId,
        text: '👋 Добро пожаловать в INCI Analyzer!\n\nОткрой приложение для анализа составов косметики.',
        reply_markup: {
          inline_keyboard: [
            [
              {
                text: '🌐 Открыть приложение',
                url: 'https://inci-analyzer.vercel.app',
              },
            ],
          ],
        },
      });
    }
  }

  return new Response(JSON.stringify({ ok: true }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});

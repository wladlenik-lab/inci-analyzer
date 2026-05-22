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

  const update: TelegramUpdate = await req.json();

  // Handle pre-checkout query (user clicked "Pay" in Telegram)
  if (update.pre_checkout_query) {
    const answerUrl = `https://api.telegram.org/bot${botToken}/answerPreCheckoutQuery`;
    await fetch(answerUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pre_checkout_query_id: update.pre_checkout_query.id,
        ok: true,
      }),
    });
    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Handle successful payment
  if (update.message?.successful_payment) {
    const payment = update.message.successful_payment;
    const telegramUserId = update.message.from.id;

    // Initialize Supabase admin client
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_KEY');

    if (supabaseUrl && supabaseServiceKey) {
      const supabase = createClient(supabaseUrl, supabaseServiceKey);

      // Find user by telegram_id or link payment to user
      const { data: profileData } = await supabase
        .from('profiles')
        .select('id')
        .eq('telegram_id', telegramUserId)
        .single();

      const userId = profileData?.id;

      if (userId) {
        // Grant premium based on invoice_payload
        const payload = payment.invoice_payload;
        const now = new Date().toISOString();
        const expiry = new Date();
        expiry.setMonth(expiry.getMonth() + (payload.includes('year') ? 12 : 1));

        await supabase.from('profiles').update({
          is_premium: true,
          subscription_tier: payload.includes('premium') ? 'premium' : 'pro',
          subscription_expiry: expiry.toISOString(),
          updated_at: now,
        }).eq('id', userId);

        // Log payment
        await supabase.from('payments').insert({
          user_id: userId,
          telegram_user_id: telegramUserId,
          amount: payment.total_amount,
          currency: payment.currency,
          status: 'completed',
          provider_charge_id: payment.telegram_payment_charge_id,
          payload: payment.invoice_payload,
          created_at: now,
        });
      }
    }

    // Send thank-you message
    const sendUrl = `https://api.telegram.org/bot${botToken}/sendMessage`;
    await fetch(sendUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: telegramUserId,
        text: '✅ Спасибо за подписку! Премиум-функции активированы в INCI Analyzer.',
      }),
    });

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }

  // Handle /start command or callback queries
  if (update.message?.text === '/start' || update.callback_query) {
    const chatId = update.message?.from.id || update.callback_query?.from.id;
    if (chatId) {
      const sendUrl = `https://api.telegram.org/bot${botToken}/sendMessage`;
      await fetch(sendUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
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
        }),
      });
    }
  }

  return new Response(JSON.stringify({ ok: true }), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
});

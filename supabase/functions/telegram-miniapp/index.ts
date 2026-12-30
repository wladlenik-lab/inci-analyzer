// @ts-nocheck
// Supabase Edge Function: Telegram Mini App bridge (silent auth + invoices).
// Deploy: supabase functions deploy telegram-miniapp
//
// Called by the FRONTEND (the PWA running inside Telegram), NOT by Telegram.
// Two actions:
//   - action="auth"    : validate Mini App initData, link/create the Supabase
//                        account (writes user_profiles.telegram_id), and mint
//                        a session via a server-side magiclink verify.
//   - action="invoice" : create a Telegram Stars (XTR) invoice link for the
//                        Mini App's WebApp.openInvoice() call.
//
// SECURITY:
//   ✅ initData HMAC-SHA256 validation (secret = HMAC("WebAppData", botToken))
//   ✅ auth_date freshness window (rejects stale/replayed initData)
//   ✅ tier whitelist against PRICE_MAP (must match telegram-webhook)
//   ✅ Never trusts the client-supplied user id — only the validated initData
//   ✅ Empty provider_token + XTR currency (Telegram Stars requirement)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
// Prices/validators are shared with telegram-webhook so an invoice created here
// is always accepted by the webhook at the exact amount (no drift).
import { PRICE_MAP, EXPECTED_CURRENCY } from '../_shared/pricing.ts';
import { validateInitData } from '../_shared/initData.ts';

// Synthetic e-mail domain for Telegram-only accounts. We never send mail to it
// (the magiclink token is captured server-side), it just needs to be a stable,
// valid, collision-proof address per Telegram user id.
const TG_EMAIL_DOMAIN = 'tg.inci-analyzer.app';

// SEC-11/SEC-12: CORS ограничен публичным origin приложения (PUBLIC_APP_URL),
// а не '*'. Заголовки собираются на каждый запрос внутри обработчика.
function buildCorsHeaders(): Record<string, string> {
  const appOrigin = (Deno.env.get('PUBLIC_APP_URL') ?? '').replace(/\/+$/, '');
  return {
    // Без настроенного PUBLIC_APP_URL браузерные cross-origin вызовы запрещены
    // ('null' не совпадёт ни с одним Origin). Telegram-вызовы initData это не
    // ослабляет: доверие даёт HMAC-подпись, а не CORS.
    'Access-Control-Allow-Origin': appOrigin || 'null',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    Vary: 'Origin',
  };
}

/**
 * Аккаунт Telegram-пользователя по служебному e-mail.
 *
 * Адрес `tg_<id>@…` предсказуем, а регистрация по почте открыта: кто угодно мог
 * заранее завести аккаунт с таким адресом и своим паролем, дождаться первого
 * входа жертвы через Telegram и получить общий с ней аккаунт. Поэтому доверяем
 * только записи, созданной этой функцией (app_metadata клиент менять не может),
 * а самозваный адрес переименовываем и заводим аккаунт заново.
 */
async function findTelegramAccount(supabase: any, email: string): Promise<string | undefined> {
  const { data: rows } = await supabase
    .from('user_profiles')
    .select('user_id')
    .eq('email', email)
    .limit(5);
  for (const row of rows ?? []) {
    const { data } = await supabase.auth.admin.getUserById(row.user_id);
    const user = data?.user;
    if (!user || user.email?.toLowerCase() !== email) continue;
    if (user.app_metadata?.provider === 'telegram') return user.id;
    console.error('Impostor account on a reserved Telegram address, quarantined:', user.id);
    const quarantined = `revoked-${user.id}@${TG_EMAIL_DOMAIN}`;
    await supabase.auth.admin.updateUserById(user.id, { email: quarantined, email_confirm: true });
    await supabase.from('user_profiles').update({ email: quarantined }).eq('user_id', user.id);
  }
  return undefined;
}

async function callTelegram(botToken: string, method: string, body: unknown): Promise<any> {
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
    return await res.json();
  } catch (err: any) {
    clearTimeout(timeoutId);
    console.error(`Telegram API error ${method}:`, err?.message ?? err);
    return { ok: false, error: err?.message ?? 'network error' };
  }
}

Deno.serve(async (req) => {
  const corsHeaders = buildCorsHeaders();
  const jsonResp = (body: Record<string, unknown>, status = 200): Response =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return jsonResp({ error: 'Method not allowed' }, 405);
  }

  // ---------------------------------------------------------------------------
  // Env
  // ---------------------------------------------------------------------------
  const botToken = Deno.env.get('TELEGRAM_BOT_TOKEN');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceKey =
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? Deno.env.get('SUPABASE_SERVICE_KEY');

  if (!botToken || !supabaseUrl || !serviceKey || !anonKey) {
    console.error('CRITICAL: missing env (botToken/supabaseUrl/anonKey/serviceKey)');
    return jsonResp({ error: 'Server misconfigured' }, 500);
  }

  let body: { action?: string; initData?: string; tier?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResp({ error: 'Invalid JSON body' }, 400);
  }

  // initData is mandatory for every action — it is our only trust anchor.
  const validated = await validateInitData(body.initData ?? '', botToken);
  if (!validated.ok) {
    console.warn('initData rejected:', validated.error);
    return jsonResp({ error: validated.error }, 403);
  }
  const tgUser = validated.user;

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // ===========================================================================
  // ACTION: auth — link/create account and mint a Supabase session
  // ===========================================================================
  if (body.action === 'auth') {
    try {
      // 1) Existing link?
      const { data: profile, error: profileError } = await supabase
        .from('user_profiles')
        .select('user_id')
        .eq('telegram_id', tgUser.id)
        .maybeSingle();

      if (profileError && profileError.code !== 'PGRST116') {
        console.error('Profile lookup error:', profileError.message);
        return jsonResp({ error: 'Profile lookup failed' }, 500);
      }

      let userId: string | undefined = profile?.user_id;
      let email: string | undefined;

      // 2) No link yet — create (or reuse) a Telegram-backed auth user.
      if (!userId) {
        const syntheticEmail = `tg_${tgUser.id}@${TG_EMAIL_DOMAIN}`;
        const createTelegramUser = () =>
          supabase.auth.admin.createUser({
            email: syntheticEmail,
            email_confirm: true,
            user_metadata: { first_name: tgUser.first_name ?? null, telegram_id: tgUser.id },
            app_metadata: { provider: 'telegram' },
          });

        let { data: created, error: createError } = await createTelegramUser();
        if (createError && /already (been )?registered/i.test(createError.message ?? '')) {
          // Повтор прерванного входа — или чужая регистрация на этот адрес.
          userId = await findTelegramAccount(supabase, syntheticEmail);
          if (!userId) ({ data: created, error: createError } = await createTelegramUser());
        }
        if (!userId) {
          if (createError) {
            console.error('createUser error:', createError.message);
            return jsonResp({ error: 'Account creation failed' }, 500);
          }
          userId = created?.user?.id;
        }

        // 3) Persist telegram_id on the profile row (created by the
        //    handle_new_user trigger for brand-new users).
        if (!userId) {
          console.error('Could not resolve userId after create for telegram_id', tgUser.id);
          return jsonResp({ error: 'Account linking failed' }, 500);
        }

        const { error: linkError } = await supabase
          .from('user_profiles')
          .update({
            telegram_id: tgUser.id,
            auth_provider: 'telegram',
            first_name: tgUser.first_name ?? undefined,
            updated_at: new Date().toISOString(),
          })
          .eq('user_id', userId);

        if (linkError) {
          // UNIQUE(telegram_id) race: a concurrent login already linked this
          // Telegram account. Adopt that canonical profile instead of failing,
          // so one Telegram id can never map to two accounts.
          if (linkError.code === '23505') {
            const { data: canonical } = await supabase
              .from('user_profiles')
              .select('user_id')
              .eq('telegram_id', tgUser.id)
              .maybeSingle();
            if (!canonical?.user_id) {
              console.error('telegram_id race, canonical profile not found');
              return jsonResp({ error: 'Account linking failed' }, 500);
            }
            userId = canonical.user_id;
          } else {
            console.error('telegram_id link error:', linkError.message);
            return jsonResp({ error: 'Account linking failed' }, 500);
          }
        }
      }

      // SEC-01 (P0 Account Takeover): e-mail для magiclink берётся СТРОГО из
      // auth.users через admin API. Поле user_profiles.email редактировалось
      // клиентом — атакующий подставлял e-mail админа и получал его JWT.
      // Профильная строка теперь недоверенный источник и не читается вовсе.
      {
        const { data: adminUser, error: adminUserError } =
          await supabase.auth.admin.getUserById(userId);
        email = adminUser?.user?.email;
        if (adminUserError || !email) {
          console.error('getUserById error:', adminUserError?.message ?? 'no email on auth user');
          return jsonResp({ error: 'Session generation failed' }, 500);
        }
      }

      // 4) Mint a session: magiclink generateLink -> server-side verify.
      const { data: linkData, error: linkError } = await supabase.auth.admin.generateLink({
        type: 'magiclink',
        email,
      });
      const hashedToken = linkData?.properties?.hashed_token;
      if (linkError || !hashedToken) {
        console.error('generateLink error:', linkError?.message ?? 'no hashed_token');
        return jsonResp({ error: 'Session generation failed' }, 500);
      }

      const verifyRes = await fetch(`${supabaseUrl}/auth/v1/verify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
        body: JSON.stringify({ token_hash: hashedToken, type: 'magiclink' }),
      });
      const session = await verifyRes.json();
      if (!verifyRes.ok || !session?.access_token) {
        console.error('verify error:', session?.error_description ?? session?.msg ?? verifyRes.status);
        return jsonResp({ error: 'Session verification failed' }, 500);
      }

      return jsonResp({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        telegram_id: tgUser.id,
      });
    } catch (err: any) {
      console.error('auth action unexpected error:', err?.message ?? err);
      return jsonResp({ error: 'Unexpected error' }, 500);
    }
  }

  // ===========================================================================
  // ACTION: invoice — create a Telegram Stars invoice link for openInvoice()
  // ===========================================================================
  if (body.action === 'invoice') {
    const tier = body.tier ?? '';
    if (!(tier in PRICE_MAP)) {
      return jsonResp({ error: 'Invalid tier' }, 400);
    }
    const amount = PRICE_MAP[tier];
    const isYear = tier === 'premium_year';
    const title = isYear ? 'INCI Premium — 12 месяцев' : 'INCI Premium — 1 месяц';
    const description = isYear
      ? 'Поддержка проекта, значок Premium и ранний доступ к новым функциям на 12 месяцев.'
      : 'Поддержка проекта, значок Premium и ранний доступ к новым функциям на 1 месяц.';

    const result = await callTelegram(botToken, 'createInvoiceLink', {
      title,
      description,
      payload: tier,
      // Telegram Stars: provider_token MUST be empty and currency MUST be XTR.
      provider_token: '',
      currency: EXPECTED_CURRENCY,
      prices: [{ label: title, amount }],
    });

    if (!result?.ok || !result?.result) {
      console.error('createInvoiceLink failed:', result?.description ?? result?.error);
      return jsonResp({ error: 'Invoice creation failed' }, 502);
    }
    return jsonResp({ invoiceUrl: result.result, tier, amount });
  }

  return jsonResp({ error: 'Unknown action' }, 400);
});

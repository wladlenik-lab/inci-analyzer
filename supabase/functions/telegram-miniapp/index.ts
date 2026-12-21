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

// Synthetic e-mail domain for Telegram-only accounts. We never send mail to it
// (the magiclink token is captured server-side), it just needs to be a stable,
// valid, collision-proof address per Telegram user id.
const TG_EMAIL_DOMAIN = 'tg.inci-analyzer.app';

// Reject initData older than this (seconds). Mini App initData is generated
// fresh on open, so a day is generous while still bounding replay attacks.
const INIT_DATA_MAX_AGE_SECONDS = 86400;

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

// =============================================================================
// Crypto helpers (Web Crypto / Deno)
// =============================================================================
const textEncoder = new TextEncoder();

async function hmacRaw(key: Uint8Array, msg: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', cryptoKey, textEncoder.encode(msg));
  return new Uint8Array(sig);
}

function toHex(bytes: Uint8Array): string {
  return [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}

// Validate Mini App initData per https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
// Returns the parsed user on success.
async function validateInitData(
  initData: string,
  botToken: string,
): Promise<{ ok: true; user: { id: number; first_name?: string; username?: string } } | { ok: false; error: string }> {
  if (!initData) return { ok: false, error: 'Missing initData' };

  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return { ok: false, error: 'Missing hash' };

  const authDateStr = params.get('auth_date');
  const userStr = params.get('user');

  // data_check_string = alphabetically sorted "key=value" pairs (excluding hash)
  params.delete('hash');
  const dataCheckString = [...params.entries()]
    .map(([k, v]) => `${k}=${v}`)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .join('\n');

  // secret_key = HMAC_SHA256(key="WebAppData", msg=botToken)  -> raw bytes
  const secretKey = await hmacRaw(textEncoder.encode('WebAppData'), botToken);
  const computedHash = toHex(await hmacRaw(secretKey, dataCheckString));

  if (!safeEqualHex(computedHash, hash)) {
    return { ok: false, error: 'Invalid initData signature' };
  }

  // Freshness check — SEC-12: auth_date ОБЯЗАТЕЛЕН. Без него initData нельзя
  // ограничить по времени (вечный replay украденной подписи).
  if (!authDateStr) return { ok: false, error: 'Missing auth_date' };
  const authDate = Number(authDateStr);
  const ageSec = Math.floor(Date.now() / 1000) - authDate;
  if (!Number.isFinite(ageSec) || ageSec < 0 || ageSec > INIT_DATA_MAX_AGE_SECONDS) {
    return { ok: false, error: 'initData expired' };
  }

  if (!userStr) return { ok: false, error: 'Missing user in initData' };
  let user: { id: number; first_name?: string; username?: string };
  try {
    user = JSON.parse(userStr);
  } catch {
    return { ok: false, error: 'Malformed user payload' };
  }
  if (!user || typeof user.id !== 'number') return { ok: false, error: 'Invalid user id' };

  return { ok: true, user };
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
        const { data: created, error: createError } = await supabase.auth.admin.createUser({
          email: syntheticEmail,
          email_confirm: true,
          user_metadata: { first_name: tgUser.first_name ?? null, telegram_id: tgUser.id },
          app_metadata: { provider: 'telegram' },
        });

        if (createError) {
          // Idempotent: the synthetic address may already exist from a prior run
          // (e.g. a retry). We resolve the user_id from the profile row below.
          const alreadyRegistered = /already been registered|already registered/i.test(
            createError.message ?? '',
          );
          if (!alreadyRegistered) {
            console.error('createUser error:', createError.message);
            return jsonResp({ error: 'Account creation failed' }, 500);
          }
        } else {
          userId = created?.user?.id;
        }

        // Resolve userId from e-mail if we still don't have it.
        if (!userId) {
          const { data: linked } = await supabase
            .from('user_profiles')
            .select('user_id')
            .eq('email', syntheticEmail)
            .maybeSingle();
          userId = linked?.user_id;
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
      ? 'Безлимитные анализы, AI-эксперт и «Мэтч» на 12 месяцев.'
      : 'Безлимитные анализы, AI-эксперт и «Мэтч» на 1 месяц.';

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

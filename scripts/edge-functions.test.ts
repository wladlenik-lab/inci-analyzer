// @vitest-environment node
/**
 * Вход через Telegram целиком: настоящий код обработчика, настоящий SQL (PGlite),
 * поддельный только Supabase Auth.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { startPgHarness, type PgHarness } from './lib/pgHarness';
import { signInitData, validateInitData } from '../supabase/functions/_shared/initData';

const BOT_TOKEN = 'test-bot-token';
let h: PgHarness;

type Handler = (req: Request) => Promise<Response>;
const handlers: Handler[] = [];

interface AuthUser {
  id: string;
  email: string;
  app_metadata: Record<string, unknown>;
}
const authUsers = new Map<string, AuthUser>();

/** Минимальный supabase-js поверх PGlite: ровно те вызовы, что делают функции. */
function fakeClient() {
  const table = (name: string) => {
    const where: Array<[string, unknown]> = [];
    let patch: Record<string, unknown> | null = null;
    const run = async () => {
      const cond = (offset: number) =>
        where.map(([c], i) => `${c} = $${i + 1 + offset}`).join(' AND ') || 'true';
      const args = where.map(([, v]) => v);
      try {
        if (patch) {
          const keys = Object.keys(patch).filter((k) => patch![k] !== undefined);
          const set = keys.map((k, i) => `${k} = $${i + 1}`).join(', ');
          await h.db.query(`UPDATE ${name} SET ${set} WHERE ${cond(keys.length)}`, [
            ...keys.map((k) => patch![k]),
            ...args,
          ]);
          return { data: null, error: null };
        }
        const { rows } = await h.db.query(`SELECT * FROM ${name} WHERE ${cond(0)}`, args);
        return { data: rows, error: null };
      } catch (e) {
        return { data: null, error: { message: (e as Error).message, code: (e as { code?: string }).code } };
      }
    };
    const q = {
      select: () => q,
      update: (values: Record<string, unknown>) => ((patch = values), q),
      eq: (c: string, v: unknown) => (where.push([c, v]), q),
      limit: () => q,
      maybeSingle: async () => {
        const r = await run();
        return { data: (r.data as unknown[] | null)?.[0] ?? null, error: r.error };
      },
      then: (ok: (v: unknown) => unknown, fail: (e: unknown) => unknown) => run().then(ok, fail),
    };
    return q;
  };
  return {
    from: table,
    rpc: async (fn: string, params: Record<string, unknown>) => {
      const keys = Object.keys(params);
      const [row] = await h.as<{ r: unknown }>(
        'service_role',
        null,
        `SELECT ${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) AS r`,
        keys.map((k) => params[k]),
      );
      return { data: row.r, error: null };
    },
    auth: {
      admin: {
        createUser: async (u: { email: string; app_metadata: Record<string, unknown> }) => {
          if ([...authUsers.values()].some((x) => x.email === u.email)) {
            return {
              data: { user: null },
              error: { message: 'A user with this email address has already been registered' },
            };
          }
          const id = await h.createUser({ email: u.email });
          const user = { id, email: u.email, app_metadata: u.app_metadata };
          authUsers.set(id, user);
          return { data: { user }, error: null };
        },
        getUserById: async (id: string) => ({ data: { user: authUsers.get(id) ?? null }, error: null }),
        updateUserById: async (id: string, patch: { email: string }) => {
          authUsers.get(id)!.email = patch.email;
          await h.db.query('UPDATE auth.users SET email = $1 WHERE id = $2', [patch.email, id]);
          return { data: {}, error: null };
        },
        generateLink: async ({ email }: { email: string }) => ({
          data: { properties: { hashed_token: `hash:${email}` } },
          error: null,
        }),
      },
    },
  };
}

vi.mock('https://esm.sh/@supabase/supabase-js@2', () => ({ createClient: () => fakeClient() }));

const env: Record<string, string> = {
  TELEGRAM_BOT_TOKEN: BOT_TOKEN,
  SUPABASE_URL: 'https://db.test',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  PUBLIC_APP_URL: 'https://app.test',
};

let miniapp: Handler;

beforeAll(async () => {
  h = await startPgHarness();
  vi.stubGlobal('Deno', { env: { get: (k: string) => env[k] }, serve: (fn: Handler) => handlers.push(fn) });
  vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
    const body = JSON.parse(init.body);
    if (url.includes('/auth/v1/verify')) {
      return Response.json({ access_token: `jwt:${body.token_hash}`, refresh_token: 'r' });
    }
    throw new Error(`Unexpected request: ${url}`);
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  await import('../supabase/functions/telegram-miniapp/index');
  [miniapp] = handlers;
}, 60_000);
afterAll(async () => {
  vi.unstubAllGlobals();
  await h.close();
});
async function initDataFor(tg: number, authDate = Math.floor(Date.now() / 1000), token = BOT_TOKEN) {
  const params = new URLSearchParams({
    auth_date: String(authDate),
    query_id: 'q',
    user: JSON.stringify({ id: tg, first_name: 'Аня' }),
  });
  params.set('hash', await signInitData(params, token));
  return params.toString();
}
const callMiniapp = async (body: Record<string, unknown>) => {
  const res = await miniapp(
    new Request('https://fn.test', { method: 'POST', body: JSON.stringify(body) }),
  );
  return { status: res.status, body: (await res.json()) as Record<string, string> };
};
const profileOf = async (tg: number) =>
  (
    await h.db.query<{ user_id: string; auth_provider: string }>(
      'SELECT user_id, auth_provider FROM user_profiles WHERE telegram_id = $1',
      [tg],
    )
  ).rows[0];

describe('initData', () => {
  it('принимает подлинную подпись и небольшой сбой часов', async () => {
    const now = 1_800_000_000;
    expect((await validateInitData(await initDataFor(5, now), BOT_TOKEN, now)).ok).toBe(true);
    expect((await validateInitData(await initDataFor(5, now + 5), BOT_TOKEN, now)).ok).toBe(true);
  });

  it('отклоняет подделку, чужой токен, старую и будущую дату', async () => {
    const now = 1_800_000_000;
    const good = await initDataFor(5, now);
    const forged = new URLSearchParams(good);
    forged.set('user', JSON.stringify({ id: 6 }));
    for (const data of [
      '',
      'user=%7B%7D',
      forged.toString(),
      await initDataFor(5, now, 'other-token'),
      await initDataFor(5, now - 90_000),
      await initDataFor(5, now + 600),
    ]) {
      expect((await validateInitData(data, BOT_TOKEN, now)).ok).toBe(false);
    }
  });
});

describe('telegram-miniapp', () => {
  it('создаёт аккаунт один раз и отдаёт сессию', async () => {
    const first = await callMiniapp({ action: 'auth', initData: await initDataFor(501) });
    expect(first.status).toBe(200);
    const profile = await profileOf(501);
    expect(profile.auth_provider).toBe('telegram');
    const second = await callMiniapp({ action: 'auth', initData: await initDataFor(501) });
    expect(second.body.access_token).toBe(first.body.access_token);
    expect(await profileOf(501)).toEqual(profile);
  });

  it('не отдаёт жертве аккаунт, заранее созданный злоумышленником на её адрес', async () => {
    const email = 'tg_502@tg.inci-analyzer.app';
    const impostor = await h.createUser({ email });
    authUsers.set(impostor, { id: impostor, email, app_metadata: { provider: 'email' } });

    const res = await callMiniapp({ action: 'auth', initData: await initDataFor(502) });
    expect(res.status).toBe(200);
    expect((await profileOf(502)).user_id).not.toBe(impostor);
    expect(authUsers.get(impostor)!.email).toMatch(/^revoked-/);
  });

  it('без подписи не пускает', async () => {
    expect((await callMiniapp({ action: 'auth', initData: 'hash=x' })).status).toBe(403);
    expect((await callMiniapp({ action: 'auth' })).status).toBe(403);
  });
});

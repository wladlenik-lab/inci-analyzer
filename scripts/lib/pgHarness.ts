/**
 * Настоящий Postgres (PGlite, WASM) с окружением Supabase: роли, схема auth,
 * auth.uid() из JWT-claims, права по умолчанию и заглушка pg_cron.
 *
 * Зачем: статический линтер миграций видит текст SQL, но не его поведение.
 * Ошибка «column reference is ambiguous» в plpgsql всплывает только при ВЫЗОВЕ
 * функции, а дыра в RLS — только при запросе от чужой роли. Стенд накатывает
 * ВСЕ миграции в том же порядке, что и прод, и даёт вызвать их от имени гостя,
 * пользователя, админа и service_role.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PGlite, type Results } from '@electric-sql/pglite';

const MIGRATIONS_DIR = join(process.cwd(), 'supabase', 'migrations');

const SUPABASE_BOOTSTRAP = `
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE,
  encrypted_password text,
  raw_app_meta_data jsonb DEFAULT '{}'::jsonb,
  raw_user_meta_data jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT NULLIF(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub', '')::uuid
$$;
GRANT USAGE ON SCHEMA public, auth TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION auth.uid() TO anon, authenticated, service_role;
-- Supabase выдаёт права на новые объекты public всем трём ролям сразу:
-- именно поэтому забытый REVOKE у функции — это дыра, а не формальность.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON FUNCTIONS TO anon, authenticated, service_role;
CREATE SCHEMA cron;
CREATE TABLE cron.job (jobname text PRIMARY KEY, schedule text, command text);
CREATE FUNCTION cron.schedule(p_name text, p_schedule text, p_command text) RETURNS bigint
LANGUAGE sql AS $$
  INSERT INTO cron.job VALUES (p_name, p_schedule, p_command)
  ON CONFLICT (jobname) DO UPDATE SET schedule = EXCLUDED.schedule, command = EXCLUDED.command;
  SELECT 1::bigint;
$$;
`;

export type DbRole = 'anon' | 'authenticated' | 'service_role';

export interface PgHarness {
  db: PGlite;
  createUser(opts?: { email?: string; provider?: string; admin?: boolean }): Promise<string>;
  /** Выполнить SQL от имени роли с JWT пользователя; транзакция фиксируется. */
  as<T = Record<string, unknown>>(
    role: DbRole,
    userId: string | null,
    sql: string,
    params?: unknown[],
  ): Promise<T[]>;
  close(): Promise<void>;
}

export function listMigrations(): string[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((f) => f.endsWith('.sql'))
    .sort();
}

export async function startPgHarness(opts: { until?: string } = {}): Promise<PgHarness> {
  const db = new PGlite();
  await db.exec(SUPABASE_BOOTSTRAP);
  for (const file of listMigrations()) {
    if (opts.until && file > opts.until) break;
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8').replace(
      /CREATE EXTENSION IF NOT EXISTS pg_cron;/g,
      '',
    );
    try {
      await db.exec(sql);
    } catch (error) {
      throw new Error(`Migration ${file} failed: ${(error as Error).message}`, { cause: error });
    }
  }

  let seq = 0;
  return {
    db,
    async createUser({ email, provider = 'email', admin = false } = {}) {
      seq += 1;
      const res = await db.query<{ id: string }>(
        `INSERT INTO auth.users (email, raw_app_meta_data) VALUES ($1, $2) RETURNING id`,
        [email ?? `user${seq}@example.com`, JSON.stringify({ provider })],
      );
      const id = res.rows[0].id;
      if (admin) {
        await db.query(`UPDATE public.user_profiles SET is_admin = true WHERE user_id = $1`, [id]);
      }
      return id;
    },
    async as<T>(role: DbRole, userId: string | null, sql: string, params: unknown[] = []) {
      const res = (await db.transaction(async (tx) => {
        await tx.query(`SELECT set_config('request.jwt.claims', $1, true)`, [
          JSON.stringify(userId ? { sub: userId, role } : { role }),
        ]);
        await tx.exec(`SET LOCAL ROLE ${role}`);
        return tx.query<T>(sql, params);
      })) as Results<T>;
      return res.rows;
    },
    close: () => db.close(),
  };
}

import * as dotenv from 'dotenv';
import pg from 'pg';
import fs from 'fs';
import path from 'path';

dotenv.config();

// Быстрая проверка состояния живой БД: список таблиц, RLS, триггеры.
// Подключение через session pooler Supabase (пароль = service_role key).
const url = process.env.VITE_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_KEY;
const region = process.env.SUPABASE_DB_REGION || 'eu-central-1';

if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_KEY in .env');
  process.exit(1);
}
const ref = url.match(/https?:\/\/([^.]+)\.supabase\.co/)![1];

const client = new pg.Client({
  host: `aws-0-${region}.pooler.supabase.com`,
  port: 5432,
  user: `postgres.${ref}`,
  password: process.env.SUPABASE_DB_PASSWORD || key,
  database: 'postgres',
  // Строгая проверка TLS с CA-бандлом Amazon RDS (корневик self-signed,
  // отсутствует в системном хранилище Node)
  ssl: { ca: fs.readFileSync(path.resolve(process.cwd(), 'supabase/ca-rds-global.pem')) },
  connectionTimeoutMillis: 15000,
});

try {
  await client.connect();
} catch (err) {
  console.error(`Нет подключения (регион ${region}):`, (err as Error).message);
  process.exit(1);
}

const tables = await client.query(
  "SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname='public' ORDER BY tablename"
);
console.log('Таблицы + RLS:', JSON.stringify(tables.rows, null, 2));

const triggers = await client.query(
  "SELECT c.relname AS table, t.tgname AS trigger FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND NOT t.tgisinternal ORDER BY c.relname, t.tgname"
);
console.log('Триггеры:', JSON.stringify(triggers.rows, null, 2));

await client.end();

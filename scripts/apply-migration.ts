import fs from 'fs';
import path from 'path';
import * as dotenv from 'dotenv';
import pg from 'pg';

dotenv.config();

/**
 * Реальный applyer миграций: прямое подключение к Postgres Supabase
 * через session pooler (postgres.<ref>, пароль = service_role key).
 *
 * Использование:
 *   npx tsx scripts/apply-migration.ts <имя-файла.sql> [--yes]
 *   пример: npx tsx scripts/apply-migration.ts 002_security_cleanup.sql --yes
 *
 * Поведение:
 *   1. Если миграция содержит DROP TABLE — сначала снимает дамп строк
 *      удаляемых таблиц в .dbg/pre-migration-backup-<ts>.json (страховка).
 *   2. Применяет SQL одной транзакцией.
 *   3. Выводит результат/ошибку; ненулевой exit code при сбое.
 *
 * Без --yes выполняет ТОЛЬКО backup (dry-run-режим применения).
 */

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_KEY;
const dbRegion = process.env.SUPABASE_DB_REGION || 'eu-central-1'; // region pooler'а, можно переопределить в .env

if (!supabaseUrl || !serviceKey) {
  console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_KEY in .env');
  process.exit(1);
}

// project ref = поддомен в URL: https://<ref>.supabase.co
const refMatch = supabaseUrl.match(/https?:\/\/([^.]+)\.supabase\.co/);
if (!refMatch) {
  console.error(`Cannot extract project ref from URL: ${supabaseUrl}`);
  process.exit(1);
}
const projectRef = refMatch[1];

const client = new pg.Client({
  host: `aws-0-${dbRegion}.pooler.supabase.com`,
  port: 5432, // session mode
  user: `postgres.${projectRef}`,
  // Пароль БД из Dashboard (Settings → Database). service_key как fallback.
  password: process.env.SUPABASE_DB_PASSWORD || serviceKey,
  database: 'postgres',
  // Строгая проверка TLS с CA-бандлом Amazon RDS (корневик self-signed,
  // отсутствует в системном хранилище Node)
  ssl: { ca: fs.readFileSync(path.resolve(process.cwd(), 'supabase/ca-rds-global.pem')) },
  connectionTimeoutMillis: 15000,
});

async function connect(): Promise<void> {
  try {
    await client.connect();
  } catch (err) {
    console.error(`Не удалось подключиться к БД (${dbRegion}):`, (err as Error).message);
    console.error('Если регион другой — задайте SUPABASE_DB_REGION в .env (например us-east-1).');
    process.exit(1);
  }
}

const args = process.argv.slice(2);
const confirmed = args.includes('--yes');
const sqlFile = args.find((a) => !a.startsWith('--'));

if (!sqlFile) {
  console.error('Usage: npx tsx scripts/apply-migration.ts <migration.sql> [--yes]');
  process.exit(1);
}

const migrationPath = path.resolve(process.cwd(), 'supabase/migrations', sqlFile);
if (!fs.existsSync(migrationPath)) {
  console.error(`Migration file not found: ${migrationPath}`);
  process.exit(1);
}
const sql = fs.readFileSync(migrationPath, 'utf-8');

async function runQuery(query: string): Promise<{ result?: unknown; error?: string }> {
  try {
    const res = await client.query(query);
    return { result: res.rows };
  } catch (err) {
    return { error: (err as Error).message };
  }
}

async function backupTablesBeforeDrop(): Promise<void> {
  const dropMatches = [...sql.matchAll(/DROP TABLE IF EXISTS\s+(?:public\.)?(\w+)/gi)];
  const tables = [...new Set(dropMatches.map((m) => m[1]))];
  if (tables.length === 0) return;

  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.resolve(process.cwd(), `.dbg/pre-migration-backup-${ts}.json`);
  const backup: Record<string, unknown> = {};

  for (const table of tables) {
    const exists = await runQuery(
      `SELECT to_regclass('public.${table}') AS present`
    );
    if (exists.error) {
      console.error(`  [backup] ${table}: ошибка запроса (${exists.error})`);
      console.error('  Прерываюсь: без достоверного backup DROP выполнять нельзя.');
      process.exit(2);
    }
    const present = (exists.result as Array<{ present: string | null }>)?.[0]?.present;
    if (!present) {
      console.log(`  [backup] ${table}: не существует, пропускаю`);
      continue;
    }
    const rows = await runQuery(`SELECT * FROM public.${table} LIMIT 1000`);
    if (rows.error) {
      console.warn(`  [backup] ${table}: ошибка чтения (${rows.error})`);
      backup[table] = { error: rows.error };
    } else {
      backup[table] = rows.result;
      console.log(`  [backup] ${table}: ${(rows.result as unknown[])?.length ?? 0} строк сохранено`);
    }
  }

  fs.writeFileSync(backupPath, JSON.stringify(backup, null, 2), 'utf-8');
  console.log(`  Backup записан: ${backupPath}\n`);
}

async function main() {
  console.log(`Миграция: ${sqlFile}`);
  console.log(`Проект:   ${projectRef}\n`);

  await connect();

  console.log('Шаг 1: backup таблиц перед DROP...');
  await backupTablesBeforeDrop();

  if (!confirmed) {
    console.log('⚠️  Миграция НЕ применена (нет --yes).');
    console.log('    Проверьте backup выше и запустите повторно с флагом --yes.');
    process.exit(0);
  }

  console.log('Шаг 2: применяю SQL (одна транзакция)...');
  await client.query('BEGIN');
  const { result, error } = await runQuery(sql);
  if (error) {
    await client.query('ROLLBACK');
    console.error(`❌ Миграция упала (откат выполнен): ${error}`);
    process.exit(2);
  }
  await client.query('COMMIT');
  console.log('✅ Миграция применена.');
  if (Array.isArray(result) && result.length > 0) {
    console.log(JSON.stringify(result, null, 2));
  }
}

main().then(() => client.end()).catch(async (err) => {
  console.error('Fatal:', err);
  await client.end().catch(() => {});
  process.exit(3);
});

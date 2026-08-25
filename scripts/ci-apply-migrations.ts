import fs from 'fs';
import path from 'path';
import * as dotenv from 'dotenv';

dotenv.config();

/**
 * CI-applyer миграций через Supabase Management API (access token).
 *
 * Использование:
 *   npx tsx scripts/ci-apply-migrations.ts            — применить неприменённые
 *   npx tsx scripts/ci-apply-migrations.ts --seed     — создать ledger и пометить
 *                                                       ВСЕ текущие файлы применёнными
 *                                                       (без выполнения SQL)
 *
 * Ledger: supabase_migrations.schema_migrations (version PK) — тот же контракт,
 * что и у Supabase CLI, поэтому `supabase db push` в будущем останется совместим.
 *
 * ENV: SUPABASE_ACCESS_TOKEN (GitHub Secrets в CI), VITE_SUPABASE_URL.
 */

const accessToken = process.env.SUPABASE_ACCESS_TOKEN;
const supabaseUrl = process.env.VITE_SUPABASE_URL;

if (!accessToken || !supabaseUrl) {
  console.error('Missing SUPABASE_ACCESS_TOKEN or VITE_SUPABASE_URL');
  process.exit(1);
}

const refMatch = supabaseUrl.match(/https?:\/\/([^.]+)\.supabase\.co/);
if (!refMatch) {
  console.error(`Cannot extract project ref from URL: ${supabaseUrl}`);
  process.exit(1);
}
const projectRef = refMatch[1];
const seedMode = process.argv.includes('--seed');

async function runQuery(query: string): Promise<{ rows?: unknown[]; error?: string }> {
  const res = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body?.message) {
    return { error: `HTTP ${res.status}: ${JSON.stringify(body).slice(0, 300)}` };
  }
  return { rows: Array.isArray(body) ? body : [] };
}

function migrationFiles(): { version: string; name: string; file: string }[] {
  const dir = path.resolve(process.cwd(), 'supabase/migrations');
  return fs
    .readdirSync(dir)
    .filter((f) => /^\d{14}_.+\.sql$/.test(f))
    .sort()
    .map((f) => ({ version: f.slice(0, 14), name: f.slice(15, -4), file: f }));
}

async function ensureLedger(): Promise<void> {
  const { error } = await runQuery(`
    CREATE SCHEMA IF NOT EXISTS supabase_migrations;
    CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (
      version     TEXT PRIMARY KEY,
      name        TEXT,
      inserted_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  if (error) {
    console.error(`Не удалось создать ledger: ${error}`);
    process.exit(2);
  }
}

async function appliedVersions(): Promise<Set<string>> {
  const { rows, error } = await runQuery(
    'SELECT version FROM supabase_migrations.schema_migrations'
  );
  if (error) {
    console.error(`Не удалось прочитать ledger: ${error}`);
    process.exit(2);
  }
  return new Set((rows as Array<{ version: string }>).map((r) => r.version));
}

async function markApplied(version: string, name: string): Promise<void> {
  const { error } = await runQuery(
    `INSERT INTO supabase_migrations.schema_migrations (version, name)
     VALUES ('${version}', '${name}')
     ON CONFLICT (version) DO NOTHING`
  );
  if (error) {
    console.error(`Не удалось отметить ${version}: ${error}`);
    process.exit(2);
  }
}

async function main() {
  const files = migrationFiles();
  console.log(`Проект: ${projectRef} | миграций в репозитории: ${files.length}`);

  await ensureLedger();
  const applied = await appliedVersions();

  if (seedMode) {
    for (const m of files) {
      if (!applied.has(m.version)) {
        await markApplied(m.version, m.name);
        console.log(`  [seed] ${m.file} → помечена применённой`);
      }
    }
    console.log('✅ Ledger засеян: все текущие миграции помечены применёнными.');
    return;
  }

  const pending = files.filter((m) => !applied.has(m.version));
  if (pending.length === 0) {
    console.log('✅ Новых миграций нет — БД актуальна.');
    return;
  }

  for (const m of pending) {
    const sql = fs.readFileSync(path.resolve(process.cwd(), 'supabase/migrations', m.file), 'utf-8');
    console.log(`  [apply] ${m.file} ...`);
    const { error } = await runQuery(sql);
    if (error) {
      console.error(`❌ Миграция ${m.file} упала: ${error}`);
      process.exit(3);
    }
    await markApplied(m.version, m.name);
    console.log(`  [apply] ${m.file} ✅`);
  }
  console.log(`✅ Применено миграций: ${pending.length}`);
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(4);
});

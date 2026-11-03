import fs from 'fs';
import path from 'path';
import * as dotenv from 'dotenv';
import { MigrateError, runMigrations, type Transport } from './migration-apply';

/**
 * Тонкая оболочка CLI над `migration-apply.ts`: только окружение, выбор канала
 * доступа и вывод. Вся логика сверки/применения/проверки живёт в модуле и
 * покрыта тестами на фейковом сервере — потому что против настоящего сервера
 * её можно проверить только когда есть валидный токен.
 *
 * Использование:
 *   npx tsx scripts/ci-apply-migrations.ts                — план + применение недостающего
 *   npx tsx scripts/ci-apply-migrations.ts --dry-run      — только план: что применим, что adopt’им, что пропустим
 *   npx tsx scripts/ci-apply-migrations.ts --probe        — проверить SQL на настоящем сервере внутри транзакции с ROLLBACK (ничего не меняя)
 *   npx tsx scripts/ci-apply-migrations.ts --seed         — разойтись с пустым ledger'ом: записать в ledger то, что уже есть в схеме (DDL не выполняется)
 *
 * Два канала, выбирается первый доступный:
 *   A) Management API (SUPABASE_ACCESS_TOKEN) — как в CI;
 *   B) прямой TCP к pooler'у (SUPABASE_DB_PASSWORD + SUPABASE_DB_REGION).
 * Верификацию TLS-цепочки не отключаем НИКОГДА: по каналу идут DDL и пароль.
 *
 * Ledger — `supabase_migrations.schema_migrations`, тот же контракт, что у Supabase
 * CLI, поэтому `supabase db push` останется совместимым.
 */

dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL ?? process.env.SUPABASE_URL;
const accessToken = process.env.SUPABASE_ACCESS_TOKEN;
const dbPassword = process.env.SUPABASE_DB_PASSWORD;
const dbRegion = process.env.SUPABASE_DB_REGION ?? 'eu-west-3';

if (!supabaseUrl) {
  console.error('Нужен VITE_SUPABASE_URL в .env');
  process.exit(1);
}
const projectRef = supabaseUrl.match(/https?:\/\/([^.]+)\.supabase\.co/)?.[1];
if (!projectRef) {
  console.error(`URL не похож на *.supabase.co: ${supabaseUrl}`);
  process.exit(1);
}

const flags = process.argv.slice(2);

/** Канал A: Management API. Каждый вызов — отдельная сессия, поэтому батч самозамкнутый. */
function mgmtTransport(token: string): Transport {
  return {
    label: 'Management API',
    async run(sql) {
      try {
        const res = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: sql }),
        });
        const text = await res.text().catch(() => '');
        let body: unknown;
        try {
          body = JSON.parse(text);
        } catch {
          body = { message: text };
        }
        if (!res.ok || (body && (body as { message?: string }).message)) {
          return { rows: [], error: `HTTP ${res.status}: ${JSON.stringify(body).slice(0, 300)}` };
        }
        return { rows: Array.isArray(body) ? (body as Record<string, unknown>[]) : [] };
      } catch (err) {
        return { rows: [], error: (err as Error).message };
      }
    },
    async close() {},
  };
}

/** Канал B: прямой к pooler'у. Одна сессия на прогон — транзакции живут между вызовами. */
async function pgTransport(): Promise<Transport | string> {
  if (!dbPassword) return 'нет SUPABASE_DB_PASSWORD';
  let pg: typeof import('pg');
  try {
    pg = await import('pg');
  } catch {
    return 'пакет pg не установлен';
  }
  const client = new pg.Client({
    host: `aws-0-${dbRegion}.pooler.supabase.com`,
    port: 5432,
    user: `postgres.${projectRef}`,
    password: dbPassword,
    database: 'postgres',
    // TLS включён, верификация цепочки — тоже (дефолт драйвера). Отключать нельзя:
    // по каналу идут DDL и пароль от прода.
    ssl: true,
    connectionTimeoutMillis: 15_000,
  });
  try {
    await client.connect();
  } catch (err) {
    const m = (err as Error).message;
    return (
      `подключение к pooler'у не удалось: ${m}` +
      (/SELF_SIGNED_CERT|self-signed|certificate/i.test(m)
        ? '\n  Причина чаще всего в перехвате TLS локальным антивирусом/прокси: добавьте его корень в доверенные' +
          ' либо используйте --dry-run на CI, где цепочка чистая.'
        : '')
    );
  }
  return {
    label: `прямое подключение (pooler ${dbRegion})`,
    async run(sql) {
      try {
        const res = await client.query(sql);
        return { rows: (res.rows ?? []) as Record<string, unknown>[] };
      } catch (err) {
        // Упавшая транзакция абортится сервером; откатываем, чтобы следующий вызов
        // не стартовал из «current transaction is aborted».
        await client.query('ROLLBACK').catch(() => {});
        return { rows: [], error: (err as Error).message };
      }
    },
    async close() {
      await client.end().catch(() => {});
    },
  };
}

async function pickTransport(): Promise<Transport> {
  if (accessToken) {
    const t = mgmtTransport(accessToken);
    const { rows, error } = await t.run('SELECT 1 AS ok');
    if (!error && rows.length) {
      console.log(`Канал: ${t.label}`);
      return t;
    }
    console.log(`Канал Management API недоступен: ${error ?? 'пустой ответ'}`);
  } else {
    console.log('SUPABASE_ACCESS_TOKEN не задан');
  }
  const fallback = await pgTransport();
  if (typeof fallback === 'string') {
    throw new MigrateError(
      `Ни один канал не работает. Прямое подключение: ${fallback}\n` +
        'Что нужно: валидный SUPABASE_ACCESS_TOKEN (Dashboard → Account Settings → Access Tokens,' +
        ' он же должен лежать в GitHub Secrets, иначе деплой миграций молча падает)' +
        ' либо SUPABASE_DB_PASSWORD (Settings → Database → Connection string → Direct connection).',
      1,
    );
  }
  console.log(`Канал: ${fallback.label}`);
  return fallback;
}

function migrationFiles() {
  const dir = path.resolve(process.cwd(), 'supabase/migrations');
  return fs
    .readdirSync(dir)
    .filter((f) => /^\d{14}_.+\.sql$/.test(f))
    .sort()
    .map((f) => ({
      version: f.slice(0, 14),
      file: f,
      sql: fs.readFileSync(path.join(dir, f), 'utf8'),
    }));
}

async function main() {
  const files = migrationFiles();
  console.log(`Проект: ${projectRef} | файлов миграций: ${files.length}`);

  const t = await pickTransport();
  try {
    const outcome = await runMigrations(files, t, {
      dryRun: flags.includes('--dry-run') || flags.includes('--plan'),
      probe: flags.includes('--probe'),
      seed: flags.includes('--seed'),
    });
    process.exitCode = outcome.code;
  } finally {
    await t.close();
  }
}

main().then(
  () => {
    // Выход сам, когда event loop опустеет.
  },
  (err: unknown) => {
    if (err instanceof MigrateError) {
      console.error(err.message);
      process.exitCode = err.code;
      return;
    }
    console.error('Fatal:', err);
    process.exitCode = 4;
  },
);

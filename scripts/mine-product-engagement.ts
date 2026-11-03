/**
 * mine-product-engagement.ts — свёртка наблюдённого отклика в файл сборщика.
 *
 * ЗАЧЕМ. `dem` (востребованность) в каталоге обязан быть воспроизводимым:
 * сборка каталога не ходит в сеть и не зависит от того, жив ли Supabase сегодня.
 * Поэтому реальные отклики (миграция 014) выгружаются сюда отдельно, а
 * `enrich-products-compiled.ts` читает готовый JSON как фактор `observed`.
 *
 * ПОРОГ ДОВЕРИЯ. Пока событий меньше `OBSERVED_EVENT_GATE` (50 откликов минимум
 * на 20 разных карточках), файл НЕ пишется: пустые данные, возведённые в балл,
 * — это ровно та синтетика, от которой мы уходим. Молчание здесь честнее нуля.
 *
 * Запуск (нужны VITE_SUPABASE_URL + SUPABASE_SERVICE_KEY в .env):
 *   npx tsx scripts/mine-product-engagement.ts [--window 90] [--dry-run]
 *
 * ТРАНСПОРТ (правка 18.10.2026). Скрипт читал свёртку прямым подключением к
 * pooler'у, причём пароль Postgres брался как `SUPABASE_SERVICE_KEY ??
 * SUPABASE_DB_PASSWORD` — то есть при незаполненном пароле в БД уехал бы
 * service-ключ в качестве пароля (вход отказал бы, а смысл ошибки был бы
 * непонятен). RPC `product_engagement_scores` отдаёт ровно те же строки по
 * HTTPS, поэтому теперь один credential вместо двух, ни CA-файла, ни пула
 * соединений, ни региона по умолчанию (`eu-central-1` в .env не совпадает).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import * as dotenv from 'dotenv';
import path from 'node:path';
import { OBSERVED_EVENT_GATE } from '../src/services/match/productsCompile';

dotenv.config();

export {};

const OUTPUT = path.join('data', 'product-engagement-scores.json');

function arg(name: string, fallback: number): number {
  const i = process.argv.indexOf(`--${name}`);
  const value = i >= 0 ? Number(process.argv[i + 1]) : NaN;
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

async function main(): Promise<void> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) {
    console.error('Missing VITE_SUPABASE_URL or SUPABASE_SERVICE_KEY in .env');
    process.exit(1);
  }
  const windowDays = arg('window', 90);
  const dryRun = process.argv.includes('--dry-run');

  const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/rpc/product_engagement_scores`, {
    method: 'POST',
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ window_days: windowDays }),
  });
  const text = await res.text();
  if (!res.ok) {
    console.error(`product_engagement_scores → HTTP ${res.status}: ${text.slice(0, 300)}`);
    console.error(
      'Если 404 PGRST202 — в проекте не применена миграция 014 (npm run db:migrate:status).',
    );
    process.exit(1);
  }
  const rows = JSON.parse(text) as Array<[string, number | string, number | string]> | Array<{
    product_key: string;
    score: number | string;
    events: number | string;
  }>;
  // PostgREST возвращает TABLE(...) массивом объектов; массивами-кортежами
  // ответ был бы только при ином формате — принимаем обе формы явно, а не «как-нибудь».
  const normalized = rows.map((r) =>
    Array.isArray(r)
      ? { product_key: String(r[0]), score: Number(r[1]), events: Number(r[2]) }
      : {
          product_key: String(r.product_key),
          score: Number(r.score),
          events: Number(r.events),
        },
  );

  const events = normalized.reduce((sum, r) => sum + r.events, 0);
  console.log(
    `engagement rows: ${normalized.length} карточек, ${events} событий за ${windowDays} дней`,
  );
  if (
    normalized.length < OBSERVED_EVENT_GATE.products ||
    events < OBSERVED_EVENT_GATE.events
  ) {
    console.log(
      `данных ещё мало (шлюз: ≥${OBSERVED_EVENT_GATE.events} событий на ≥${OBSERVED_EVENT_GATE.products} карточках)` +
        ' — `observed` в dem не участвует, файл не перезаписывается.',
    );
    return;
  }

  const scores = Object.fromEntries(
    normalized.map((r) => [r.product_key, { score: Math.round(r.score * 1000) / 1000, events: r.events }]),
  );
  const payload = `${JSON.stringify(
    {
      _description:
        'Нормированный отклик в «Мэтче» (0..1) за окно. Пишет scripts/mine-product-engagement.ts из таблицы product_engagement (миграция 014); читает scripts/enrich-products-compiled.ts как фактор `observed`.',
      windowDays,
      totals: { products: normalized.length, events },
      scores,
    },
    null,
    2,
  )}\n`;

  if (dryRun) {
    console.log('--dry-run: файл не записан');
    console.log(payload.slice(0, 600));
    return;
  }
  const previous = existsSync(OUTPUT) ? readFileSync(OUTPUT, 'utf-8') : null;
  writeFileSync(OUTPUT, payload);
  console.log(
    `written: ${OUTPUT} (${Object.keys(scores).length} карточек, измен${previous === payload ? 'ён не был' : 'ён'})`,
  );
}

main().catch((err) => {
  console.error('mine-product-engagement failed:', err);
  process.exit(1);
});

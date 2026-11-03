/**
 * publish-to-db.ts — пакетная публикация курированных записей из очереди
 * верификации в живую базу + снятие обработанных строк.
 *
 * ЗАЧЕМ. Админка умеет ровно это, но по одной записи (`PublishKnowledgeModal`:
 * `admin_upsert_knowledge` + `admin_remove_verification_entry`). Когда очередь
 * приходит пачкой в десятки имён, тот же путь руками — это час кликов, а
 * «обновить базу потом» заканчивается тем, что очередь показывает работу,
 * которой уже нет (см. src/services/queueRecheck.ts и queueCoverage.test).
 *
 * ЧТО ДЕЛАЕТ, по шагам:
 *   1) читает `ingredient_verification_queue`;
 *   2) берёт курируемую запись из `src/data/ingredient-knowledge.json` по
 *      нормализованному имени;
 *   3) пишет её в `ingredient_knowledge_custom` (runtime-оверлей всех клиентов);
 *   4) удаляет строку очереди.
 *
 * ЧЕГО НЕ ДЕЛАЕТ. Не придумывает данные: имя без курируемой записи с источником
 * пропускается и печатается в отчёте — «молча ноль» здесь запрещён. Запись без
 * `source` не публикуется, иначе бейдж «проверено экспертом» достался бы пустоте
 * (`mergeCustomInto` повышает tier только при provenance).
 *
 * ЗАПУСК (нужны VITE_SUPABASE_URL и SUPABASE_SERVICE_KEY в .env):
 *   npx tsx scripts/publish-to-db.ts            # отчёт без записи
 *   npx tsx scripts/publish-to-db.ts --apply    # опубликовать и снять со очереди
 */
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { normalizeIngredientName } from '../src/data/ingestRegistry';

const FILE = 'src/data/ingredient-knowledge.json';
/** Пометка в ingredient_knowledge_custom.note: откуда пришла пачка. */
const NOTE = `publish-to-db ${new Date().toISOString().slice(0, 10)}: очередь верификации → зеркало ${FILE}`;

interface QueueRow {
  name: string;
}

async function main(): Promise<void> {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) {
    console.error('Нужны VITE_SUPABASE_URL и SUPABASE_SERVICE_KEY в .env');
    process.exit(1);
  }
  const apply = process.argv.includes('--apply');
  const headers: Record<string, string> = {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
  };

  const queueRes = await fetch(
    `${url}/rest/v1/ingredient_verification_queue?select=name&order=name&limit=500`,
    { headers },
  );
  if (!queueRes.ok) {
    console.error('очередь не читается:', queueRes.status, await queueRes.text());
    process.exit(1);
  }
  const queue = (await queueRes.json()) as QueueRow[];
  const overlay = JSON.parse(readFileSync(FILE, 'utf8')) as Record<
    string,
    Record<string, unknown>
  >;

  let published = 0;
  let removed = 0;
  const skipped: string[] = [];

  for (const row of queue) {
    const name = normalizeIngredientName(row.name);
    const record = overlay[name];
    if (!record || typeof record.source !== 'string' || !record.source) {
      skipped.push(`${row.name} — нет курируемой записи с источником`);
      continue;
    }
    if (!apply) {
      published++;
      removed++;
      continue;
    }
    const upsert = await fetch(`${url}/rest/v1/ingredient_knowledge_custom?on_conflict=name`, {
      method: 'POST',
      headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ name, data: record, note: NOTE }]),
    });
    if (!upsert.ok) {
      skipped.push(`${row.name} — публикация: HTTP ${upsert.status} ${await upsert.text()}`);
      continue;
    }
    const del = await fetch(
      `${url}/rest/v1/ingredient_verification_queue?name=eq.${encodeURIComponent(row.name)}`,
      { method: 'DELETE', headers: { ...headers, Prefer: 'return=minimal' } },
    );
    if (!del.ok) {
      // Запись уже опубликована — строка очереди останется, и это видно в отчёте.
      skipped.push(`${row.name} — снятие со очереди: HTTP ${del.status} ${await del.text()}`);
      continue;
    }
    published++;
    removed++;
  }

  console.log(
    `${apply ? '' : '[отчёт] '}строк в очереди: ${queue.length}, опубликовано: ${published}, снято: ${removed}, пропущено: ${skipped.length}`,
  );
  for (const s of skipped) console.log('  • ' + s);
  if (skipped.length) process.exitCode = 1;
}

void main();

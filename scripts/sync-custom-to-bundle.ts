/**
 * sync-custom-to-bundle.ts — синхронизирует одобренные admin-override записи из
 * Supabase (ingredient_knowledge_custom) обратно в статический бандл
 * (src/data/ingredient-knowledge.json), чтобы offline-версия не отставала от
 * runtime-оверлея (Волна 3, гибридная доставка знаний).
 *
 * Таблица имеет публичное чтение (RLS USING(true) для anon — миграция 007),
 * поэтому достаточно anon-ключа; запись в БД не требуется.
 *
 * Запуск:
 *   npx tsx scripts/sync-custom-to-bundle.ts --dry   # показать, что изменилось бы
 *   npx tsx scripts/sync-custom-to-bundle.ts         # применить
 *
 * ENV: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY.
 *
 * ВАЖНО: запись нормализует формат файла к JSON.stringify(2). Запускайте осознанно
 * и коммитьте результат ОТДЕЛЬНО от ручных правок данных (diff может быть большим
 * из-за нормализации форматирования, данные при этом сохраняются).
 */
import { readFileSync, writeFileSync } from 'fs';
import * as dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';

dotenv.config();

const FILE = 'src/data/ingredient-knowledge.json';

async function main(): Promise<void> {
  const url = process.env.VITE_SUPABASE_URL;
  const anon = process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anon) {
    console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY');
    process.exit(1);
  }
  const dry = process.argv.includes('--dry');

  const supabase = createClient(url, anon);
  const { data, error } = await supabase.from('ingredient_knowledge_custom').select('name,data');
  if (error) {
    console.error('Read failed:', error.message);
    process.exit(1);
  }
  const rows = (data ?? []) as Array<{ name: string; data: Record<string, unknown> }>;
  if (rows.length === 0) {
    console.log('No custom overrides to sync — bundle already authoritative.');
    return;
  }

  const bundle = JSON.parse(readFileSync(FILE, 'utf8')) as Record<string, Record<string, unknown>>;
  let added = 0;
  let merged = 0;
  for (const row of rows) {
    if (!row.data || typeof row.data !== 'object' || Array.isArray(row.data)) continue;
    const key = row.name.trim().toLowerCase();
    if (key.length < 3) continue;
    const existing = bundle[key];
    // Частичный мерж: custom-поля поверх существующих (та же семантика, что
    // admin_upsert_knowledge в migration 012: data || new).
    bundle[key] = { ...(existing ?? {}), ...row.data };
    if (existing) merged += 1;
    else added += 1;
  }

  console.log(`Custom rows: ${rows.length} (new ${added}, merged into existing ${merged})`);
  if (dry) {
    console.log('Dry run — file not written. Re-run without --dry to apply.');
    return;
  }
  writeFileSync(FILE, JSON.stringify(bundle, null, 2) + '\n');
  console.log(`Wrote ${FILE} (formatting normalized to JSON.stringify 2-space).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

/**
 * Состояние живой БД относительно миграций репозитория — два уровня.
 *
 * Причина появления (аудит админ-панели 15.10.2026): панель молчала о том, что
 * миграции 013/014 не применены, и показывала «очередь пуста» там, где не было
 * таблицы. Код говорит об этом вслух, но проверять должно чем-то — этим скриптом.
 *
 * Уровень A — HTTPS + service ключ (работает всегда, где есть .env):
 *   какие таблицы и RPC видеть PostgREST, что разрешено роли anon (спецификация
 *   OpenAPI строится под конкретный JWT, поэтому «нет в списке» для anon =
 *   «аноним вызвать не может»), есть ли нужные колонки.
 * Уровень B — Management API (SUPABASE_ACCESS_TOKEN): ledger миграций,
 *   CHECK-ограничения и тонкие права из pg_catalog. Если токен невалиден,
 *   уровень B помечается ПРОПУЩЕННЫМ, а не «FAIL» на каждом файле: «мы не
 *   знаем» и «точно не применено» — разные утверждения, и смешивать их нельзя.
 *
 * Выход ≠ 0, только когда что-то доказано отсутствует.
 *
 * Запуск: npm run db:migrate:status
 */
import * as dotenv from 'dotenv';

dotenv.config();

const url = process.env.VITE_SUPABASE_URL;
const service = process.env.SUPABASE_SERVICE_KEY;
const anon = process.env.VITE_SUPABASE_ANON_KEY;
const accessToken = process.env.SUPABASE_ACCESS_TOKEN;

if (!url || !service || !anon) {
  console.error('Нужны VITE_SUPABASE_URL + SUPABASE_SERVICE_KEY + VITE_SUPABASE_ANON_KEY в .env');
  process.exit(1);
}
const projectRef = url.match(/https?:\/\/([^.]+)\.supabase\.co/)?.[1];
if (!projectRef) {
  console.error(`VITE_SUPABASE_URL не похож на *.supabase.co: ${url}`);
  process.exit(1);
}

const problems: string[] = [];
const skipped: string[] = [];

function report(ok: boolean, label: string, detail = '') {
  console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) problems.push(label);
}
function skip(label: string, why: string) {
  console.log(`  SKIP ${label} — ${why}`);
  skipped.push(label);
}

/** Спецификация PostgREST для роли, чей ключ подставлен. */
async function openapi(key: string) {
  const res = await fetch(`${url}/rest/v1/`, {
    headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/openapi+json' },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as { paths?: Record<string, unknown> };
}

/** Запрос через pg (Management API) — уровень B, необязательный. */
let mgmtAvailable: boolean | null = null;
async function mgmt(query: string): Promise<Record<string, unknown>[]> {
  if (!accessToken) throw new Error('нет SUPABASE_ACCESS_TOKEN');
  const res = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/database/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || (body as { message?: string }).message) {
    throw new Error(`HTTP ${res.status}: ${JSON.stringify(body).slice(0, 160)}`);
  }
  return Array.isArray(body) ? (body as Record<string, unknown>[]) : [];
}

// ═══════════════ Уровень A: что видно по HTTPS ═══════════════
console.log(`\n=== Проект ${projectRef}: уровень A (service ключ, HTTPS) ===`);

let specService: Awaited<ReturnType<typeof openapi>>;
try {
  specService = await openapi(service);
} catch (err) {
  console.error(`Сервисный доступ не работает: ${(err as Error).message}`);
  process.exit(1);
}
const paths = Object.keys(specService.paths ?? {});
const tables = new Set(paths.filter((p) => !p.startsWith('/rpc/')).map((p) => p.slice(1)));
const rpcs = new Set(paths.filter((p) => p.startsWith('/rpc/')).map((p) => p.slice(5)));

for (const t of [
  'user_profiles',
  'ingredient_verification_queue',
  'ingredient_knowledge_custom',
  'error_logs',
  'shared_analysis',
]) {
  report(tables.has(t), `таблица ${t} есть в схеме`);
}
const needTables = ['product_verification_queue', 'product_engagement'];
for (const t of needTables) {
  report(tables.has(t), `таблица ${t} (миграция ${t === 'product_verification_queue' ? '013' : '014'})`);
}

const needRpcs = [
  ['admin_list_users', '004'],
  ['admin_list_verification_queue', '006'],
  ['admin_remove_verification_entry', '006'],
  ['admin_set_queue_status', '008'],
  ['admin_upsert_knowledge', '012'],
  ['admin_delete_knowledge', '012'],
  ['report_unknown_ingredients', '006'],
  ['report_unknown_products', '013'],
  ['admin_list_product_queue', '013'],
  ['admin_remove_product_entry', '013'],
  ['report_product_events', '014'],
  ['product_engagement_scores', '014'],
  ['admin_list_error_logs', '015'],
  ['admin_purge_error_logs', '015'],
  ['admin_dashboard_stats', '015'],
] as const;
for (const [fn, migration] of needRpcs) {
  report(rpcs.has(fn), `RPC ${fn}() (миграция ${migration})`);
}

// Колонка reason у очереди ингредиентов — её добавляет 013; проверяем выборкой.
const reasonProbe = await fetch(`${url}/rest/v1/ingredient_verification_queue?select=name,reason&limit=1`, {
  headers: { apikey: service, Authorization: `Bearer ${service}` },
});
const reasonBody = await reasonProbe.text();
report(
  reasonProbe.ok && !/42703|does not exist/.test(reasonBody),
  'колонка ingredient_verification_queue.reason (013)',
  reasonProbe.ok ? '' : reasonBody.slice(0, 70),
);

// Доступ анонима проверяется РЕАЛЬНЫМИ ЗАПРОСАМИ, а не списком из спецификации.
// Причина (найдено прогоном этого скрипта 17.10.2026): hosted PostgREST не
// отдаёт OpenAPI-спецификацию роли anon (HTTP 401), и прежняя проверка по
// спецификации превращалась в SKIP — то есть два главных утверждения скрипта
// («аноним не читает чужие таблицы» и «анониму недоступны admin-RPC») не
// проверялись вообще. Поведение проверяется поведенчески; спецификация остаётся
// приятным дополнением, когда сервер её всё же отдаёт.
console.log('\n=== Уровень A: доступ анонима (реальные запросы) ===');

const anonGet = async (path: string) => {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    headers: { apikey: anon!, Authorization: `Bearer ${anon}` },
  });
  return { status: res.status, text: (await res.text()).trim() };
};

for (const table of ['user_profiles', 'error_logs', 'payments']) {
  const probe = await anonGet(`${table}?select=*&limit=5`);
  const closed =
    probe.status === 401 ||
    probe.status === 403 ||
    probe.text === '[]' ||
    /permission denied|row-level security/i.test(probe.text);
  report(closed, `аноним не читает ${table}`, `HTTP ${probe.status} ${probe.text.slice(0, 60)}`);
}

// ingredient_knowledge_custom — публичное чтение ПО ЗАМЫСЛУ (миграция 007:
// знания не чувствительны и нужны всем клиентам, включая анонимных; тот же
// контракт проверяет audit-security-boundary.ts). Дыра была бы не в чтении,
// а в публичной ЗАПИСИ — её и проверяем, как в живом аудите.
{
  const read = await anonGet('ingredient_knowledge_custom?select=name&limit=1');
  report(read.status === 200, 'knowledge_custom: публичное чтение разрешено (by design)', `HTTP ${read.status}`);
  const write = await fetch(`${url}/rest/v1/ingredient_knowledge_custom`, {
    method: 'POST',
    headers: {
      apikey: anon!,
      Authorization: `Bearer ${anon}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ name: 'db-status-probe', data: { probe: true } }),
  });
  report(
    write.status === 401 || write.status === 403,
    'knowledge_custom: публичная запись запрещена',
    `anon INSERT=${write.status}`,
  );
}

for (const [fn, args] of [
  ['admin_list_users', { p_limit: 1 }],
  ['admin_dashboard_stats', {}],
  ['is_current_user_admin', {}],
] as Array<[string, Record<string, unknown>]>) {
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: anon!, Authorization: `Bearer ${anon}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const body = (await res.text()).trim();
  // 404 PGRST202 = функции в схеме ещё нет (миграция не применена) — она тоже
  // не доступна анониму, но называть это «отказом» нельзя: это другой факт.
  const absent = res.status === 404 && body.includes('PGRST202');
  const denied =
    res.status === 401 ||
    res.status === 403 ||
    /admin access required|permission denied/i.test(body);
  report(
    denied || absent,
    `RPC ${fn}() для anon закрыт`,
    absent ? `HTTP 404 — функции ещё нет в схеме` : `HTTP ${res.status} ${body.slice(0, 60)}`,
  );
}

try {
  const specAnon = await openapi(anon!);
  const anonPaths = Object.keys(specAnon.paths ?? {});
  const leakedTables = [
    'user_profiles',
    'error_logs',
    'payments',
  ].filter((t) => anonPaths.includes(`/${t}`));
  const leakedRpcs = anonPaths
    .filter((p) => p.startsWith('/rpc/admin_'))
    .map((p) => p.slice('/rpc/'.length));
  report(leakedTables.length === 0, 'спецификация anon не перечисляет таблицы данных', leakedTables.join(', '));
  report(leakedRpcs.length === 0, 'спецификация anon не перечисляет admin-RPC', leakedRpcs.join(', '));
} catch (err) {
  skip(
    'перечисление поверхности anon по OpenAPI',
    `hosted PostgREST не отдаёт спецификацию этой роли (${(err as Error).message}) — доступ проверен запросами выше`,
  );
}

// ═══════════════ Уровень B: ledger и тонкости прав ═══════════════
console.log('\n=== Уровень B (Management API) ===');
try {
  const rows = await mgmt('SELECT version FROM supabase_migrations.schema_migrations ORDER BY version');
  mgmtAvailable = true;
  const ledger = new Set(rows.map((r) => String(r.version)));
  console.log(`  ledger доступен, отмечено миграций: ${ledger.size}`);
  if (ledger.size === 0) {
    skip('ledger пуст', 'возможно, применялись в обход ledger — см. факты уровня A выше');
  }
} catch (err) {
  mgmtAvailable = false;
  skip('ledger + CHECK + pg_catalog права', (err as Error).message);
  console.log(
    '  Подсказка: выдать токен можно в Dashboard → Account → Access Tokens,' +
      ' либо применить миграции через CI (npm run db:migrate в пайплайне deploy).',
  );
}

if (mgmtAvailable) {
  try {
    const cons = await mgmt("SELECT conname FROM pg_constraint WHERE connamespace='public'::regnamespace");
    const names = new Set(cons.map((c) => String(c.conname)));
    for (const c of [
      'error_logs_message_len',
      'error_logs_stack_len',
      'error_logs_message_not_empty',
      'ingredient_queue_reason_check',
    ]) {
      report(names.has(c), `CHECK ${c}`);
    }
  } catch (err) {
    skip('проверка CHECK', (err as Error).message);
  }
}

const missing = [...needRpcs.map(([f]) => f)].filter((f) => !rpcs.has(f));
console.log('\n=== ИТОГ ===');
if (problems.length === 0) {
  console.log('  ✅ статус чистый: всё необходимое в схеме есть');
} else {
  console.log(`  ❌ доказано отсутствует: ${problems.length} пункт(ов)`);
  for (const p of problems) console.log(`     · ${p}`);
  if (missing.length) {
    console.log(`\n  Какой миграцией это закрывается: ${[...new Set(needRpcs.filter(([f]) => missing.includes(f)).map(([, m]) => m))].join(', ')}`);
  }
}
if (skipped.length) console.log(`\n  проверено не было (нет доступа): ${skipped.length}`);
process.exit(problems.length === 0 ? 0 : 1);

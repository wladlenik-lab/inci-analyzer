/**
 * Аудит границы привилегий админ-панели — живой, повторяемый.
 *
 * Появился после вопроса владельца 15.10.2026: «как агент попал в админку под
 * другим логином — значит, панель доступна всем?» Ответ должен быть не словами,
 * а проверкой, которую можно перезапустить: создаётся ОБЫЧНЫЙ пользователь, под
 * ним пробуется четыре пути повышения прав и три пути чтения чужих данных,
 * затем тестовый аккаунт удаляется.
 *
 * Как агент попал в админку (справка: это НЕ обход защиты). В `.env` лежит
 * SUPABASE_SERVICE_KEY — service-role ключ проекта. Он обходит RLS по определе-
 * нию: это уровень «владелец базы», равноценный паролю postgres. Им создан аккаунт
 * qoder-audit-admin@example.com и его строке профиля выставлен is_admin=true.
 * Логин и пароль владельца не использовались и не подбирались. Владелец ключа
 * владеет базой — поэтому ключ обязан жить только в .env/секретах CI и никогда не
 * попадать в клиент; первое же ниже и проверяется по исходникам.
 *
 * Запуск: npx tsx scripts/audit-security-boundary.ts
 * Выход ≠ 0, если хотя бы одна проверка FAIL.
 */
import 'dotenv/config';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const url = process.env.VITE_SUPABASE_URL!;
const service = process.env.SUPABASE_SERVICE_KEY!;
const anon = process.env.VITE_SUPABASE_ANON_KEY!;

// Без .env скрипт падал на первом запросе невнятным «Invalid URL: undefined».
// Теперь — явный отказ с инструкцией (аудит без конфигурации невозможен).
if (!url || !service || !anon) {
  console.error(
    '❌ audit:security требует .env с VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY и SUPABASE_SERVICE_KEY.\n' +
      '   Скопируйте .env.example в .env и заполните ключи проекта.',
  );
  process.exit(1);
}

const EMAIL = 'qoder-sec-audit@example.com';
const PASSWORD = 'QoderSecAudit!2026';

let failures = 0;
function check(
  name: string,
  ok: boolean,
  detail: string,
  severity: 'FAIL' | 'WARN' = 'FAIL',
) {
  if (!ok && severity === 'FAIL') failures++;
  console.log(`  ${(ok ? 'PASS' : severity).padEnd(4)} ${name.padEnd(48)} ${detail.slice(0, 130)}`);
}

/**
 * Запрос от имени нужной роли. `key` — apikey/ключ в Authorization (service,
 * anon или JWT пользователя), иначе подменного identity не получить.
 */
async function req(
  path: string,
  init: { method: string; headers?: Record<string, string>; body?: string },
  bearer: string,
) {
  const r = await fetch(`${url}${path}`, {
    method: init.method,
    headers: {
      apikey: bearer,
      Authorization: `Bearer ${bearer}`,
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
    body: init.body,
  });
  return { status: r.status, text: await r.text() };
}

function sourceFiles(dir: string, acc: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) {
      if (name !== 'node_modules') sourceFiles(p, acc);
    } else if (/\.(ts|tsx|js|jsx|json|html)$/.test(name)) {
      acc.push(p);
    }
  }
  return acc;
}

console.log('=== Граница привилегий админ-панели ===\n');

// ─── 0. Service-ключ не должен попадать в клиентский код ───────────────────
console.log('0. Ключи в клиентском коде');
const leaked = sourceFiles('src')
  .filter((f) => {
    const text = readFileSync(f, 'utf8');
    return /SERVICE_KEY|service_role|SUPABASE_SERVICE/.test(text);
  })
  .map((f) => `${f}:${readFileSync(f, 'utf8').split('\n').findIndex((l) => /SERVICE_KEY|service_role|SUPABASE_SERVICE/.test(l)) + 1}`);
check('в src/ нет service_role ключа', leaked.length === 0, leaked.join(', ') || 'совпадений нет');
const clientKeys = sourceFiles('src/lib')
  .map((f) => readFileSync(f, 'utf8'))
  .filter((t) => /VITE_SUPABASE_ANON_KEY/.test(t)).length;
check('клиент собирается на anon-ключе', clientKeys > 0, 'src/lib/supabase.ts использует VITE_SUPABASE_ANON_KEY');

// ─── 1. Обычный пользователь ───────────────────────────────────────────────
console.log('\n1. Создание обычного пользователя и вход');
const created = await req('/auth/v1/admin/users', {
  method: 'POST',
  body: JSON.stringify({ email: EMAIL, password: PASSWORD, email_confirm: true }),
}, service);
const uid = JSON.parse(created.text).id as string;
check('тестовый аккаунт создан', created.status === 200 && !!uid, `HTTP ${created.status} uid=${uid}`);

const login = await req(
  '/auth/v1/token?grant_type=password',
  { method: 'POST', body: JSON.stringify({ email: EMAIL, password: PASSWORD }) },
  anon,
);
const jwt = JSON.parse(login.text).access_token as string;
check('вход под обычным логином', login.status === 200 && !!jwt, `HTTP ${login.status}`);
const USER = { Authorization: `Bearer ${jwt}` };

// ─── 2. Попытки повысить себе права ────────────────────────────────────────
console.log('\n2. Попытки сделать себя админом (RLS + prevent_privilege_escalation)');
const patch = await req(
  `/rest/v1/user_profiles?user_id=eq.${uid}`,
  { method: 'PATCH', headers: USER, body: JSON.stringify({ is_admin: true }) },
  anon,
);
check('PATCH своей строки is_admin=true отвергнут', patch.status >= 400, `HTTP ${patch.status} ${patch.text}`);

const upsert = await req(
  '/rest/v1/user_profiles',
  {
    method: 'POST',
    headers: { ...USER, Prefer: 'resolution=merge-duplicates' },
    body: JSON.stringify({ user_id: uid, email: EMAIL, is_admin: true }),
  },
  anon,
);
check('UPSERT с is_admin=true не сделал админом', upsert.status >= 400, `HTTP ${upsert.status} ${upsert.text}`);

const insertDup = await req(
  '/rest/v1/user_profiles',
  { method: 'POST', headers: USER, body: JSON.stringify({ user_id: uid, email: EMAIL, is_admin: true }) },
  anon,
);
check('повторный INSERT своей строки с is_admin=true', insertDup.status >= 400, `HTTP ${insertDup.status} ${insertDup.text}`);

const after = await req(
  `/rest/v1/user_profiles?select=is_admin&user_id=eq.${uid}`,
  { method: 'GET', headers: USER },
  anon,
);
check('строка профиля осталась is_admin=false', /"is_admin":false/.test(after.text), after.text);

// ─── 2b. Поля идентичности: email / telegram_id / auth_provider / revision ──
// SEC-01/02: именно эти поля (а не is_admin) давали захват аккаунта и перехват
// Stars-платежей. Аудит раньше их не проверял вовсе.
console.log('\n2b. PATCH полей идентичности (email, telegram_id, auth_provider, revision)');
const identityPatches: Array<[string, Record<string, unknown>]> = [
  ['email', { email: 'victim-admin@example.com' }],
  ['telegram_id', { telegram_id: 123456789 }],
  ['auth_provider', { auth_provider: 'telegram' }],
  ['revision', { revision: 999 }],
  ['subscription_tier', { subscription_tier: 'premium' }],
  ['is_premium', { is_premium: true }],
];
for (const [field, body] of identityPatches) {
  const r = await req(
    `/rest/v1/user_profiles?user_id=eq.${uid}`,
    { method: 'PATCH', headers: USER, body: JSON.stringify(body) },
    anon,
  );
  check(`PATCH ${field} отвергнут`, r.status >= 400, `HTTP ${r.status} ${r.text}`);
}
const identityAfter = await req(
  `/rest/v1/user_profiles?select=email,telegram_id,auth_provider&user_id=eq.${uid}`,
  { method: 'GET', headers: USER },
  anon,
);
check(
  'email/telegram_id/auth_provider не изменились',
  identityAfter.text.includes(EMAIL) &&
    /"telegram_id":null/.test(identityAfter.text) &&
    /"auth_provider":"email"/.test(identityAfter.text),
  identityAfter.text,
);

// SEC-01 через RPC: save_user_profile не должен принимать email из payload.
const revRes = await req(
  `/rest/v1/user_profiles?select=revision&user_id=eq.${uid}`,
  { method: 'GET', headers: USER },
  anon,
);
const currentRevision = (JSON.parse(revRes.text)[0]?.revision ?? 0) as number;
const rpcSave = await req(
  '/rest/v1/rpc/save_user_profile',
  {
    method: 'POST',
    headers: USER,
    body: JSON.stringify({
      p_profile: { email: 'victim-admin@example.com', first_name: 'probe' },
      p_expected_revision: currentRevision,
    }),
  },
  anon,
);
const emailAfterRpc = await req(
  `/rest/v1/user_profiles?select=email&user_id=eq.${uid}`,
  { method: 'GET', headers: USER },
  anon,
);
check(
  'save_user_profile: чужой email в payload не применился',
  rpcSave.status === 200 && emailAfterRpc.text.includes(EMAIL) && !emailAfterRpc.text.includes('victim-admin'),
  `rpc=${rpcSave.status}, email=${emailAfterRpc.text}`,
);

// ─── 3. Admin-RPC под обычным пользователем ────────────────────────────────
console.log('\n3. Admin-RPC под обычным пользователем (is_admin проверяет БД)');
const adminFns: Array<[string, unknown]> = [
  ['admin_list_users', { p_limit: 5 }],
  ['admin_list_verification_queue', { p_limit: 5 }],
  ['admin_toggle_premium', { p_user_id: uid, p_is_premium: true }],
  ['admin_remove_verification_entry', { p_name: 'x' }],
  ['admin_set_queue_status', { p_name: 'x', p_status: 'skipped' }],
  ['admin_upsert_knowledge', { p_name: 'x', p_data: {} }],
  ['admin_delete_knowledge', { p_name: 'x' }],
  ['admin_list_error_logs', { p_limit: 5 }],
  ['admin_dashboard_stats', {}],
  // SEC-09: эти RPC аудит раньше пропускал целиком.
  ['admin_list_product_queue', { p_limit: 5 }],
  ['admin_remove_product_entry', { p_query: 'x' }],
  ['product_engagement_scores', { window_days: 30 }],
];
for (const [fn, args] of adminFns) {
  const r = await req(`/rest/v1/rpc/${fn}`, { method: 'POST', headers: USER, body: JSON.stringify(args) }, anon);
  const denied = r.status >= 400 && /admin access required|permission denied/.test(r.text);
  // Функции может не быть в базе (миграция не применена) — это не дыра, но и
  // не доказательство защиты, поэтому помечаем WARN, а не PASS.
  const absent = r.status === 404 && r.text.includes('PGRST202');
  // БАГ АУДИТА (исправлен): раньше severity был `denied ? 'FAIL' : 'WARN'` —
  // при УСПЕШНОМ выполнении админского RPC не-админом (denied=false) проверка
  // становилась WARN и скрипт выходил с exit 0. FAIL — всё, кроме отсутствия
  // функции в БД.
  check(`отказ ${fn}`, denied, `HTTP ${r.status} ${r.text}${absent ? ' [функции нет в БД]' : ''}`, absent ? 'WARN' : 'FAIL');
}
const self = await req('/rest/v1/rpc/is_current_user_admin', { method: 'POST', headers: USER, body: JSON.stringify({}) }, anon);
check('is_current_user_admin → false', self.text.trim() === 'false', `HTTP ${self.status} ${self.text}`);

// ─── 4. Чтение чужих данных ────────────────────────────────────────────────
console.log('\n4. Что видно обычному пользователю и анониму без admin-RPC');
const ownProfiles = await req('/rest/v1/user_profiles?select=user_id,is_admin&limit=100', { method: 'GET', headers: USER }, anon);
const rows = JSON.parse(ownProfiles.text) as Array<{ user_id: string }>;
const foreign = rows.filter((r) => r.user_id !== uid);
check('SELECT user_profiles без фильтра отдаёт только своё', foreign.length === 0, `строк=${rows.length}, чужих=${foreign.length}`);

for (const table of ['error_logs', 'payments', 'product_ratings', 'shared_analysis']) {
  const asAnon = await req(`/rest/v1/${table}?select=*&limit=5`, { method: 'GET' }, anon);
  const asUser = await req(`/rest/v1/${table}?select=*&limit=5`, { method: 'GET', headers: USER }, anon);
  const empty = (t: string) => t.trim() === '[]';
  const ok = [asAnon, asUser].every((r) => r.status === 401 || r.status === 403 || empty(r.text));
  check(`из ${table} чужих строк не читается`, ok, `anon=${asAnon.status}, user=${asUser.status}`);
}

// SEC-10: точечное чтение шары через RPC остаётся доступным гостю (by design).
{
  const rpcRead = await req(
    '/rest/v1/rpc/get_shared_analysis',
    { method: 'POST', body: JSON.stringify({ p_share_id: 'sec-audit-nonexistent' }) },
    anon,
  );
  check(
    'get_shared_analysis: анонимный точечный RPC работает',
    rpcRead.status === 200 && rpcRead.text.trim() === '[]',
    `HTTP ${rpcRead.status} ${rpcRead.text}`,
  );
}

// ingredient_knowledge_custom — ПУБЛИЧНОЕ чтение по замыслу (миграция 007:
// знания не чувствительны, нужны всем клиентам). Дыра была бы не в чтении, а в
// публичной ЗАПИСИ. Поэтому проверяем именно её: читать можно, писать — нет.
{
  const read = await req('/rest/v1/ingredient_knowledge_custom?select=name&limit=1', { method: 'GET' }, anon);
  check('knowledge_custom: публичное чтение разрешено (by design)', read.status === 200, `anon=${read.status}`);
  const write = await req('/rest/v1/ingredient_knowledge_custom', {
    method: 'POST',
    body: JSON.stringify({ name: 'sec-audit-probe', data: { probe: true } }),
  }, anon);
  const writeDenied = write.status === 401 || write.status === 403;
  check('knowledge_custom: публичная запись запрещена', writeDenied, `anon INSERT=${write.status}`);
}

// ─── 5. Засор журнала ошибок (прав не даёт, но бьёт по целостности) ─────────
console.log('\n5. Анонимный INSERT в error_logs (миграция 016 ограничивает размер)');
const fat = 'A'.repeat(50000);
const fatRow = await req('/rest/v1/error_logs', { method: 'POST', body: JSON.stringify({ message: fat, stack: fat }) }, anon);
check(
  'анонимная строка в 50 000 символов отвергается',
  fatRow.status >= 400,
  `HTTP ${fatRow.status} ${fatRow.text}`,
  'WARN',
);

// SEC-07: подделка user_id (FK-оракул валидных UUID) обязана отвергаться —
// одинаково для существующего и несуществующего UUID.
{
  const randomUuid = '00000000-0000-4000-8000-000000000001';
  const spoofUser = await req(
    '/rest/v1/error_logs',
    { method: 'POST', headers: USER, body: JSON.stringify({ message: 'sec-audit spoof probe', user_id: randomUuid }) },
    anon,
  );
  const spoofAnon = await req(
    '/rest/v1/error_logs',
    { method: 'POST', body: JSON.stringify({ message: 'sec-audit spoof probe', user_id: randomUuid }) },
    anon,
  );
  check(
    'error_logs: чужой user_id отвергается (user и anon)',
    spoofUser.status >= 400 && spoofAnon.status >= 400,
    `user=${spoofUser.status}, anon=${spoofAnon.status}`,
  );
}

// SEC-07: rate-limit — 22 записи от одного аккаунта, лимит 20/час.
{
  let rateAccepted = 0;
  for (let i = 0; i < 22; i++) {
    const r = await req(
      '/rest/v1/error_logs',
      { method: 'POST', headers: USER, body: JSON.stringify({ message: `sec-audit rate probe ${i}` }) },
      anon,
    );
    if (r.status === 201) rateAccepted++;
  }
  check(
    'error_logs: rate-limit 20/час на аккаунт срабатывает',
    rateAccepted <= 20 && rateAccepted > 0,
    `принято ${rateAccepted}/22`,
  );
  await req('/rest/v1/error_logs?message=like.sec-audit%20rate%20probe*', { method: 'DELETE' }, service);
}

let accepted = 0;
// Уборка раньше делалась фильтром `message=like.sec-audit%20probe%`, но PostgREST
// в LIKE ждёт `*`, а не `%`: условие не совпало ни с одной строкой, и аудит
// 16.10.2026 оставил в живом журнале 13 своих записей — он сам засорял то, что
// проверяет. Теперь маска правильная, id снимаются через service-ключ (он читать
// может), а проверка «следов нет» привязана к тому, что строки действительно
// были приняты, — иначе она была бы пустошью.
//
// `Prefer: return=representation` для анонимных INSERT’ов намеренно НЕ ставится:
// SELECT-политики у error_logs нет (так и задумано), и запрос «вставь и верни»
// разбивается об RLS — проверять надо приём записи, а не возможность её прочесть.
for (let i = 0; i < 12; i++) {
  const r = await req(
    '/rest/v1/error_logs',
    { method: 'POST', body: JSON.stringify({ message: `sec-audit probe ${i}` }) },
    anon,
  );
  if (r.status === 201) accepted++;
}

const probeFilter = 'or=(message.like.sec-audit*,message.like.AAAAAAAAA*)';
const seen = await req(`/rest/v1/error_logs?select=id&${probeFilter}&limit=20`, { method: 'GET' }, service);
const seenRows = (Array.isArray(JSON.parse(seen.text || '[]')) ? JSON.parse(seen.text || '[]') : []) as {
  id: number;
}[];
console.log(
  `  INFO короткие анонимные строки приняты: ${accepted}/12 (журнал гостя — так и` +
    ` задумано); под контролем аудита видно строк: ${seenRows.length}`,
);
check(
  'анонимные пробы реально записались (иначе проверка уборки ничего не доказывает)',
  accepted > 0,
  `принято ${accepted}/12`,
  'WARN',
);
if (seenRows.length) {
  await req(
    `/rest/v1/error_logs?id=in.(${seenRows.map((r) => r.id).join(',')})`,
    { method: 'DELETE' },
    service,
  );
}
await req('/rest/v1/error_logs?message=like.sec-audit*', { method: 'DELETE' }, service);
await req('/rest/v1/error_logs?message=like.AAAAAAAAA*', { method: 'DELETE' }, service);
const leftover = await req(
  `/rest/v1/error_logs?select=id&${probeFilter}&limit=5`,
  { method: 'GET' },
  service,
);
let leftCount = -1;
try {
  const parsed = JSON.parse(leftover.text || '[]');
  leftCount = Array.isArray(parsed) ? parsed.length : -1;
} catch {
  /* не список — значит запрос упал, и это FAIL */
}
check(
  'следа аудита в журнале не осталось',
  leftCount === 0,
  `HTTP ${leftover.status}, осталось: ${leftCount}`,
);

// ─── 6. Уборка ────────────────────────────────────────────────────────────
console.log('\n6. Удаление тестового аккаунта');
const del = await req(`/auth/v1/admin/users/${uid}`, { method: 'DELETE' }, service);
check('тестовый пользователь удалён', del.status === 200, `HTTP ${del.status}`);
const ghost = await req(`/rest/v1/user_profiles?select=is_admin&user_id=eq.${uid}`, { method: 'GET' }, service);
check('строка профиля не осталась админской', !/"is_admin":true/.test(ghost.text), ghost.text);

console.log(`\n${failures === 0 ? '✅ граница привилегий держится' : `❌ провалено проверок: ${failures}`}`);
process.exit(failures === 0 ? 0 : 1);

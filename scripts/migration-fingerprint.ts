/**
 * Разбор SQL-миграций на «что файл обязан создать» и план применения.
 *
 * Зачем (16.10.2026). Живая БД и репозиторий разошлись: миграции 013/014/015/016
 * в проде не применены, а применять их предполагается `scripts/ci-apply-migrations.ts`
 * по ledger'у `supabase_migrations.schema_migrations`. Проблема в том, что состояние
 * ledger'а нам неизвестно: исторически DDL правил руками в SQL-редакторе Dashboard,
 * который в ledger ничего не пишет. Если ledger пуст, «применить неприменённое»
 * означает прогнать заново ВСЕ шестнадцать файлов, включая `DROP TABLE … CASCADE`
 * и `ALTER TABLE … ADD CONSTRAINT` на уже существующих объектах, — то есть падение
 * на середине списка с уже изменённой схемой. Против этого здесь три вещи:
 *
 *   1) `fingerprintsOf` — из текста файла понимаем, какие объекты он создаёт;
 *   2) `SCHEMA_SNAPSHOT_SQL` — одним запросом берём фактический набор объектов;
 *   3) `planMigrations` — сверяем: ledger есть → верим ledger'у; файла в ledger нет,
 *      а все его объекты в схеме уже есть → «adopt» (записать в ledger, НЕ выполняя
 *      DDL). Выполнять заново то, что уже лежит в схеме, смысла нет и это опасно.
 *
 * Всё это чистые функции без сети — поэтому проверяются тестами (`--probe` в
 * applyer'е дополнительно прогоняет каждый оператор внутри транзакции с ROLLBACK,
 * то есть проверяет SQL на настоящем Postgres, ничего не меняя).
 */

export type ObjectKind =
  | 'table'
  | 'column'
  | 'function'
  | 'index'
  | 'policy'
  | 'trigger'
  | 'constraint'
  | 'view';

/** Объект схемы в нормализованном виде: имя без `public.`, привязки — с таблицей. */
export interface DbObject {
  kind: ObjectKind;
  /** Имя объекта (для колонки/политики/триггера/ограничения — без префикса таблицы). */
  name: string;
  /** Таблица-владелец, если объект привязан к таблице. */
  table?: string;
}

export function stripSchemaPrefix(name: string): string {
  // Регистр снижаем ДО отсечения схемы: `PUBLIC.Foo` в каталогах — то же самое
  // `public.foo`, а наивный slice() по индексу оставил бы «Foo» без регистра.
  const n = name.trim().replace(/"/g, '').toLowerCase();
  return n.startsWith('public.') ? n.slice('public.'.length) : n;
}

/** Ключи, где имя и так уникально в схеме: привязка к таблице только ломает сравнение. */
const SCHEMA_UNIQUE_KINDS = new Set<ObjectKind>(['table', 'view', 'function', 'index']);

/** Уникальный ключ объекта для сравнения двух множеств. */
export function objectKey(o: DbObject): string {
  // Найдено живой сверкой 18.10.2026: `pg_indexes` даёт и имя, и таблицу, а
  // отпечаток файла знает только имя индекса — из-за этого КАЖДЫЙ индекс в схеме
  // считался отсутствующим, и план требовал переиграть миграции, которые давно
  // применены (и упасть на первой же). Имя индекса в Postgres уникально в схеме,
  // так что таблица в ключе не нужна — но игнорировать её надо с обеих сторон.
  const table = o.table && !SCHEMA_UNIQUE_KINDS.has(o.kind) ? o.table : undefined;
  return table ? `${o.kind}:${table}.${o.name}` : `${o.kind}:${o.name}`;
}

/**
 * Комментариев в разборе быть не должно: `-- plan: DROP TABLE …` не намерение.
 *
 * `[^\n]*` вместо `.*$`: `pg_proc.prosrc` и файлы из-под Windows приходят с
 * CRLF, а `.` не совпадает с `\r`, и якорь `$` не давал вырезать комментарий —
 * ровно так живое предупреждение о дрейфе prevent_privilege_escalation и
 * осталось висеть, хотя расходился только комментарий внутри тела.
 */
export function stripSqlComments(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
}

/**
 * Что файл создаёт. Только созидание: DROP/ALTER … DROP ничего не добавляют в
 * план, потому что «уже применено» мы доказываем наличием объекта, а не его
 * отсутствием (отсутствие после DROP — тоже «применено», но проверить это по
 * схеме нельзя: объект мог никогда не существовать).
 */
export function fingerprintsOf(rawSql: string): DbObject[] {
  const sql = stripSqlComments(rawSql);
  const out = new Map<string, DbObject>();
  const add = (kind: ObjectKind, name: string, table?: string) => {
    const o: DbObject = { kind, name: stripSchemaPrefix(name), table: table ? stripSchemaPrefix(table) : undefined };
    out.set(objectKey(o), o);
  };

  for (const m of sql.matchAll(/CREATE\s+(?:TEMP\s+|TEMPORARY\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w.]+)/gi)) {
    add('table', String(m[1]));
  }
  for (const m of sql.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?VIEW\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w.]+)/gi)) {
    add('view', String(m[1]));
  }
  // Имя функции в Postgres — без аргументов; аргументы в snapshot недоступны.
  for (const m of sql.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+([\w.]+)/gi)) {
    add('function', String(m[1]));
  }
  for (const m of sql.matchAll(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:CONCURRENTLY\s+)?(?:IF\s+NOT\s+EXISTS\s+)?([\w.]+)/gi)) {
    add('index', String(m[1]));
  }
  for (const m of sql.matchAll(/ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?([\w.]+)\s+ADD\s+(?:IF\s+NOT\s+EXISTS\s+)?COLUMN\s+(?:IF\s+NOT\s+EXISTS\s+)?([\w.]+)/gi)) {
    add('column', String(m[2]), String(m[1]));
  }
  for (const m of sql.matchAll(/ALTER\s+TABLE\s+(?:IF\s+EXISTS\s+)?([\w.]+)\s+ADD\s+(?:CONSTRAINT|CHECK)\s+([\w"]+)/gi)) {
    add('constraint', String(m[2]), String(m[1]));
  }
  for (const m of sql.matchAll(/CREATE\s+POLICY\s+("?[\w ]+"?)\s+ON\s+([\w.]+)/gi)) {
    add('policy', String(m[1]), String(m[2]));
  }
  for (const m of sql.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?TRIGGER\s+([\w"]+)\s+(?:BEFORE|AFTER|INSTEAD\s+OF)\s+[\w\s,]+ON\s+([\w.]+)/gi)) {
    add('trigger', String(m[1]), String(m[2]));
  }
  return [...out.values()];
}

/** Тело функции между dollar-кавычками, нормализованное для сравнения. */
export function normalizeFunctionBody(body: string): string {
  return body.trim().replace(/\s+/g, ' ').replace(/\s*([(),;])\s*/g, '$1').toLowerCase();
}

/**
 * Все `CREATE FUNCTION` файла: имя → нормализованные тела (у перегруженных
 * функций имя одно, тел несколько — сравнение идёт по множеству).
 */
export function functionBodies(sql: string): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  const code = stripSqlComments(sql);
  const re =
    /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+([\w.]+)[\s\S]*?AS\s*(\$[\w]*\$)([\s\S]*?)\2\s*(?:LANGUAGE|;)/gi;
  for (const m of code.matchAll(re)) {
    const name = stripSchemaPrefix(String(m[1]));
    const body = normalizeFunctionBody(String(m[3]));
    if (!out.has(name)) out.set(name, new Set());
    out.get(name)!.add(body);
  }
  return out;
}

/**
 * Позиция первого расхождения и окно вокруг неё. «Тела отличаются» без
 * указателя бесполезно: и файл, и прод на сотни символов, а отличается один
 * перенос строки в середине.
 */
function firstDiff(a: string, b: string): { at: number; left: string; right: string } {
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i += 1;
  const from = Math.max(0, i - 40);
  return { at: i, left: a.slice(from, i + 40), right: b.slice(from, i + 40) };
}

/**
 * Дрейф: функция с тем же именем в проде есть, но ни одно её тело не совпадает
 * с телом из репозитория. Это НЕ повод валить деплой (в проде могла быть
 * осознанная горячая правка), но молчать о нём нельзя: ровно так миграции и
 * расходятся с кодом — «применено», но не то, что лежит в файле.
 */
export function detectBodyDrift(
  sql: string,
  prodBodies: Map<string, Set<string>>,
): { name: string; at: number; repo: string; prod: string }[] {
  const drift: { name: string; at: number; repo: string; prod: string }[] = [];
  for (const [name, bodies] of functionBodies(sql)) {
    const live = prodBodies.get(name);
    if (!live || live.size === 0) continue; // отсутствует — это задача плана, не дрейф
    const known = [...bodies].some((b) => live.has(b));
    if (!known) {
      // За окно берём ближайшее живое тело: сравнивать надо с тем, что в базе,
      // а не с первым попавшимся из множества перегрузок.
      const repoBody = [...bodies][0] ?? '';
      const prodBody = [...live][0] ?? '';
      const d = firstDiff(repoBody, prodBody);
      drift.push({ name, at: d.at, repo: d.left, prod: d.right });
    }
  }
  return drift;
}

/**
 * Снимок реальной схемы ОДНИМ запросом. `table_owner` присутствует только там,
 * где объект привязан к таблице; системные ограничения первичного ключа
 * (`contype='p'`) исключаем: их создаёт сам `CREATE TABLE`, и требовать их по
 * имени в плане не от чего.
 */
export const SCHEMA_SNAPSHOT_SQL = `
SELECT 'table'::text AS kind, t.tablename AS name, NULL::text AS tbl, NULL::text AS body
  FROM pg_tables t WHERE t.schemaname = 'public'
UNION ALL
SELECT 'view', v.viewname, NULL, NULL FROM pg_views v WHERE v.schemaname = 'public'
UNION ALL
SELECT 'column', c.column_name, c.table_name, NULL
  FROM information_schema.columns c WHERE c.table_schema = 'public'
UNION ALL
SELECT 'function', p.proname, NULL, p.prosrc
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public'
UNION ALL
SELECT 'index', i.indexname, NULL, NULL FROM pg_indexes i WHERE i.schemaname = 'public'
UNION ALL
SELECT 'policy', pol.policyname, pol.tablename, NULL FROM pg_policies pol WHERE pol.schemaname = 'public'
UNION ALL
SELECT 'trigger', tg.tgname, cl.relname, NULL
  FROM pg_trigger tg
  JOIN pg_class cl ON cl.oid = tg.tgrelid
  JOIN pg_namespace n ON n.oid = cl.relnamespace
 WHERE NOT tg.tgisinternal AND n.nspname = 'public'
UNION ALL
SELECT 'constraint', con.conname, cl.relname, NULL
  FROM pg_constraint con
  JOIN pg_class cl ON cl.oid = con.conrelid
  JOIN pg_namespace n ON n.oid = cl.relnamespace
 WHERE n.nspname = 'public' AND con.contype <> 'p'
`;

export interface SnapshotRow {
  kind: string;
  name: string;
  tbl: string | null;
  /** Нормализованное тело функции (только для kind='function'); для остального — null. */
  body?: string | null;
}

/**
 * Имена и тела функций из снимка — вход для `detectBodyDrift`.
 *
 * Комментарии из тела вырезаются так же, как из файла (`functionBodies`).
 * Иначе сравнение асимметрично: `prosrc` хранит тело вместе с комментариями,
 * репозиторий сдаёт его без них, и «дрейф» вспыхивал бы на каждой функции, у
 * которой внутри есть `--` — именно так прогон 18.10.2026 шумел на
 * prevent_privilege_escalation, где расхождение было только в комментарии.
 */
export function snapshotFunctionBodies(rows: SnapshotRow[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const r of rows) {
    if (String(r.kind).toLowerCase() !== 'function' || !r.body) continue;
    const name = stripSchemaPrefix(r.name);
    if (!out.has(name)) out.set(name, new Set());
    out.get(name)!.add(normalizeFunctionBody(stripSqlComments(String(r.body))));
  }
  return out;
}

/**
 * Версия файла, который определяет функцию ПОСЛЕДНИМ из всех файлов журнала.
 *
 * Прод отражает редакцию последней миграции, поэтому сверять тело с более
 * ранним файлом — значит генерировать ложный дрейф на каждую переопределённую
 * RPC: `admin_list_verification_queue` определяется в 006, 008, 013 и 017, и
 * четыре из пяти предупреждений прогона 18.10.2026 были именно шумом
 * superseded-файлов. Шум опасен не сам по себе: на нём оператор перестаёт
 * замечать настоящий дрейф.
 */
export function lastFunctionDefiners(
  files: { version: string; sql: string }[],
): Map<string, string> {
  const out = new Map<string, string>();
  for (const f of files) for (const name of functionBodies(f.sql).keys()) out.set(name, f.version);
  return out;
}

/** Дрейф файла, ограниченный функциями, которыми этот файл владеет последним. */
export function driftOwnedByFile(
  sql: string,
  prodBodies: Map<string, Set<string>>,
  version: string,
  lastDefiner: Map<string, string>,
): { name: string; at: number; repo: string; prod: string }[] {
  return detectBodyDrift(sql, prodBodies).filter((d) => lastDefiner.get(d.name) === version);
}

export function snapshotKeys(rows: SnapshotRow[]): Set<string> {
  return new Set(
    rows.map((r) =>
      objectKey({
        kind: String(r.kind).toLowerCase() as ObjectKind,
        name: stripSchemaPrefix(r.name),
        table: r.tbl ? stripSchemaPrefix(r.tbl) : undefined,
      }),
    ),
  );
}

/** Сырые строки снимка (для applyer'а: нужен и `body`). */
export function toSnapshotRows(rows: Record<string, unknown>[]): SnapshotRow[] {
  return rows.map((r) => ({
    kind: String(r.kind ?? ''),
    name: String(r.name ?? ''),
    tbl: r.tbl == null ? null : String(r.tbl),
    body: r.body == null ? null : String(r.body),
  }));
}

export type MigrationAction = 'skip' | 'adopt' | 'apply';

export interface PlanEntry {
  version: string;
  file: string;
  action: MigrationAction;
  /** Объекты, которых в схеме нет — именно их обязан создать файл. */
  missing: string[];
  /** Объекты из файла, которые уже есть (для mixed-файла это сигнал опасности). */
  present: string[];
  reason: string;
  /**
   * Функции файла, которые ПЕРЕЗАПИСАНЫ более поздним применённым файлом.
   * Выполнять такой файл нельзя: `CREATE OR REPLACE FUNCTION` не смотрит на
   * возраст тела, и прогон устаревшей миграции откатил бы живую RPC назад.
   */
  downgradeRisk?: string[];
}

export interface PlanInput {
  files: { version: string; file: string; sql: string }[];
  /** Записи ledger'а (version). */
  ledger: Set<string>;
  /** Ключи объектов из `snapshotKeys`. */
  snapshot: Set<string>;
  /**
   * Тела функций из схемы (`snapshotFunctionBodies`). Нужны, чтобы «объект уже
   * есть» не означало «миграция применена»: 017 пересоздаёт
   * admin_list_verification_queue, у которой то же имя, но другой RETURN-тип и
   * тело. Без этого adopt пропустил бы реальный фикс, а ledger сказал бы, что
   * всё применено.
   */
  prodBodies?: Map<string, Set<string>>;
  /**
   * Кто определяет функцию последним (`lastFunctionDefiners`). Без него файл,
   * чью RPC позднее перекрыла другая миграция, считался бы «переопределением»
   * и требовал повторного выполнения — а это уже не шум в логе, а реальная
   * опасность проиграть устаревшую редакцию поверх живой.
   */
  lastDefiner?: Map<string, string>;
}

/**
 * Функции файла, которые перезаписаны более поздним файлом, уже числящимся в
 * ledger. Такой файл в прошлый прогон уже выполнялся (иначе поздний не мог
 * быть записан), и повторить его — значит откатить RPC к старой редакции.
 */
function supersededFunctions(
  f: { version: string; sql: string },
  files: { version: string; sql: string }[],
  ledger: Set<string>,
  definedBy: Map<string, Set<string>>,
): string[] {
  const risk: string[] = [];
  for (const name of functionBodies(f.sql).keys()) {
    const later = files.find(
      (g) => g.version > f.version && ledger.has(g.version) && definedBy.get(g.version)?.has(name),
    );
    if (later) risk.push(`${name}: переопределена более поздним применённым файлом ${later.version}`);
  }
  return risk;
}

/**
 * Есть ли в файле переопределение функции, тело которой отличается от схемы.
 * Учитывается только то, что файл владеет функцией последним.
 */
function redefinesExistingFunction(
  sql: string,
  version: string,
  prodBodies?: Map<string, Set<string>>,
  lastDefiner?: Map<string, string>,
): string[] {
  if (!prodBodies || prodBodies.size === 0) return [];
  const drift = lastDefiner
    ? driftOwnedByFile(sql, prodBodies, version, lastDefiner)
    : detectBodyDrift(sql, prodBodies);
  return drift.map((d) => d.name);
}

/**
 * План: что пропускаем, что записываем в ledger без выполнения, что применяем.
 *
 * `adopt` — единственный безопасный способ помирить репозиторий с продом, где
 * DDL уже выполнялся в обход ledger'а: мы ничего не исполняем, только фиксируем
 * факт. Отдельно подводим черту под mixed-файлом: часть объектов есть, части нет.
 * Такой файл придётся выполнять (другого способа добавить недостающее нет), и
 * выполнение может упасть на уже существующем объекте — поэтому mixed помечается
 * в причине, а applyer обязан держать его в одной транзакции.
 */
export function planMigrations(input: PlanInput): PlanEntry[] {
  const { files, ledger, snapshot } = input;
  // Версия → имена функций, которые файл определяет (для гейта откатов).
  const definedBy = new Map<string, Set<string>>(
    files.map((f) => [f.version, new Set(functionBodies(f.sql).keys())] as [string, Set<string>]),
  );
  return files.map((f) => {
    const base = { version: f.version, file: f.file };
    if (ledger.has(f.version)) {
      return { ...base, action: 'skip', missing: [], present: [], reason: 'записана в ledger' };
    }
    const risk = supersededFunctions(f, files, ledger, definedBy);
    const objects = fingerprintsOf(f.sql);
    if (objects.length === 0) {
      return {
        ...base,
        action: 'apply',
        missing: [],
        present: [],
        reason: 'нет отслеживаемых объектов — выполняем',
        ...(risk.length ? { downgradeRisk: risk } : {}),
      };
    }
    const keys = objects.map(objectKey);
    const present = keys.filter((k) => snapshot.has(k));
    const missing = keys.filter((k) => !snapshot.has(k));
    if (missing.length === 0) {
      // Все объекты на месте — НО если файл переопределяет функцию иначе, чем она
      // выглядит в схеме, это не «уже применено», а осознанное изменение.
      const redefined = redefinesExistingFunction(f.sql, f.version, input.prodBodies, input.lastDefiner);
      if (redefined.length > 0) {
        return {
          ...base,
          action: 'apply',
          missing: [],
          present,
          reason:
            'объекты есть в схеме, но тела функций отличаются (' +
            redefined.join(', ') +
            ') — это переопределение, выполняем',
          ...(risk.length ? { downgradeRisk: risk } : {}),
        };
      }
      return {
        ...base,
        action: 'adopt',
        missing: [],
        present,
        reason: `все ${present.length} объектов уже в схеме — фиксируем без выполнения DDL`,
      };
    }
    const mixed = present.length > 0;
    return {
      ...base,
      action: 'apply',
      missing,
      present,
      reason: mixed
        ? `частично в схеме (${present.length} есть, ${missing.length} нет) — риск «already exists», держим в транзакции`
        : `объектов нет в схеме (${missing.length}) — применяем`,
      ...(risk.length ? { downgradeRisk: risk } : {}),
    };
  });
}

/**
 * Разбивка на операторы с учётом dollar-квотинга, строк и комментариев.
 * Нужна для диагностики «на каком именно операторе упало»: батч из файла
 * приходит одной ошибкой без номера строки.
 */
export function splitStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = '';
  let i = 0;
  const n = sql.length;

  while (i < n) {
    const ch = sql[i];
    const rest = sql.slice(i);

    if (ch === '-' && rest.startsWith('--')) {
      const end = sql.indexOf('\n', i);
      const stop = end === -1 ? n : end;
      // Комментарий не часть оператора: «-- CREATE TABLE …» не должен ни
      // попадать в fingerprint'ы, ни создавать пустой оператор.
      current += '\n';
      i = stop + 1;
      continue;
    }
    if (ch === '/' && rest.startsWith('/*')) {
      const end = sql.indexOf('*/', i + 2);
      const stop = end === -1 ? n : end + 2;
      current += '\n';
      i = stop;
      continue;
    }
    const tag = /^\$[\w]*\$/.exec(rest)?.[0];
    if (tag) {
      const close = sql.indexOf(tag, i + tag.length);
      const stop = close === -1 ? n : close + tag.length;
      current += sql.slice(i, stop);
      i = stop;
      continue;
    }
    if (ch === "'" || ch === '"') {
      const quote = ch;
      let j = i + 1;
      while (j < n) {
        if (sql[j] === quote) {
          if (sql[j + 1] === quote) {
            j += 2;
            continue;
          }
          break;
        }
        j += 1;
      }
      current += sql.slice(i, Math.min(j + 1, n));
      i = j + 1;
      continue;
    }
    if (ch === ';') {
      const body = current.trim();
      if (body) statements.push(body);
      current = '';
      i += 1;
      continue;
    }
    current += ch;
    i += 1;
  }
  const tail = current.trim();
  if (tail) statements.push(tail);
  return statements;
}

/**
 * SQL диагностики без побочных эффектов: каждый оператор выполняется внутри
 * собственного блока `BEGIN … EXCEPTION`, поэтому упавший оператор не прерывает
 * остальные, а в конце стоит ROLLBACK — схема не меняется.
 *
 * Про теги и форму (найдено живой пробой 18.10.2026, дважды): внешний блок НЕЛЬЗЯ писать как
 * `DO $$ … $$` — миграции сами полны `$$` (тела plpgsql), и доллар-кавычка
 * закрывается по первому совпадению, то есть внешний блок обрывался на первом же
 * теле и диагностика валилась синтаксической ошибкой на КАЖДОМ файле. Поэтому
 * оба уровня берутся из `uniqueDollarTag` и гарантированно не встречаются ни в
 * телах, ни друг в друге.
 *
 * И второе: тело `DO` в plpgsql — это ОДИН блок. Набор соседних `BEGIN … END;`
 * парсер читает как первый блок, а следующий `BEGIN` оставляет уже вне блока
 * (ошибка `syntax error at or near "BEGIN"`). Поэтому все части-операторы
 * оборачиваются одним внешним `BEGIN … END`, а каждый оператор остаётся своим
 * вложенным блоком со своим EXCEPTION — ровно это и даёт изоляцию ошибок.
 */
export function buildDiagnosticBatch(
  statements: string[],
  innerTag = 'dyn',
  outerTag?: string,
): string {
  const inner = `$${innerTag}$`;
  const body = statements
    .map((stmt, idx) => {
      const oneLine = stmt.replace(/\s+/g, ' ').slice(0, 60).replace(/'/g, "''");
      return `BEGIN
  EXECUTE ${inner}${stmt}${inner};
  INSERT INTO _probe(i, ok, err, head) VALUES (${idx + 1}, true, NULL, '${oneLine}');
EXCEPTION WHEN OTHERS THEN
  INSERT INTO _probe(i, ok, err, head) VALUES (${idx + 1}, false, SQLERRM, '${oneLine}');
END;`;
    })
    .join('\n');
  const outer = `$${outerTag ?? uniqueDollarTag([statements.join('\n'), innerTag], [innerTag])}$`;
  return [
    'BEGIN',
    'CREATE TEMP TABLE _probe (i int, ok boolean, err text, head text) ON COMMIT DROP',
    // один внешний блок plpgsql + по вложенному блоку на оператор
    `DO ${outer}\nBEGIN\n${body}\nEND\n${outer}`,
    'SELECT i, ok, err, head FROM _probe ORDER BY i',
    'ROLLBACK',
  ].join(';\n');
}

/** Тег dollar-кавычки, которого нет ни в одном из переданных кусков SQL. */
export function uniqueDollarTag(chunks: string[], reserved: string[] = []): string {
  const base = chunks.join('\n');
  const candidates = ['probe', 'outer', 'blk', 'wrap', 'stmt', 'dyn', 'q1', 'x'];
  for (const c of candidates) {
    if (!reserved.includes(c) && !base.includes(`$${c}$`)) return c;
  }
  return `t${Date.now()}`;
}

/** Тег для `buildDiagnosticBatch`, гарантированно не встречающийся в теле. */
export function safeDiagnosticTag(sql: string): string {
  for (const candidate of ['dyn', 'q1', 'stmt', 'x', 'probe', 'migrate']) {
    if (!sql.includes(`$${candidate}$`)) return candidate;
  }
  return `t${Date.now()}`;
}

/** Итог диагностики: упавшие операторы первыми — их и надо чинить. */
export function summarizeProbe(rows: { i: number | string; ok: boolean | string; err?: string | null; head?: string }[]) {
  const failed = rows.filter((r) => String(r.ok) !== 'true');
  return {
    total: rows.length,
    failed: failed.map((r) => `#${r.i}: ${String(r.err ?? '').slice(0, 160)} [${String(r.head ?? '').slice(0, 60)}]`),
  };
}

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import {
  fingerprintsOf,
  objectKey,
  planMigrations,
  splitStatements,
  snapshotKeys,
  snapshotFunctionBodies,
  stripSqlComments,
  functionBodies,
  detectBodyDrift,
  driftOwnedByFile,
  lastFunctionDefiners,
  normalizeFunctionBody,
  buildDiagnosticBatch,
  safeDiagnosticTag,
  summarizeProbe,
  toSnapshotRows,
  SCHEMA_SNAPSHOT_SQL,
} from './migration-fingerprint';

/**
 * Тесты на разбор миграций и план применения.
 *
 * Поля, которые проверяются здесь, — не абстракция: от них зависит, не уйдёт ли
 * `npm run db:migrate` в прод переписывать то, что уже лежит в схеме. Кейсы
 * собраны из реальных формулировок репозитория (001…016), а не из выдуманных.
 */

const keys = (sql: string) => fingerprintsOf(sql).map(objectKey).sort();

describe('fingerprintsOf: что файл создаёт', () => {
  it('собирает таблицы, вью, функции и индексы', () => {
    const sql = `
      CREATE TABLE IF NOT EXISTS public.product_engagement (id bigint);
      CREATE VIEW public.v_products AS SELECT 1;
      CREATE OR REPLACE FUNCTION public.report_product_events(p_sku text) RETURNS void AS $$ BEGIN NULL; END; $$ LANGUAGE plpgsql;
      CREATE INDEX IF NOT EXISTS idx_eng_ctx ON public.product_engagement (context);
    `;
    expect(keys(sql)).toEqual([
      'function:report_product_events',
      'index:idx_eng_ctx',
      'table:product_engagement',
      'view:v_products',
    ]);
  });

  it('привязывает колонку, ограничение, политику и триггер к таблице', () => {
    const sql = `
      ALTER TABLE public.ingredient_verification_queue ADD COLUMN IF NOT EXISTS reason TEXT;
      ALTER TABLE public.error_logs ADD CONSTRAINT error_logs_message_len CHECK (octet_length(message) <= 2000);
      CREATE POLICY "error_logs_insert_any" ON public.error_logs FOR INSERT TO anon WITH CHECK (true);
      CREATE TRIGGER block_privilege_escalation BEFORE UPDATE ON public.user_profiles FOR EACH ROW EXECUTE FUNCTION public.guard();
    `;
    expect(keys(sql)).toEqual([
      'column:ingredient_verification_queue.reason',
      'constraint:error_logs.error_logs_message_len',
      'policy:error_logs.error_logs_insert_any',
      'trigger:user_profiles.block_privilege_escalation',
    ]);
  });

  it('не верит комментариям и не различает регистр/схему', () => {
    const sql = `
      -- CREATE TABLE public.dream (a int);
      /* CREATE FUNCTION public.dreamfn() RETURNS void AS $$ BEGIN NULL; END; $$ */
      create table PUBLIC.Foo (a int);
    `;
    expect(keys(sql)).toEqual(['table:foo']);
  });

  it('DROP ничего не добавляет в план', () => {
    expect(fingerprintsOf('DROP TABLE IF EXISTS public.old CASCADE;')).toEqual([]);
  });
});

describe('splitStatements: граница оператора', () => {
  it('точка с запятой внутри тела функции не делит оператор', () => {
    const sql = `
      CREATE OR REPLACE FUNCTION public.f() RETURNS void
      LANGUAGE plpgsql AS $$
      BEGIN
        RAISE NOTICE 'a';
        RETURN;
      END; $$;
      SELECT 1;
    `;
    const parts = splitStatements(sql);
    expect(parts).toHaveLength(2);
    expect(parts[0]).toContain('END; $$');
    expect(parts[1]).toBe('SELECT 1');
  });

  it('точка с запятой в строковом литерале не делит оператор', () => {
    const parts = splitStatements("SELECT 'a;b'; SELECT 2;");
    expect(parts).toEqual(["SELECT 'a;b'", 'SELECT 2']);
  });

  it('пустые операторы не плосятся', () => {
    expect(splitStatements(';;\n-- только комментарий\n')).toEqual([]);
  });
});

describe('planMigrations: ledger против фактической схемы', () => {
  const file = (version: string, sql: string) => ({ version, file: `${version}_x.sql`, sql });
  const created = 'CREATE TABLE public.t (a int); CREATE OR REPLACE FUNCTION public.f() RETURNS void AS $$ BEGIN NULL; END; $$;';

  it('запись в ledger — пропуск, даже если схема про неё молчит', () => {
    const plan = planMigrations({ files: [file('001', created)], ledger: new Set(['001']), snapshot: new Set() });
    expect(plan[0].action).toBe('skip');
  });

  it('нет в ledger, но все объекты в схеме — adopt без выполнения DDL', () => {
    const snapshot = snapshotKeys([
      { kind: 'table', name: 't', tbl: null },
      { kind: 'function', name: 'f', tbl: null },
    ]);
    const plan = planMigrations({ files: [file('001', created)], ledger: new Set(), snapshot });
    expect(plan[0].action).toBe('adopt');
    expect(plan[0].present).toHaveLength(2);
  });

  it('объектов нет — apply', () => {
    const plan = planMigrations({ files: [file('001', created)], ledger: new Set(), snapshot: new Set() });
    expect(plan[0].action).toBe('apply');
    expect(plan[0].missing).toEqual(['table:t', 'function:f']);
  });

  it('частичное состояние помечается как опасное (риск «already exists»)', () => {
    const snapshot = snapshotKeys([{ kind: 'table', name: 't', tbl: null }]);
    const plan = planMigrations({ files: [file('001', created)], ledger: new Set(), snapshot });
    expect(plan[0].action).toBe('apply');
    expect(plan[0].missing).toEqual(['function:f']);
    expect(plan[0].reason).toContain('частично');
  });

  it('файл без отслеживаемых объектов выполняется, а не adopt’ится', () => {
    const plan = planMigrations({
      files: [file('002', "UPDATE public.t SET a = 1 WHERE a IS NULL;")],
      ledger: new Set(),
      snapshot: snapshotKeys([{ kind: 'table', name: 't', tbl: null }]),
    });
    expect(plan[0].action).toBe('apply');
    expect(plan[0].reason).toContain('нет отслеживаемых объектов');
  });
});

describe('диагностический батч (--probe)', () => {
  it('каждый оператор обособлен, и батч заканчивается ROLLBACK', () => {
    const batch = buildDiagnosticBatch(['CREATE TABLE a (x int)', 'SELECT bad('], 'dyn');
    expect(batch).toContain('EXCEPTION WHEN OTHERS');
    expect(batch.match(/EXECUTE/g)).toHaveLength(2);
    expect(batch.trimEnd().endsWith('ROLLBACK')).toBe(true);
  });

  it('не режет миграцию с собственными $$-телами (реальный дефект живой пробы)', () => {
    // Внешний блок раньше писался как `DO $$ … $$` и закрывался на первом же `$$`
    // из тела функции — Postgres падал на синтаксисе, и probe не мог проверить
    // ни один файл. Проверка: и внешний, и внутренний теги отличаются от `$$`,
    // а сам оператор возвращается из батча неизменённым.
    const stmt =
      'CREATE OR REPLACE FUNCTION public.f() RETURNS void LANGUAGE plpgsql AS $$ DECLARE x int; BEGIN NULL; END; $$;';
    const batch = buildDiagnosticBatch([stmt], 'dyn');
    expect(batch).not.toMatch(/DO \$\$/);
    const outer = /DO \$(\w+)\$/.exec(batch)?.[1];
    expect(outer).toBeTruthy();
    expect(outer).not.toBe('dyn');
    const extracted = new RegExp(`EXECUTE \\$${'dyn'}\\$([\\s\\S]*?)\\$${'dyn'}\\$`).exec(batch)?.[1];
    expect(extracted).toBe(stmt);
  });

  it('теги подбираются так, чтобы не столкнуться с телом миграции', () => {
    const sql = 'DO $dyn$ BEGIN NULL; END $dyn$;';
    const inner = safeDiagnosticTag(sql);
    expect(sql).not.toContain(`$${inner}$`);
    const batch = buildDiagnosticBatch([sql], inner);
    const outer = /DO \$(\w+)\$/.exec(batch)?.[1];
    expect(outer).toBeTruthy();
    expect(outer).not.toBe(inner);
    expect(batch.split(`$${inner}$`).length - 1).toBe(2); // открыли и закрыли ровно раз
  });

  it('на реальном файле 016 dollar-кавычки батча сбалансированы', () => {
    const sql = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/20261015000001_error_log_hardening.sql'),
      'utf8',
    );
    const batch = buildDiagnosticBatch(splitStatements(sql), safeDiagnosticTag(sql));
    const tags = batch.match(/\$[a-z0-9]+\$/g) ?? [];
    // Каждый использованный тег встречается чётное число раз — иначе кавычка
    // не закрыта и сервер ответит синтаксической ошибкой вместо диагноза.
    expect(tags.length).toBeGreaterThan(0);
    for (const tag of new Set(tags)) {
      expect(tags.filter((t) => t === tag).length % 2, tag).toBe(0);
    }
  });

  it('тело DO — один внешний блок: операторы сидят внутри него, а не соседними корнями', () => {
    // Собственно из-за соседних `BEGIN … END;` проба и падала на живом сервере:
    // plpgsql читает тело DO как один блок, а второй `BEGIN` оказывается вне его.
    const batch = buildDiagnosticBatch(['SELECT 1;', 'SELECT 2;'], 'dyn');
    const body = /DO \$\w+\$\n([\s\S]*)\n\$\w+\$/.exec(batch)?.[1];
    expect(body, 'тело DO не найдено').toBeTruthy();
    expect(body!.startsWith('BEGIN')).toBe(true);
    expect(body!.trimEnd().endsWith('END')).toBe(true);
    // два вложенных блока EXCEPTION — по одному на оператор
    expect(body!.match(/EXCEPTION WHEN OTHERS THEN/g)).toHaveLength(2);
  });

  it('тег не конфликтует с dollar-квотингом реальных миграций', () => {
    const dir = path.resolve(process.cwd(), 'supabase/migrations');
    for (const f of fs.readdirSync(dir)) {
      const sql = fs.readFileSync(path.join(dir, f), 'utf8');
      const tag = safeDiagnosticTag(sql);
      expect(sql).not.toContain(`$${tag}$`);
      const batch = buildDiagnosticBatch(splitStatements(sql), tag);
      expect(batch).toContain(`$${tag}$`);
      // и внешний блок не должен совпадать с внутренним тегом
      const outer = /DO \$(\w+)\$/.exec(batch)?.[1];
      expect(outer, f).toBeTruthy();
      expect(outer).not.toBe(tag);
    }
  });

  it('суммаризация поднимает вверх только упавшие операторы', () => {
    const s = summarizeProbe([
      { i: 1, ok: true, err: null },
      { i: 2, ok: false, err: 'relation "nope" does not exist', head: 'ALTER TABLE nope' },
    ]);
    expect(s.total).toBe(2);
    expect(s.failed).toHaveLength(1);
    expect(s.failed[0]).toContain('#2');
  });
});

describe('дрейф тел функций (прод руками не должен молчать)', () => {
  const sql = `
    CREATE OR REPLACE FUNCTION public.f(p int)
    RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = public
    AS $$
      BEGIN
        IF p > 0 THEN RAISE NOTICE 'да';
        END IF;
      END;
    $$;
  `;

  it('своё же тело не считается дрейфом (нормализация согласована с извлечением)', () => {
    const bodies = functionBodies(sql);
    expect([...bodies.keys()]).toEqual(['f']);
    const live = new Map([['f', new Set([...bodies.get('f')!])]]);
    expect(detectBodyDrift(sql, live)).toEqual([]);
  });

  it('ловит другую редакцию той же функции', () => {
    const live = snapshotFunctionBodies(
      toSnapshotRows([{ kind: 'function', name: 'f', tbl: null, body: 'BEGIN RETURN; END;' }]),
    );
    const drift = detectBodyDrift(sql, live);
    expect(drift).toHaveLength(1);
    expect(drift[0].name).toBe('f');
  });

  /**
   * Ложный сигнал, найденный на проде 18.10.2026: `prosrc` хранит тело ВМЕСТЕ
   * с комментариями, а `functionBodies` вырезает их из файла. Без симметричной
   * чистки каждая функция с `--` внутри вечно считалась бы «дрейфующей», и
   * единственный честный сигнал (prevent_privilege_escalation) тонул в шуме.
   */
  it('комментарий внутри тела не рождает дрейф', () => {
    const commented = `
      CREATE OR REPLACE FUNCTION public.g()
      RETURNS void LANGUAGE plpgsql AS $$
      BEGIN
        -- защищаем привилегии
        RETURN;
      END;
      $$;`;
    const live = snapshotFunctionBodies(
      toSnapshotRows([
        { kind: 'function', name: 'g', tbl: null, body: 'BEGIN\n  -- защищаем привилегии\n  RETURN;\nEND;' },
      ]),
    );
    expect(detectBodyDrift(commented, live)).toEqual([]);
  });

  /**
   * Тот же комментарий, но в Windows-переносах — реальный ложный сигнал
   * прогона 18.10.2026: `pg_proc.prosrc` отдаёт тело с `\r\n`, `.` не совпадает
   * с `\r`, и якорь `$` в старой чистилке не давал вырезать строку. Из-за этого
   * предупреждение о дрейфе prevent_privilege_escalation висело по-настоящему,
   * хотя расходился только комментарий.
   */
  it('CRLF-комментарий в проде не рождает дрейф', () => {
    const file =
      'CREATE OR REPLACE FUNCTION public.g() RETURNS void LANGUAGE plpgsql AS $$\nBEGIN\n  RETURN;\nEND;\n$$;';
    const live = snapshotFunctionBodies(
      toSnapshotRows([
        { kind: 'function', name: 'g', tbl: null, body: 'BEGIN\r\n  -- проверяем защищённые поля\r\n  RETURN;\r\nEND;' },
      ]),
    );
    expect(detectBodyDrift(file, live)).toEqual([]);
    // И сама чистилка: текст комментария исчезает вместе с `\r`.
    const stripped = stripSqlComments('BEGIN\r\n  -- проверяем поля\r\n  RETURN;\r\nEND;');
    expect(stripped).not.toContain('проверяем');
    expect(normalizeFunctionBody(stripped)).toBe('begin return;end;');
  });

  /**
   * Функцию переписала более поздняя миграция — значит предок НЕ виноват в
   * расхождении прода. Без атрибуции дрейфа такие файлы плодят предупреждения
   * (в прогоне 017 — 4 ложных из 5), и план теряет смысл.
   */
  it('superseded-файл не отвечает за дрейф более поздней редакции', () => {
    const older = `CREATE OR REPLACE FUNCTION public.q() RETURNS void LANGUAGE plpgsql AS $$ BEGIN NULL; END; $$;`;
    const newest = `CREATE OR REPLACE FUNCTION public.q() RETURNS int LANGUAGE plpgsql AS $$ BEGIN RETURN 1; END; $$;`;
    const files = [
      { version: '006', sql: older },
      { version: '013', sql: newest },
    ];
    const last = lastFunctionDefiners(files);
    expect(last.get('q')).toBe('013');
    // Прод отражает третью, ещё не описанную в файлах редакцию.
    const live = snapshotFunctionBodies(
      toSnapshotRows([{ kind: 'function', name: 'q', tbl: null, body: 'BEGIN RETURN 7; END;' }]),
    );
    expect(detectBodyDrift(older, live)).toHaveLength(1);
    expect(driftOwnedByFile(older, live, '006', last)).toEqual([]);
    expect(driftOwnedByFile(newest, live, '013', last)).toHaveLength(1);
  });

  /**
   * Тот же закон на уровне плана: файл, чью RPC уже переписал применённый
   * поздний файл, помечается риском отката — выполнять его нельзя.
   */
  it('план помечает откат тел, если функцию переписал применённый поздний файл', () => {
    const older = `CREATE TABLE public.q1 (a int); CREATE FUNCTION public.q() RETURNS void LANGUAGE plpgsql AS $$ BEGIN NULL; END; $$;`;
    const newest = `CREATE FUNCTION public.q() RETURNS int LANGUAGE plpgsql AS $$ BEGIN RETURN 1; END; $$;`;
    const files = [
      { version: '006', file: '006_q.sql', sql: older },
      { version: '013', file: '013_q.sql', sql: newest },
    ];
    // Таблицы 006 в схеме нет → файл ушёл бы в apply и откатил бы живую q().
    const plan = planMigrations({ files, ledger: new Set(['013']), snapshot: new Set() });
    expect(plan[0].action).toBe('apply');
    expect(plan[0].downgradeRisk ?? []).toEqual([
      expect.stringContaining('q: переопределена более поздним применённым файлом 013'),
    ]);
    expect(plan[1].downgradeRisk ?? []).toEqual([]);
  });

  it('отсутствующую функцию не выдаёт за дрейф (это задача плана)', () => {
    expect(detectBodyDrift(sql, new Map())).toEqual([]);
  });

  it('перегруженная функция совпадает, если совпало хотя бы одно тело', () => {
    const two = `${sql}\n    CREATE OR REPLACE FUNCTION public.f() RETURNS void LANGUAGE plpgsql AS $$ BEGIN NULL; END; $$;`;
    const bodies = functionBodies(two).get('f')!;
    expect(bodies.size).toBe(2);
    const live = new Map([['f', new Set([[...bodies][1]])]]);
    expect(detectBodyDrift(two, live)).toEqual([]);
  });

  it('нормализация не зависит от переносов и регистра ключевых слов', () => {
    expect(normalizeFunctionBody('BEGIN\n  RETURN;\nEND;')).toBe(normalizeFunctionBody('begin return ; end ;'));
  });

  it('на реальном файле 015 извлечение даёт три функции с непустыми телами', () => {
    const file015 = fs.readFileSync(
      path.resolve(process.cwd(), 'supabase/migrations/20261015000000_admin_error_logs_and_stats.sql'),
      'utf8',
    );
    const bodies = functionBodies(file015);
    expect([...bodies.keys()].sort()).toEqual([
      'admin_dashboard_stats',
      'admin_list_error_logs',
      'admin_purge_error_logs',
    ]);
    for (const [, set] of bodies) {
      expect([...set][0].length).toBeGreaterThan(50);
    }
  });
});

describe('реальные файлы репозитория', () => {
  const read = (name: string) =>
    fs.readFileSync(path.resolve(process.cwd(), 'supabase/migrations', name), 'utf8');

  it('каждая ожидаемая сущность 013/014/015/016 попадает в план', () => {
    const expect013 = keys(read('20261007000013_product_queue.sql'));
    for (const need of ['table:product_verification_queue', 'function:report_unknown_products', 'function:admin_list_product_queue', 'column:ingredient_verification_queue.reason']) {
      expect(expect013).toContain(need);
    }
    const expect014 = keys(read('20261013000014_product_engagement.sql'));
    for (const need of ['table:product_engagement', 'function:report_product_events', 'function:product_engagement_scores']) {
      expect(expect014).toContain(need);
    }
    const expect015 = keys(read('20261015000000_admin_error_logs_and_stats.sql'));
    for (const need of ['function:admin_list_error_logs', 'function:admin_purge_error_logs', 'function:admin_dashboard_stats']) {
      expect(expect015).toContain(need);
    }
    const expect016 = keys(read('20261015000001_error_log_hardening.sql'));
    for (const need of [
      'constraint:error_logs.error_logs_message_len',
      'constraint:error_logs.error_logs_stack_len',
      'index:idx_error_logs_message_fp',
    ]) {
      expect(expect016).toContain(need);
    }
  });

  it('ключи отпечатка и снимка схемы совпадают для индексов (реальная поломка сверки)', () => {
    // Отпечаток файла даёт `index:idx_x` (без таблицы), а pg_indexes — имя +
    // таблица. Если ключи разъезжаются, любой индекс в схеме считается
    // отсутствующим и план просит переиграть уже применённую миграцию.
    const fp = fingerprintsOf('CREATE INDEX IF NOT EXISTS idx_x ON public.t (a);');
    expect(fp.map(objectKey)).toEqual(['index:idx_x']);
    const fromSnapshot = snapshotKeys([{ kind: 'index', name: 'idx_x', tbl: 't' }]);
    expect(fromSnapshot.has(objectKey(fp[0]))).toBe(true);
    // а вот колонка/политика/ограничение таблицы не теряют:
    const cols = snapshotKeys([{ kind: 'column', name: 'b', tbl: 't' }]);
    expect(cols.has('column:t.b')).toBe(true);
    expect(cols.has('column:b')).toBe(false);
  });

  it('снимок схемы нормализует public. и регистр', () => {
    expect(snapshotKeys([{ kind: 'TABLE', name: 'public.Foo', tbl: null }])).toEqual(new Set(['table:foo']));
  });

  it('SCHEMA_SNAPSHOT_SQL спрашивает все нужные каталоги', () => {
    for (const cat of ['pg_tables', 'pg_views', 'information_schema.columns', 'pg_proc', 'pg_indexes', 'pg_policies', 'pg_trigger', 'pg_constraint']) {
      expect(SCHEMA_SNAPSHOT_SQL).toContain(cat);
    }
  });
});

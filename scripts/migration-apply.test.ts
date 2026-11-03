import { describe, it, expect } from 'vitest';
import { SCHEMA_SNAPSHOT_SQL } from './migration-fingerprint';
import { MigrateError, runMigrations, type RunResult, type Transport } from './migration-apply';

/**
 * Прогон всей оркестровки применения миграций на ФЕЙКОВОМ сервере.
 *
 * Причина: `ci-apply-migrations.ts` можно выполнить против настоящего проекта
 * только имея валидный токен, а токена нет. Значит ветки «план → adopt → apply →
 * проверка → ledger», «упавшая транзакция», «миграция отработала, но объектов в
 * схеме нет», «--probe», «--seed», «пустой ledger» надо перебирать здесь. Иначе
 * первый раз они исполнятся на проде — ровно то, из-за чего репозиторий и живая
 * схема разошлись.
 */

interface Spec {
  /** Ключи объектов в схеме: 'table:foo', 'column:foo:id', 'function:f'. */
  objects?: string[];
  /** Тела функций, как их вернёт pg_proc.prosrc. */
  bodies?: Record<string, string>;
  ledger?: string[];
  ledgerTable?: boolean;
  /** Колока `statements` в ledger'е живого проекта есть и она NOT NULL. */
  ledgerNeedsStatements?: boolean;
  /** Что делает DDL-файл: создаёт объекты либо падает. */
  apply?: (sql: string) => { error?: string; creates?: string[] };
  /** false — «DDL отработал, а тело функции в схеме осталось чужим». */
  applyUpdatesBodies?: boolean;
  /** Какая операция внутри пробы должна сообщить ошибку. */
  probeFail?: (stmt: string) => string | undefined;
  snapshotFails?: boolean;
  ledgerReadError?: string;
}

class FakeServer implements Transport {
  readonly label = 'fake';
  readonly sql: string[] = [];
  objects: Set<string>;
  bodies: Map<string, string>;
  ledger: Set<string>;
  ledgerTable: boolean;
  ddlRuns = 0;
  constructor(private spec: Spec = {}) {
    this.objects = new Set(spec.objects ?? []);
    this.bodies = new Map(Object.entries(spec.bodies ?? {}));
    this.ledger = new Set(spec.ledger ?? []);
    this.ledgerTable = spec.ledgerTable !== false;
  }

  async close() {}

  async run(query: string): Promise<RunResult> {
    this.sql.push(query);
    const q = query.trim();

    if (q.startsWith('SELECT version FROM supabase_migrations')) {
      if (this.spec.ledgerReadError) return { rows: [], error: this.spec.ledgerReadError };
      if (!this.ledgerTable) {
        return {
          rows: [],
          error:
            'HTTP 400: {"message":"relation \\"supabase_migrations.schema_migrations\\" does not exist"}',
        };
      }
      return { rows: [...this.ledger].map((version) => ({ version })) };
    }

    if (q === SCHEMA_SNAPSHOT_SQL.trim()) {
      if (this.spec.snapshotFails) return { rows: [], error: 'HTTP 500: connection terminated' };
      return {
        rows: [...this.objects].map((key) => {
          const [kind, rest] = key.split(':');
          const tablePart = kind === 'column' || kind === 'constraint' || kind === 'policy' || kind === 'trigger';
          const [tbl, name] = tablePart ? [rest.split('.')[0], rest.split('.').slice(1).join('.')] : [null, rest];
          return { kind, name, tbl, body: kind === 'function' ? (this.bodies.get(name) ?? null) : null };
        }),
      };
    }

    if (q.startsWith('CREATE SCHEMA IF NOT EXISTS supabase_migrations')) {
      this.ledgerTable = true;
      return { rows: [] };
    }

    if (q.includes('INSERT INTO supabase_migrations.schema_migrations')) {
      const version = /VALUES \('(\d{14})'/.exec(q)?.[1] ?? '';
      if (q.includes('statements') || !this.spec.ledgerNeedsStatements) {
        this.ledger.add(version);
        return { rows: [] };
      }
      return {
        rows: [],
        error: 'HTTP 400: null value in column "statements" of relation "schema_migrations" violates not-null constraint',
      };
    }

    // Диагностика тоже начинается с BEGIN — проверять её надо ПЕРВОЙ, иначе
    // под «выполнением файла» скрывается проба, и тест молча теряет смысл.
    if (q.includes('CREATE TEMP TABLE _probe')) {
      const stmts = [...query.matchAll(/EXECUTE\s+\$([\w]*)\$([\s\S]*?)\$\1\$/g)].map((m) => m[2]);
      return {
        rows: stmts.map((stmt, i) => {
          const err = this.spec.probeFail?.(stmt);
          return { i: i + 1, ok: !err, err: err ?? null, head: stmt.slice(0, 40) };
        }),
      };
    }

    if (query.startsWith('BEGIN;\n')) {
      this.ddlRuns += 1;
      const res = this.spec.apply?.(query) ?? {};
      if (res.error) return { rows: [], error: res.error };
      for (const key of res.creates ?? []) this.objects.add(key);
      // Честная имитация: успешно выполненный CREATE FUNCTION делает тело в схеме
      // таким, каким его задал файл — иначе пост-проверка переопределения никогда
      // не смогла бы «пройти». Отключается на один тест: случай «DDL отработал, а
      // в схеме осталась чужая редакция» тоже реален и обязан проваливать проверку.
      if (this.spec.applyUpdatesBodies !== false) {
        for (const m of query.matchAll(
          /CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?(\w+)\s*\([\s\S]*?AS\s*\$\$([\s\S]*?)\$\$/gi,
        )) {
          this.bodies.set(m[1].toLowerCase(), m[2]);
        }
      }
      return { rows: [] };
    }

    return { rows: [] };
  }
}

const silent = () => {};

const TABLE_FILE = {
  version: '20261001000001',
  file: '20261001000001_add_table.sql',
  sql: 'CREATE TABLE IF NOT EXISTS public.foo (id bigint);\n',
};

const FN_SQL = `CREATE OR REPLACE FUNCTION public.admin_do(p_limit int)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_limit > 0 THEN RETURN; END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_do(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_do(int) TO authenticated;
`;

const FN_FILE = { version: '20261001000002', file: '20261001000002_admin_fn.sql', sql: FN_SQL };

/** Файл СТАРШЕ FN_FILE и определяет ту же `admin_do` другой редакцией. */
const OLD_SQL = `
CREATE TABLE public.old_t (a int);
CREATE OR REPLACE FUNCTION public.admin_do(p_limit int)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  RETURN;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_do(int) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_do(int) TO authenticated;
`;

const OLD_FILE = { version: '20261001000001', file: '20261001000001_old.sql', sql: OLD_SQL };

const BROKEN_FILE = {
  version: '20261001000003',
  file: '20261001000003_broken_index.sql',
  // Ровный дефект ревью 16.10.2026: выражение в индексе в одинарных скобках.
  sql: 'CREATE INDEX IF NOT EXISTS idx_broken ON public.error_logs (LEFT(message, 200), created_at DESC);\n',
};

describe('гейт «статика» перед доступом к базе', () => {
  it('битый SQL не уходит на сервер вообще', async () => {
    const server = new FakeServer();
    const out = await runMigrations([BROKEN_FILE], server, { log: silent });
    expect(out.code).toBe(1);
    expect(server.sql).toEqual([]);
    expect(out.lines.join('\n')).toContain('двойных скобках');
  });
});

describe('план по фактической схеме', () => {
  it('пустой ledger + все объекты в схеме = записать, не выполняя DDL', async () => {
    const server = new FakeServer({ objects: ['table:foo'] });
    const out = await runMigrations([TABLE_FILE], server, { log: silent });
    expect(out.code).toBe(0);
    expect(server.ddlRuns, 'ни одного DDL-вызова').toBe(0);
    expect(out.adopted).toEqual([TABLE_FILE.file]);
    expect(server.ledger.has(TABLE_FILE.version)).toBe(true);
  });

  it('объектов нет в схеме = применить, проверить и только потом записать в ledger', async () => {
    const server = new FakeServer({
      apply: (sql) => (sql.includes('public.foo') ? { creates: ['table:foo'] } : {}),
    });
    const out = await runMigrations([TABLE_FILE], server, { log: silent });
    expect(out.code).toBe(0);
    expect(out.applied).toEqual([TABLE_FILE.file]);
    expect(server.ledger.has(TABLE_FILE.version)).toBe(true);
    expect(server.ddlRuns).toBe(1);
    // вызов обязан быть одной транзакцией
    expect(server.sql.find((q) => q.startsWith('BEGIN;'))).toContain('COMMIT;');
  });

  it('запись уже в ledger не трогает ничего лишнего', async () => {
    const server = new FakeServer({ ledger: [TABLE_FILE.version], objects: ['table:foo'] });
    const out = await runMigrations([TABLE_FILE], server, { log: silent });
    expect(out.code).toBe(0);
    expect(server.ddlRuns).toBe(0);
    expect(out.plan[0].action).toBe('skip');
    expect(out.lines.join('\n')).toContain('Новых миграций нет');
  });

  it('--dry-run ничего не пишет: ни DDL, ни ledger', async () => {
    const server = new FakeServer();
    const out = await runMigrations([TABLE_FILE], server, { dryRun: true, log: silent });
    expect(out.code).toBe(0);
    expect(server.ddlRuns).toBe(0);
    expect(server.ledger.size).toBe(0);
    expect(out.lines.join('\n')).toContain('dry-run');
  });
});

describe('отказ применения', () => {
  it('упавшая миграция: код 3, ledger не тронут, схема не изменена, виновник назван', async () => {
    const server = new FakeServer({
      apply: () => ({ error: 'HTTP 400: syntax error at or near "CONSTRAINT"' }),
    });
    const out = await runMigrations([TABLE_FILE], server, { log: silent });
    expect(out.code).toBe(3);
    expect(server.ledger.size).toBe(0);
    expect(out.applied).toEqual([]);
    const text = out.lines.join('\n');
    expect(text).toContain('упала');
    expect(text).toContain('Схема не изменилась');
    // после отказа обязана запуститься диагностика по операторам
    expect(server.sql.some((q) => q.includes('CREATE TEMP TABLE _probe'))).toBe(true);
  });

  it('миграция «успешна», но объектов в схеме нет → ledger НЕ помечается (код 4)', async () => {
    const server = new FakeServer({ apply: () => ({ creates: [] }) });
    const out = await runMigrations([TABLE_FILE], server, { log: silent });
    expect(out.code).toBe(4);
    expect(server.ledger.size).toBe(0);
    expect(out.lines.join('\n')).toContain('в схеме нет');
  });

  it('тело функции в проде не совпало с файлом → это тоже проваленная проверка', async () => {
    const server = new FakeServer({
      bodies: { admin_do: 'BEGIN RETURN 1; END;' },
      // «DDL отработал, а в схеме осталась чужая редакция» — единственный случай,
      // когда пост-проверка по телу реально есть что ловить.
      applyUpdatesBodies: false,
      apply: () => ({ creates: ['function:admin_do'] }),
    });
    const out = await runMigrations([FN_FILE], server, { log: silent });
    expect(out.code).toBe(4);
    expect(server.ledger.size).toBe(0);
    expect(out.lines.join('\n')).toContain('тело в проде не совпало');
  });

  it('дрейф в УЖЕ ЗАПИСАННОЙ в ledger миграции показывается вслух, но деплой не валит', async () => {
    // Этот случай отличает «в проде поправили руками» от «файл надо применять»:
    // миграция уже в ledger, переигрывать её нельзя — только сигнал.
    const server = new FakeServer({
      ledger: [FN_FILE.version],
      objects: ['function:admin_do'],
      bodies: { admin_do: 'BEGIN RETURN 1; END;' },
    });
    const out = await runMigrations([FN_FILE], server, { log: silent });
    expect(out.code).toBe(0);
    expect(out.plan[0].action).toBe('skip');
    expect(out.lines.join('\n')).toContain('отличаются от репозитория');
  });

  it('переопределение функции (объект есть, тело другое) НЕ считается «уже применённым»', async () => {
    // Смысл 017: она пересоздаёт admin_list_verification_queue с новым RETURN-
    // типом. Если план ведётся по одному имени объекта, такой файл попал бы в
    // adopt, фикс не применился бы, а ledger заявил бы «всё применено».
    const server = new FakeServer({
      objects: ['function:admin_do'],
      bodies: { admin_do: 'BEGIN RETURN 1; END;' },
      apply: () => ({ creates: ['function:admin_do'] }),
    });
    const out = await runMigrations([FN_FILE], server, { log: silent });
    expect(out.plan[0].action).toBe('apply');
    expect(out.plan[0].reason).toContain('тела функций отличаются');
    expect(server.ddlRuns, 'переопределение обязано реально выполниться').toBe(1);
    // после применения тело в схеме = телу файла → проверка проходит, ledger пишется
    expect(out.code).toBe(0);
    expect(out.applied).toEqual([FN_FILE.file]);
  });

  /**
   * Тот же класс опасности, что и с индексами (18.10.2026), но для функций:
   * ledger потерял запись раннего файла, а его RPC уже переписана поздним
   * применённым файлом. «Apply» такого файла — не повтор миграции, а откат
   * живой функции к устаревшему телу.
   */
  it('устаревший файл, чью RPC переписал применённый поздний, не выполняется', async () => {
    const server = new FakeServer({
      ledger: [FN_FILE.version],
      objects: ['function:admin_do'],
      bodies: { admin_do: 'BEGIN IF p_limit > 0 THEN RETURN; END IF; END;' },
      apply: () => ({ creates: ['table:old_t'] }),
    });
    const out = await runMigrations([OLD_FILE, FN_FILE], server, { log: silent });
    expect(out.code).toBe(1);
    expect(out.plan.find((p) => p.version === OLD_FILE.version)?.downgradeRisk).toHaveLength(1);
    expect(server.ddlRuns, 'опасный DDL не должен был выполняться ни разу').toBe(0);
    expect(server.ledger.size).toBe(1);
    expect(out.lines.join('\n')).toContain('переопределена более поздним применённым файлом');
  });

  it('не читается схема → останавливаемся, а не «применяем вслепую»', async () => {
    const server = new FakeServer({ snapshotFails: true });
    await expect(runMigrations([TABLE_FILE], server, { log: silent })).rejects.toBeInstanceOf(MigrateError);
  });

  it('не читается ledger по сети (не «таблицы нет») → останавливаемся', async () => {
    const server = new FakeServer({ ledgerReadError: 'HTTP 502: bad gateway' });
    await expect(runMigrations([TABLE_FILE], server, { log: silent })).rejects.toThrow(/ledger/);
  });
});

describe('--probe: проверка SQL без изменений', () => {
  it('падает оператор — код 3, и это видно по конкретному оператору', async () => {
    const server = new FakeServer({
      probeFail: (stmt) => (/CREATE TABLE/.test(stmt) ? 'syntax error at or near "TABLW"' : undefined),
    });
    const out = await runMigrations([TABLE_FILE], server, { probe: true, log: silent });
    expect(out.code).toBe(3);
    expect(out.lines.join('\n')).toContain('syntax error');
    expect(server.ddlRuns, 'проба не выполняет DDL').toBe(0);
    expect(server.ledger.size, 'проба не пишет ledger').toBe(0);
  });

  it('все операторы проходят → код 0, схема и ledger не тронуты', async () => {
    const server = new FakeServer();
    const out = await runMigrations([TABLE_FILE], server, { probe: true, log: silent });
    expect(out.code).toBe(0);
    expect(out.lines.join('\n')).toContain('SQL валиден');
    expect(server.ddlRuns).toBe(0);
    expect(server.ledger.size).toBe(0);
  });
});

describe('--seed: помирить репозиторий с продом, где DDL был в обход ledger', () => {
  it('записывает только доказанно существующее, а ledger без таблицы сначала создаёт', async () => {
    const server = new FakeServer({ ledgerTable: false, objects: ['table:foo'] });
    const out = await runMigrations([TABLE_FILE, FN_FILE], server, { seed: true, log: silent });
    expect(out.code).toBe(0);
    expect(server.ledger.has(TABLE_FILE.version)).toBe(true);
    expect(server.ledger.has(FN_FILE.version), 'функции в схеме нет — посевить её нельзя').toBe(false);
    expect(server.ddlRuns).toBe(0);
    const ddl = server.sql.findIndex((q) => q.includes('CREATE SCHEMA IF NOT EXISTS'));
    const insert = server.sql.findIndex((q) => q.includes('INSERT INTO supabase_migrations'));
    expect(ddl, 'сначала создаётся таблица ledger').toBeGreaterThanOrEqual(0);
    expect(insert).toBeGreaterThan(ddl);
    expect(out.lines.join('\n')).toContain('отказано');
  });

  it('ledger CLI-формата с NOT NULL statements всё равно получает запись', async () => {
    const server = new FakeServer({ ledgerTable: false, objects: ['table:foo'], ledgerNeedsStatements: true });
    const out = await runMigrations([TABLE_FILE], server, { seed: true, log: silent });
    expect(out.code).toBe(0);
    expect(server.ledger.has(TABLE_FILE.version)).toBe(true);
    const inserts = server.sql.filter((q) => q.includes('INSERT INTO supabase_migrations'));
    expect(inserts.length, 'первая попытка + повтор с statements').toBe(2);
    expect(inserts[1]).toContain('statements');
  });
});

describe('порядок и полнота прогона', () => {
  it('сначала adopt, потом применение; на первом отказе записанное остаётся', async () => {
    const server = new FakeServer({
      objects: ['table:foo'],
      apply: (sql) => (sql.includes('admin_do') ? { error: 'HTTP 400: boom' } : { creates: ['function:admin_do'] }),
    });
    const out = await runMigrations([TABLE_FILE, FN_FILE], server, { log: silent });
    expect(out.code).toBe(3);
    expect(out.adopted, 'adopt уже в ledger — он не откатывается вместе с упавшей миграцией').toEqual([TABLE_FILE.file]);
    expect(out.applied).toEqual([]);
    expect(server.ledger.has(TABLE_FILE.version)).toBe(true);
    expect(server.ledger.has(FN_FILE.version)).toBe(false);
  });

  it('ledger не содержал файлов, но создался по ходу — запись всё равно уходит в таблицу', async () => {
    const server = new FakeServer({ ledgerTable: false, apply: () => ({ creates: ['table:foo'] }) });
    const out = await runMigrations([TABLE_FILE], server, { log: silent });
    expect(out.code).toBe(0);
    expect(server.ledger.has(TABLE_FILE.version)).toBe(true);
  });
});

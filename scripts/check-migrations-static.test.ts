import { describe, it, expect } from 'vitest';
import { inspectMigration, resolveSuperseded } from './check-migrations-static';

/**
 * Тест на сами правила проверки миграций.
 *
 * Зачем он нужен: линтер, который молчит на поломанном, хуже отсутствия — он
 * даёт ложное «всё чисто» перед применением DDL на проде. Каждый кейс ниже —
 * реальная находка ревью 16.10.2026 (сломанное и исправленное написание), а не
 * выдуманная пара.
 */
const rules = (sql: string) => inspectMigration('test.sql', sql).map((f) => f.rule);
const errors = (sql: string) => inspectMigration('test.sql', sql).filter((f) => f.level === 'ERROR');

describe('правило: выражение в индексе', () => {
  it('ловит одинарные скобки (тот самый дефект в 016 до правки)', () => {
    const sql = `
      CREATE INDEX IF NOT EXISTS idx_error_logs_message_fp
        ON public.error_logs (LEFT(message, 200), created_at DESC);
    `;
    expect(errors(sql).map((f) => f.rule).join(' ')).toContain('двойных скобках');
  });

  it('молчит на правильном написании ((expr), col)', () => {
    const sql = `
      CREATE INDEX IF NOT EXISTS idx_error_logs_message_fp
        ON public.error_logs ((LEFT(message, 200)), created_at DESC);
    `;
    expect(errors(sql)).toEqual([]);
  });

  it('обычный индекс по колонкам — не нарушение', () => {
    const sql = 'CREATE INDEX IF NOT EXISTS i ON public.t (a, b DESC);';
    expect(errors(sql)).toEqual([]);
  });
});

describe('правило: права SECURITY DEFINER', () => {
  const broken = `
    CREATE OR REPLACE FUNCTION public.admin_do_thing(p_x int)
    RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path = public
    AS $$ BEGIN RETURN; END; $$;
  `;

  it('требует и REVOKE, и GRANT', () => {
    const found = errors(broken).map((f) => f.rule).join(' | ');
    expect(found).toContain('GRANT EXECUTE ON FUNCTION');
    expect(found).toContain('REVOKE EXECUTE');
  });

  it('замечает отсутствие pinned search_path', () => {
    const sql = `
      CREATE OR REPLACE FUNCTION public.f() RETURNS void
      LANGUAGE plpgsql SECURITY DEFINER
      AS $$ BEGIN RETURN; END; $$;
    `;
    expect(errors(sql).map((f) => f.rule).join(' ')).toContain('search_path');
  });

  it('триггер не считается поверхностью атаки (WARN, не ERROR)', () => {
    const sql = `
      CREATE OR REPLACE FUNCTION public.handle_new_user()
      RETURNS TRIGGER AS $$ BEGIN RETURN NEW; END; $$
      LANGUAGE plpgsql SECURITY DEFINER;
    `;
    const fns = inspectMigration('t.sql', sql);
    expect(fns.filter((f) => f.level === 'ERROR').map((f) => f.rule).join(' ')).not.toContain('GRANT EXECUTE');
    expect(fns.map((f) => f.rule).join(' ')).toContain('из data API недоступен');
  });
});

describe('правило: повторяемость применения', () => {
  it('просит защиту у ADD CONSTRAINT', () => {
    const sql = 'ALTER TABLE public.t ADD CONSTRAINT t_ck CHECK (a > 0);';
    expect(rules(sql).join(' ')).toContain('повторный прогон');
  });

  it('не ругается, когда DROP CONSTRAINT IF EXISTS рядом', () => {
    const sql = `
      ALTER TABLE public.t DROP CONSTRAINT IF EXISTS t_ck;
      ALTER TABLE public.t ADD CONSTRAINT t_ck CHECK (a > 0);
    `;
    expect(rules(sql).join(' ')).not.toContain('повторный прогон');
  });

  it('ловит не закрытый блок dollar-quoting', () => {
    // Одна $$ на файл — тело не закрыто, и PostgreSQL прочитает дальше конца.
    const sql = 'CREATE OR REPLACE FUNCTION public.f() RETURNS void AS $$ BEGIN RETURN; END;';
    expect(rules(sql).join(' ')).toContain('непарный');
    // Парные блоки — нарушения нет (даже когда их несколько).
    const ok = `
      CREATE FUNCTION public.a() RETURNS void AS $$ BEGIN RETURN; END; $$ LANGUAGE plpgsql;
      CREATE FUNCTION public.b() RETURNS void AS $$ BEGIN RETURN; END; $$ LANGUAGE plpgsql;
    `;
    expect(rules(ok).join(' ')).not.toContain('непарный');
  });

  it('не путается на комментарии с упоминанием $$ и DROP TABLE', () => {
    const sql = `
      -- plan: DROP TABLE старый и применить $$ двойные кавычки
      CREATE TABLE public.t (a int);
    `;
    expect(rules(sql).join(' ')).not.toContain('непарный');
    expect(rules(sql).join(' ')).not.toContain('резервной копии');
  });
});

describe('правило: управление транзакцией и вне-транзакционные операторы', () => {
  it('ловит верхнеуровневый COMMIT', () => {
    const sql = `
      CREATE TABLE public.t (a int);
      COMMIT;
      ALTER TABLE public.t ADD COLUMN b text;
    `;
    expect(errors(sql).map((f) => f.rule).join(' ')).toContain('COMMIT/ROLLBACK внутри миграции');
  });

  it('ловит COMMIT ВНУТРИ do-блока — именно его прежняя проверка по началу операторов пропускала', () => {
    // Для разбивки на операторы весь `DO $$ … $$` — один оператор с головой DO,
    // так что «смотри первый токен» тут слеп. А этот COMMIT и коммитит транзакцию
    // applyer'а посередине файла, и превращает «нулевую» пробу в записывающую.
    const sql = `
      DO $$
      BEGIN
        RAISE NOTICE 'x';
        COMMIT;
      END; $$;
    `;
    expect(errors(sql).map((f) => f.rule).join(' ')).toContain('COMMIT/ROLLBACK внутри миграции');
  });

  it('ловит оператор, не живущий в транзакции', () => {
    const sql = 'CREATE INDEX CONCURRENTLY idx_t_a ON public.t (a);';
    expect(errors(sql).map((f) => f.rule).join(' ')).toContain('вне транзакции');
  });

  it('не ругается на BEGIN/END внутри plpgsql-тела и в dollar-блоке', () => {
    const sql = `
      CREATE OR REPLACE FUNCTION public.f() RETURNS void
      LANGUAGE plpgsql AS $$
      BEGIN
        RETURN;
      END; $$;
      DO $$ BEGIN RAISE NOTICE 'x'; END; $$;
    `;
    expect(errors(sql)).toEqual([]);
  });

  it('не путается на слове commit в имени или в комментарии', () => {
    const sql = `
      -- COMMIT тут только упомянут
      CREATE TABLE public.commit_log (committed_at timestamptz);
    `;
    expect(errors(sql)).toEqual([]);
  });
});

describe('исторические находки не считаются сегодняшними ошибками', () => {
  it('поздняя редакция функции с правами снижает серьёзность ранней', () => {
    const early = `
      CREATE FUNCTION public.admin_list_verification_queue(p_limit int)
      RETURNS TABLE (name text) LANGUAGE plpgsql SECURITY DEFINER
      SET search_path = public AS $$ BEGIN RETURN; END; $$;
    `;
    const late = `
      DROP FUNCTION IF EXISTS public.admin_list_verification_queue(int);
      CREATE FUNCTION public.admin_list_verification_queue(p_limit int)
      RETURNS TABLE (name text) LANGUAGE plpgsql SECURITY DEFINER
      SET search_path = public AS $$ BEGIN RETURN; END; $$;
      REVOKE EXECUTE ON FUNCTION public.admin_list_verification_queue(int) FROM PUBLIC, anon;
      GRANT EXECUTE ON FUNCTION public.admin_list_verification_queue(int) TO authenticated;
    `;
    const findings = resolveSuperseded(inspectMigration('008.sql', early), {
      '008.sql': early,
      '013.sql': late,
    });
    const stillErrors = findings.filter((f) => f.level === 'ERROR');
    expect(stillErrors).toEqual([]);
    expect(findings.map((f) => f.rule).join(' ')).toContain('пересоздана в 013.sql');
  });
});

describe('реальные файлы репозитория', () => {
  it('ни одна текущая миграция не даёт ERROR-правил', async () => {
    const fs = await import('fs');
    const path = await import('path');
    const dir = path.resolve(process.cwd(), 'supabase/migrations');
    const files = fs.readdirSync(dir).filter((f: string) => /^\d{14}_.+\.sql$/.test(f));
    const sources: Record<string, string> = {};
    for (const f of files) sources[f] = fs.readFileSync(path.resolve(dir, f), 'utf8');
    const raw = files.flatMap((f: string) => inspectMigration(f, sources[f]));
    const final = resolveSuperseded(raw, sources);
    const errors = final.filter((f) => f.level === 'ERROR');
    expect(errors.map((f) => `${f.file}:${f.line} ${f.rule}`)).toEqual([]);
  });
});

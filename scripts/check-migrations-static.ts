/**
 * Статическая проверка SQL-миграций — без подключения к базе.
 *
 * Причина (16.10.2026, ревью перед применением). Применить миграции самостоятельно
 * мне не дал доступ: Management API отверг токен из .env, а прямое TLS-соединение
 * к pooler'у не проходит верификацию цепочки (отключать проверку сертификата на
 * канале, по которому едут DDL и секрет, я не стал). Ревью при этом нашло в файлах
 * два реальных дефекта, и оба стоят падения на проде:
 *   • `CREATE INDEX … (LEFT(message, 200), created_at)` — выражение в индексе
 *     Postgres требует в ДВОЙНЫХ скобках, иначе синтаксическая ошибка;
 *   • `CREATE OR REPLACE FUNCTION … SECURITY DEFINER` без парного REVOKE/GRANT:
 *     у PL/pgSQL-функции EXECUTE по умолчанию выдан PUBLIC, то есть и anon, —
 *     спасала только внутренняя проверка, а не выданные права.
 * Оба правила проверяются по тексту — значит должны проверяться всегда, а не по
 * случаю человеческого взгляда. Отсюда этот модуль, `npm run lint:migrations` и
 * тест на сами правила (правило, которое молчит на поломанном, хуже отсутствия).
 */
import fs from 'fs';
import path from 'path';
import { splitStatements } from './migration-fingerprint';

export interface Finding {
  file: string;
  line: number;
  level: 'ERROR' | 'WARN';
  rule: string;
  text: string;
}

/** Комментарии в запрос не попадают: `--` и /* … *\/ не должны матчиться правилами. */
export function stripSqlComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map((l) => l.replace(/--.*$/, ''))
    .join('\n');
}

function lineOf(code: string, index: number): number {
  return code.slice(0, Math.max(0, index)).split('\n').length;
}

/**
 * Одна миграция → список нарушений. `file` — только для отчёта.
 * Экспортирована, чтобы правила можно было проверять тестами.
 */
export function inspectMigration(file: string, rawSql: string): Finding[] {
  const code = stripSqlComments(rawSql);
  const findings: Finding[] = [];
  const push = (level: Finding['level'], index: number, rule: string, text: string) =>
    findings.push({ file, line: lineOf(code, index), level, rule, text: text.replace(/\s+/g, ' ').slice(0, 90) });

  // 1. Непарные долларовые кавычки обрывают файл на середине тела функции.
  const dollarTags = code.match(/\$\$/g)?.length ?? 0;
  if (dollarTags % 2 !== 0) {
    push('ERROR', code.indexOf('$$'), 'непарный блок $$ … $$ — тело функции закрыто не полностью', '$$');
  }

  // 2. Expression-индексы: Postgres требует ((expr), col). Список колонок
  // вырезается из всего оператора, иначе правильное `((LEFT(m,200)), col)`
  // теряет внешнюю пару в захвате и правило ругается на исправленный файл.
  for (const m of code.matchAll(/CREATE (?:UNIQUE )?INDEX[^;]*;/gis)) {
    const stmt = m[0];
    const afterOn = stmt.replace(/^[\s\S]*?\bON\s+[\w.]+\s*/, '');
    const list = afterOn.replace(/^\(/, '').replace(/\)\s*(?:TABLESPACE[\s\S]*)?;?\s*$/, '');
    const hasFunctionCall = /\w+\s*\([^)]*\)/.test(list);
    const doubleWrapped = /\(\s*\w+\s*\(/.test(list);
    if (hasFunctionCall && !doubleWrapped) {
      push('ERROR', m.index ?? 0, 'выражение в индексе обязано быть в двойных скобках: ((LEFT(col, 200)), other_col)', list);
    }
  }

  // 3. SECURITY DEFINER обязан держать pinned search_path — иначе захват функции
  // через search_path превращает «безопасную» функцию в путь к чужим данным.
  for (const m of code.matchAll(/CREATE (?:OR REPLACE )?FUNCTION[\s\S]{0,600}?AS\s?\$\$/gi)) {
    const head = m[0];
    if (/SECURITY DEFINER/i.test(head) && !/SET search_path/i.test(head)) {
      push('ERROR', m.index ?? 0, 'SECURITY DEFINER без `SET search_path` — захват через search_path', head);
    }
  }

  // 4. Привилегированная функция обязана быть явно разрешена и явно запрещена.
  const defined = [...code.matchAll(/CREATE (?:OR REPLACE )?FUNCTION\s+(?:public\.)?(\w+)\s*\(([^)]*)\)/gi)].map(
    (m) => ({ name: String(m[1]), index: m.index ?? 0 }),
  );
  for (const d of defined) {
    const body = code.slice(d.index, d.index + 1200);
    if (!/SECURITY DEFINER/i.test(body)) continue;
    if (/RETURNS\s+trigger/i.test(body)) {
      // Триггер data API не отдаёт — вызова из anon нет, это гигиена, не дыра.
      push('WARN', d.index, 'SECURITY DEFINER-триггер без явных прав (из data API недоступен)', `function ${d.name}`);
      continue;
    }
    const grants = new RegExp(`GRANT\\s+EXECUTE\\s+ON\\s+FUNCTION\\s+(?:public\\.)?${d.name}\\s*\\(`, 'i');
    const revokes = new RegExp(`REVOKE[^;]*ON\\s+FUNCTION\\s+(?:public\\.)?${d.name}\\s*\\(`, 'i');
    if (!grants.test(code)) {
      push('ERROR', d.index, 'нет явного `GRANT EXECUTE ON FUNCTION` — иначе EXECUTE остаётся у PUBLIC, то есть и у anon', `function ${d.name}`);
    }
    if (!revokes.test(code)) {
      push('ERROR', d.index, 'нет `REVOKE EXECUTE … FROM PUBLIC/anon` — привилегированная функция доступна всем ролям', `function ${d.name}`);
    }
  }

  // 5. ADD CONSTRAINT без защиты от повторного прогона.
  for (const m of code.matchAll(/ALTER TABLE[\s\S]{0,120}?ADD CONSTRAINT\s+(\w+)/gi)) {
    const name = String(m[1]);
    const around = code.slice(Math.max(0, (m.index ?? 0) - 400), (m.index ?? 0) + 400);
    const guarded =
      new RegExp(`DROP CONSTRAINT IF EXISTS\\s+${name}`, 'i').test(around) ||
      /EXCEPTION\s+WHEN\s+duplicate_object/i.test(around) ||
      /ADD CONSTRAINT IF NOT EXISTS/i.test(around);
    if (!guarded) {
      push('WARN', m.index ?? 0, 'повторный прогон упадёт, если ограничение уже есть (нужен DROP … IF EXISTS или catch duplicate_object)', `ADD CONSTRAINT ${name}`);
    }
  }

  // 6. Разрушительные операции — только со страховкой.
  if (/DROP TABLE/i.test(code) && !/backup|pre-migration/i.test(rawSql)) {
    push(
      'WARN',
      code.search(/DROP TABLE/i),
      'DROP TABLE: applyer дампов не делает (прежнее сообщение обещало обратное) — состояние до прогона надо сохранить самому',
      'DROP TABLE',
    );
  }

  // 7. Управление транзакцией и вне-транзакционные операторы запрещены ВЕЗДЕ.
  // Applyer оборачивает файл в BEGIN … COMMIT (одна миграция = одна
  // транзакция), а `--probe` выполняет операторы внутри транзакции с ROLLBACK,
  // чтобы гарантировать «ноль записей». Upper-level COMMIT ломает эту гарантию
  // очевидно, но COMMIT внутри `DO $$ … $$` — молча: для разбивки на операторы
  // это ОДИН оператор с головой `DO`, и по одному только началу строки его не
  // поймать. Поэтому проверяются и тела: текст без комментариев ищется целиком.
  // `splitStatements` при этом остаётся — он ловит именно верхнеуровневые
  // `BEGIN;`/`COMMIT;`, не спотыкаясь о BEGIN/END внутри plpgsql.
  const txnControl = code.match(/(^|[;\s])(COMMIT|ROLLBACK)\s*;/i);
  if (txnControl) {
    push(
      'ERROR',
      txnControl.index ?? 0,
      'COMMIT/ROLLBACK внутри миграции обнуляет и «одну миграцию = одна транзакция», и нулевой эффект --probe (applyer оборачивает файл сам)',
      txnControl[0],
    );
  }
  const nonTxn = code.match(/\bCONCURRENTLY\b|\bVACUUM\b|\bCREATE\s+DATABASE\b|\bALTER\s+SYSTEM\b|\bREINDEX\b|\bCLUSTER\b|\bLOCK\s+TABLE\b/i);
  if (nonTxn) {
    push(
      'ERROR',
      nonTxn.index ?? 0,
      'оператор вне транзакции: под обёрткой applyer\'а и в --probe он либо падает, либо ломает откат — вынести в отдельный прогон',
      nonTxn[0],
    );
  }
  for (const [i, stmt] of splitStatements(code).entries()) {
    const head = stmt.replace(/^\s+/, '').split(/[\s(]/)[0]?.toUpperCase() ?? '';
    if (head === 'BEGIN' && !/^\s*BEGIN\s+\$\$/i.test(stmt)) {
      push(
        'ERROR',
        code.indexOf(stmt),
        'верхнеуровневый BEGIN ломает «одна миграция = одна транзакция» и нулевой эффект --probe (applyer оборачивает файл сам)',
        `оператор ${i + 1}: ${stmt.slice(0, 40)}`,
      );
    }
  }

  return findings;
}

/**
 * Права смотрим по ПОСЛЕДНЕЙ редакции функции, а не по каждой исторической:
 * ранняя миграция без GRANT не есть ошибка сегодняшнего дня, если позднейшая
 * пересоздала ту же функцию уже с правами (так и было: 008 создала
 * admin_list_verification_queue без прав, 013 пересоздала её с REVOKE/GRANT, а
 * применённый файл 008 правке не подлежит).
 */
export function resolveSuperseded(all: Finding[], files: Record<string, string>): Finding[] {
  const lastDefinition = new Map<string, string>();
  for (const [file, sql] of Object.entries(files)) {
    for (const m of stripSqlComments(sql).matchAll(/CREATE (?:OR REPLACE )?FUNCTION\s+(?:public\.)?(\w+)\s*\(/gi)) {
      if (m[1]) lastDefinition.set(String(m[1]), file);
    }
  }
  const out: Finding[] = [];
  for (const f of all) {
    const isGrantRule = /GRANT EXECUTE ON FUNCTION|REVOKE EXECUTE/.test(f.rule);
    if (!isGrantRule) {
      out.push(f);
      continue;
    }
    const fn = /function (\w+)/.exec(f.text)?.[1];
    const lastFile = fn ? lastDefinition.get(fn) : undefined;
    if (!fn || !lastFile || lastFile === f.file) {
      out.push(f);
      continue;
    }
    const later = stripSqlComments(files[lastFile] ?? '');
    const hasGrants = /GRANT\s+EXECUTE/i.test(later) && /REVOKE\s+EXECUTE/i.test(later);
    out.push(
      hasGrants
        ? { ...f, level: 'WARN', rule: `${f.rule} [пересоздана в ${lastFile} с правами]` }
        : { ...f, rule: `${f.rule} [последняя редакция в ${lastFile}]` },
    );
  }
  return out;
}

/** Точка входа CLI: каталог миграций → отчёт, exit≠0 при ERROR. */
function main(): void {
  const dir = path.resolve(process.cwd(), 'supabase/migrations');
  const files = fs
    .readdirSync(dir)
    .filter((f) => /^\d{14}_.+\.sql$/.test(f))
    .sort();
  const sources: Record<string, string> = {};
  for (const f of files) sources[f] = fs.readFileSync(path.resolve(dir, f), 'utf8');

  const raw = files.flatMap((f) => inspectMigration(f, sources[f]));
  const findings = resolveSuperseded(raw, sources);
  const errors = findings.filter((f) => f.level === 'ERROR');
  const warns = findings.filter((f) => f.level === 'WARN');

  console.log(`Проверено миграций: ${files.length}`);
  if (findings.length === 0) {
    console.log('✅ претензий нет');
  } else {
    for (const f of [...errors, ...warns]) {
      console.log(`  ${f.level === 'ERROR' ? '❌' : '⚠️ '} ${f.file}:${f.line} [${f.rule}]\n      ${f.text}`);
    }
  }
  console.log(`\nошибок: ${errors.length}, предупреждений: ${warns.length}`);
  process.exit(errors.length === 0 ? 0 : 1);
}

// CLI-режим только когда файл запустили напрямую (тесты импортируют правила без exit).
if (process.argv[1] && path.resolve(process.argv[1]).endsWith('check-migrations-static.ts')) {
  main();
}

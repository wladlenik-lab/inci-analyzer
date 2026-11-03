import {
  SCHEMA_SNAPSHOT_SQL,
  buildDiagnosticBatch,
  detectBodyDrift,
  driftOwnedByFile,
  fingerprintsOf,
  lastFunctionDefiners,
  objectKey,
  planMigrations,
  safeDiagnosticTag,
  snapshotFunctionBodies,
  snapshotKeys,
  splitStatements,
  summarizeProbe,
  toSnapshotRows,
  type PlanEntry,
  type SnapshotRow,
} from './migration-fingerprint';
import { inspectMigration, resolveSuperseded } from './check-migrations-static';

/**
 * Оркестровка применения миграций: чистая функция, без env, без сети, без console.
 *
 * Зачем вынесена из `ci-apply-migrations.ts`: тот файл можно было только запускать
 * против настоящего сервера, а сервер недоступен без валидного токена. Код,
 * который ни разу не выполнялся, называть готовым нельзя: план, транзакция на
 * файл, `--probe`, пост-проверка объектов и запись в ledger — всё это ветки,
 * которые надо перебирать здесь, на фейковом сервере
 * (`migration-apply.test.ts`), а не впервые видеть на проде.
 *
 * Транспорт — интерфейс: Management API, прямой pg или фейк в тесте.
 */

export interface RunResult {
  rows: Record<string, unknown>[];
  error?: string;
}

export interface Transport {
  readonly label: string;
  run(sql: string): Promise<RunResult>;
  close(): Promise<void>;
}

/**
 * Ошибка с кодом возврата. `process.exit()` в этом коде не используется
 * сознательно: он обрывает event loop посреди закрытия fetch-сокета, и на Windows
 * это выглядит как 0xC0000409 (abort) вместо внятного кода и текста.
 */
export class MigrateError extends Error {
  constructor(
    message: string,
    readonly code = 2,
  ) {
    super(message);
    this.name = 'MigrateError';
  }
}

export interface MigrationFile {
  version: string;
  file: string;
  sql: string;
}

export interface RunOptions {
  dryRun?: boolean;
  probe?: boolean;
  seed?: boolean;
  /** Приём строк отчёта; по умолчанию console.log — чтобы тесты читали вывод. */
  log?: (line: string) => void;
}

export interface Outcome {
  code: number;
  plan: PlanEntry[];
  applied: string[];
  adopted: string[];
  lines: string[];
}

const LEDGER_QUERY = 'SELECT version FROM supabase_migrations.schema_migrations ORDER BY version';

function nameOf(file: string): string {
  return file.slice(15, -4);
}

/**
 * Гейт №1: статика. Дешевле поймать «выражение индекса в одинарных скобках»
 * дома, чем на живом проде, где половина списка уже изменила схему.
 */
export function lintPreflight(files: MigrationFile[], log: (line: string) => void): string[] {
  const sources: Record<string, string> = {};
  for (const f of files) sources[f.file] = f.sql;
  const findings = resolveSuperseded(files.flatMap((f) => inspectMigration(f.file, f.sql)), sources);
  const errors = findings.filter((f) => f.level === 'ERROR');
  if (errors.length) {
    for (const e of errors) log(`  ${e.file}:${e.line} ${e.rule} — ${e.text}`);
    return errors.map((e) => `${e.file}:${e.line}`);
  }
  const warns = findings.filter((f) => f.level === 'WARN').length;
  log(`Гейт «статика»: ОК (${files.length} файлов, предупреждений: ${warns})`);
  return [];
}

export async function readLedger(t: Transport, log: (line: string) => void): Promise<Set<string>> {
  const { rows, error } = await t.run(LEDGER_QUERY);
  if (error) {
    // Пустой ledger — не катастрофа, а исторический факт: DDDL выполняли руками в
    // SQL-редакторе Dashboard, который в ledger не пишет. Дальше решает план.
    if (/does not exist|undefined_table|relation/i.test(error)) {
      log('ledger отсутствует (миграции применялись в обход CLI)');
      return new Set();
    }
    throw new MigrateError(`Не удалось прочитать ledger: ${error}`);
  }
  return new Set(rows.map((r) => String(r.version)));
}

export async function readSnapshotRows(t: Transport): Promise<SnapshotRow[]> {
  const { rows, error } = await t.run(SCHEMA_SNAPSHOT_SQL);
  if (error) throw new MigrateError(`Не удалось снять состояние схемы: ${error}`);
  return toSnapshotRows(rows);
}

async function ensureLedgerTable(t: Transport): Promise<void> {
  const { error } = await t.run(`
    CREATE SCHEMA IF NOT EXISTS supabase_migrations;
    CREATE TABLE IF NOT EXISTS supabase_migrations.schema_migrations (
      version     TEXT PRIMARY KEY,
      name        TEXT,
      inserted_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
  `);
  if (error) throw new MigrateError(`Не удалось подготовить ledger: ${error}`);
}

/**
 * Ledger CLI Supabase хранит колонку `statements` — и в реальном проекте она
 * есть. Если она NOT NULL, вставка без неё отбивается; тогда повторяем с
 * пустым массивом. Падать здесь нельзя: схема уже изменена, и «не записали в
 * ledger» означало бы повторный прогон того же DDL при следующем деплое.
 */
export async function markApplied(t: Transport, version: string, name: string): Promise<void> {
  const first = await t.run(
    `INSERT INTO supabase_migrations.schema_migrations (version, name)
     VALUES ('${version}', '${name}') ON CONFLICT (version) DO NOTHING`,
  );
  if (!first.error) return;
  if (!/statements|null value/i.test(first.error)) {
    throw new MigrateError(`не удалось отметить ${version} в ledger: ${first.error}`);
  }
  const retry = await t.run(
    `INSERT INTO supabase_migrations.schema_migrations (version, name, statements)
     VALUES ('${version}', '${name}', '[]'::jsonb) ON CONFLICT (version) DO NOTHING`,
  );
  if (retry.error) {
    throw new MigrateError(`не удалось отметить ${version} в ledger: ${retry.error}`);
  }
}

function describePlan(plan: PlanEntry[], snapshot: Set<string>, log: (line: string) => void) {
  const by = (a: PlanEntry['action']) => plan.filter((p) => p.action === a);
  log(
    `План: применить ${by('apply').length}, зафиксировать без выполнения ${by('adopt').length}, пропустить ${by('skip').length}`,
  );
  for (const p of plan) {
    const mark = p.action === 'skip' ? '·' : p.action === 'adopt' ? '=' : '+';
    log(`  ${mark} ${p.file} — ${p.action}: ${p.reason}`);
    if (p.downgradeRisk?.length) {
      log(`      ⛔ откат тел: ${p.downgradeRisk.join('; ')}`);
    }
    if (p.action === 'apply' && p.missing.length) {
      log(`      создаст: ${p.missing.slice(0, 8).join(', ')}${p.missing.length > 8 ? ' …' : ''}`);
    }
    if (p.action === 'apply' && p.present.length && snapshot.size) {
      log(
        `      уже есть (${p.present.length}): ${p.present.slice(0, 5).join(', ')}${p.present.length > 5 ? ' …' : ''}`,
      );
    }
  }
}

/**
 * Гейт №3: после выполнения проверяем, что объекты появились И тела функций
 * совпадают с файлом. «Функция существует» — слабая проверка: в проде могла
 * лежать своя, выдернутая из Dashboard редакция.
 */
export async function verifyApplied(t: Transport, entry: PlanEntry, sql: string): Promise<string[]> {
  const rows = await readSnapshotRows(t);
  const snapshot = snapshotKeys(rows);
  const missing = fingerprintsOf(sql)
    .map(objectKey)
    .filter((k) => !snapshot.has(k) && entry.missing.includes(k));
  const drift = detectBodyDrift(sql, snapshotFunctionBodies(rows)).map(
    (d) => `function:${d.name} — тело в проде не совпало с файлом`,
  );
  return [...missing, ...drift];
}

/** Диагностика без побочных эффектов: оператор за оператором, потом ROLLBACK. */
export async function probeFile(t: Transport, sql: string, log: (line: string) => void): Promise<string[]> {
  const statements = splitStatements(sql);
  const batch = buildDiagnosticBatch(statements, safeDiagnosticTag(sql));
  const { rows, error } = await t.run(batch);
  if (error) return [`диагностика не запустилась: ${error}`];
  const { failed } = summarizeProbe(rows as unknown as Parameters<typeof summarizeProbe>[0]);
  log(`      проба: ${rows.filter((r) => String(r.ok) === 'true').length}/${statements.length} операторов успешны`);
  return failed;
}

/** Дрейф уже применённого (adopt/skip): не валяем CI, но показываем вслух. */
function reportDrift(
  rows: SnapshotRow[],
  files: MigrationFile[],
  plan: PlanEntry[],
  log: (line: string) => void,
  lastDefiner: Map<string, string>,
) {
  const live = snapshotFunctionBodies(rows);
  const quiet: string[] = [];
  for (const p of plan) {
    if (p.action === 'apply') continue;
    const sql = files.find((f) => f.version === p.version)?.sql ?? '';
    // Только те функции, которыми файл владеет последним: прод отражает самую
    // свежую редакцию, и сверять её с superseded-файлом — шум, на котором
    // настоящий дрейф теряется (прогон 18.10.2026: 4 ложных из 5).
    for (const d of driftOwnedByFile(sql, live, p.version, lastDefiner)) {
      quiet.push(`  ⚠️  ${p.file}: ${d.name}()`);
      quiet.push(`      первое расхождение — символ ${d.at}:`);
      quiet.push(`      в файле: …${d.repo}…`);
      quiet.push(`      в проде: …${d.prod}…`);
    }
  }
  if (quiet.length) {
    log('Функции в проде есть, но их тела отличаются от репозитория (сверьте вручную):');
    for (const line of quiet) log(line);
  }
}

export async function runMigrations(files: MigrationFile[], t: Transport, opts: RunOptions = {}): Promise<Outcome> {
  const lines: string[] = [];
  const log = (line: string) => {
    lines.push(line);
    (opts.log ?? console.log)(line);
  };
  const out = (code: number, extra: Partial<Outcome> = {}): Outcome => ({
    code,
    plan: [],
    applied: [],
    adopted: [],
    lines,
    ...extra,
  });

  const errors = lintPreflight(files, log);
  if (errors.length) {
    log('Статическая проверка миграций не пройдена — база не тронута');
    return out(1);
  }

  const ledger = await readLedger(t, log);
  const snapshotRows = await readSnapshotRows(t);
  const snapshot = snapshotKeys(snapshotRows);
  log(`ledger: ${ledger.size} записей | объектов в схеме public: ${snapshot.size}`);

  const lastDefiner = lastFunctionDefiners(files);
  const plan = planMigrations({
    files,
    ledger,
    snapshot,
    prodBodies: snapshotFunctionBodies(snapshotRows),
    lastDefiner,
  });
  describePlan(plan, snapshot, log);
  reportDrift(snapshotRows, files, plan, log, lastDefiner);

  const sqlOf = (version: string) => files.find((f) => f.version === version)?.sql ?? '';
  const toApply = plan.filter((p) => p.action === 'apply');
  const toAdopt = plan.filter((p) => p.action === 'adopt');
  const base = { plan, applied: [] as string[], adopted: [] as string[] };

  // Гейт №4: файл, чьи RPC уже переписаны более поздним применённым файлом,
  // не выполняется никогда — это не «применить ещё раз», это откат живой функции
  // к старой редакции. Молча применять такое было бы хуже падения.
  const unsafe = toApply.filter((p) => p.downgradeRisk?.length);
  if (unsafe.length) {
    for (const p of unsafe) {
      log(`❌ ${p.file} не выполнена: ${p.downgradeRisk?.join('; ')}`);
    }
    log('Удалите лишнюю запись из ledger или перенесите фикс в новую миграцию.');
    return out(1, { ...base, adopted: [] });
  }

  if (opts.dryRun) {
    log('--dry-run: ничего не выполнено.');
    return out(0, base);
  }

  if (opts.probe) {
    log(`Проба на сервере (${toApply.length} файлов) — внутри транзакции с ROLLBACK:`);
    let bad = 0;
    for (const p of toApply) {
      log(`  ${p.file}`);
      const problems = await probeFile(t, sqlOf(p.version), log);
      if (problems.length) {
        bad += 1;
        for (const x of problems) log(`      ❌ ${x}`);
      } else {
        log('      ✅ операторы проходят');
      }
    }
    log(bad ? `❌ проба: ${bad} файл(ов) с ошибками — применять нельзя` : '✅ проба: SQL валиден на этом сервере');
    return out(bad ? 3 : 0, base);
  }

  if (opts.seed) {
    // «Посеять ledger» раньше означало «пометить всё применённым» вслепую. Теперь
    // засевается только доказанно существующее в схеме: иначе это подделка истории.
    await ensureLedgerTable(t);
    for (const p of toAdopt) {
      await markApplied(t, p.version, nameOf(p.file));
      log(`  [seed] ${p.file} — подтверждено ${p.present.length} объектами`);
    }
    log(`Засеяно: ${toAdopt.length}, отказано (объектов в схеме нет): ${toApply.length}`);
    if (toApply.length) log('  Отказанные файлы надо применить обычным прогоном: npm run db:migrate');
    return out(0, { ...base, adopted: toAdopt.map((p) => p.file) });
  }

  if (!toApply.length && !toAdopt.length) {
    log('✅ Новых миграций нет — БД актуальна.');
    return out(0, base);
  }

  await ensureLedgerTable(t);
  const adopted: string[] = [];
  for (const p of toAdopt) {
    await markApplied(t, p.version, nameOf(p.file));
    adopted.push(p.file);
    log(`  [=] ${p.file} → записано в ledger без выполнения (${p.present.length} объектов уже в схеме)`);
  }

  const applied: string[] = [];
  for (const p of toApply) {
    const sql = sqlOf(p.version);
    log(`  [+] ${p.file} …`);
    // Гейт №2: один файл = одна транзакция. `CONCURRENTLY` в репозитории нет
    // (проверено статикой), поэтому оборачивать безопасно и именно это не
    // оставляет полу-применённой схемы при падении на середине файла.
    const { error } = await t.run(`BEGIN;\n${sql}\nCOMMIT;`);
    if (error) {
      log(`  ❌ ${p.file} упала: ${error.slice(0, 300)}`);
      for (const x of await probeFile(t, sql, log)) log(`     ${x}`);
      log('  Схема не изменилась (транзакция откатана), ledger не тронут.');
      return out(3, { ...base, adopted });
    }
    const stillMissing = await verifyApplied(t, p, sql);
    if (stillMissing.length) {
      log(`  ❌ ${p.file} выполнена, но в схеме нет: ${stillMissing.join(', ')}`);
      log('     ledger НЕ обновлён — следующий прогон попытается снова.');
      return out(4, { ...base, adopted });
    }
    await markApplied(t, p.version, nameOf(p.file));
    applied.push(p.file);
    log(`      проверено: ${p.missing.length} объектов создано`);
  }
  log(`✅ Применено: ${applied.length}, зафиксировано без выполнения: ${adopted.length}`);
  return out(0, { ...base, applied, adopted });
}

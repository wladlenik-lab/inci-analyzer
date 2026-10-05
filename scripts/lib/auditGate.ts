/**
 * auditGate.ts — превращает вывод аудит-харнесов в решение для CI.
 *
 * Аудит-скрипты (audit-launch-readiness.ts, audit-data-and-match.ts) печатают
 * находки строками вида `CODE детали`. Пока их читает человек, «нашли проблему»
 * и «посмотрели и прошли мимо» выглядят одинаково: скрипт всегда завершается
 * нулём, и в CI его можно вставить, не получив никакой защиты. Здесь решение
 * вынесено в чистую функцию и покрыто тестом (scripts/lib/auditGate.test.ts).
 *
 * Два класса находок — осознанное разделение:
 *   • нарушение инварианта (PARTS_SUM, MANIFEST_DRIFT, UNFILLABLE…) → exit 1;
 *   • наблюдение (PROFILE_VS_SCORE, COMEDO_ON_HAIR, SAME_ANSWER…) → печатаем и
 *     считаем, но CI не роняем: это известные, принятые факты о данных или о
 *     другом движке скоринга, а не регресс. Список наблюдений передаёт вызывающий
 *     скрипт, чтобы «принято» было решением на месте, а не умолчанием внутри
 *     библиотеки.
 */

export interface AuditIssue {
  /** Код находки: ведущий токен в верхнем регистре (PARTS_SUM, UNFILLABLE…). */
  code: string;
  /** Всё остальное — для чтения в логе. */
  detail: string;
}

export interface AuditGateOptions {
  /** Коды, которые печатаем и считаем, но провалом не считаем. */
  observations?: string[];
}

export interface AuditGateResult {
  /** Код → сколько раз встретился (по убыванию, детерминированно). */
  counts: Array<[string, number]>;
  failing: AuditIssue[];
  exitCode: 0 | 1;
}

const CODE_RE = /^([A-Z][A-Z0-9_]*)/;

/**
 * Разбирает строку находки. Поддерживает три разделителя, которые реально
 * встречаются в отчётах: `CODE: детали`, `CODE=значение`, `CODE детали`.
 * Строка без ведущего кода становится `UNPARSED` — молча потерять её хуже,
 * чем показать лишний раз.
 */
export function parseIssue(raw: string): AuditIssue {
  const text = raw.trim();
  const match = CODE_RE.exec(text);
  if (!match) return { code: 'UNPARSED', detail: text };
  return { code: match[1], detail: text.slice(match[0].length).replace(/^[:=\s]+/, '') };
}

/** Считает находки и решает, падать ли гейту. */
export function auditGate(
  issues: string[],
  options: AuditGateOptions = {},
): AuditGateResult {
  const observations = new Set(options.observations ?? []);
  const counts = new Map<string, number>();
  const failing: AuditIssue[] = [];

  for (const raw of issues) {
    const issue = parseIssue(raw);
    counts.set(issue.code, (counts.get(issue.code) ?? 0) + 1);
    if (!observations.has(issue.code)) failing.push(issue);
  }

  return {
    counts: [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])),
    failing,
    exitCode: failing.length > 0 ? 1 : 0,
  };
}

/**
 * Строки итогового вердикта. ASCII-маркеры намеренно: отчёт перекладывают в файл
 * через PowerShell, где кириллица ломается, а по этим строкам судят о провале.
 */
export function formatGateSummary(label: string, result: AuditGateResult): string[] {
  const lines = [`AUDIT_GATE ${label}: findings=${result.counts.reduce((n, [, c]) => n + c, 0)}`];
  for (const [code, count] of result.counts) lines.push(`  COUNT ${code} = ${count}`);
  if (result.exitCode === 1) {
    lines.push(`AUDIT_GATE ${label}: FAIL (${result.failing.length})`);
    for (const issue of result.failing.slice(0, 20))
      lines.push(`  FAIL ${issue.code}${issue.detail ? ` :: ${issue.detail}` : ''}`);
  } else {
    lines.push(`AUDIT_GATE ${label}: PASS`);
  }
  return lines;
}

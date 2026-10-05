/**
 * provenanceQuality.ts — инварианты ДОСТОВЕРНОСТИ источника (аудит 2026-09).
 *
 * validate-knowledge.ts проверяет схему/целостность (типы, min≤max, наличие
 * provenance). Этот модуль добавляет проверки КАЧЕСТВА источника, чтобы данные не
 * деградировали обратно к «угадывателю»:
 *   1. self-citation запрещён — «INCI Analyzer curation» не является внешним источником;
 *   2. evidenceGrade 'A' ⇒ конкретная ссылка (PMC/DOI/CIR/SCCS/CosIng/IARC/Reg/http).
 *      Grade B/C с описательным источником допустимы (признанный/консенсус-уровень).
 *
 * Используется валидатором (npm run validate:data → CI job lint-and-test) и
 * аудит-скриптами (scripts/audit-accuracy.ts). Чистые функции — тестируемы.
 */

/** Конкретная внешняя ссылка = признак реальной верификации (не «от балды»). */
export const CITATION_RE = /PMC\d|PubMed|doi|10\.\d{4}|\bCIR\b|SCCS|CosIng|IARC|Reg\.\s?\d|https?:/i;

/** Self-citation: источник ссылается на сам проект, а не на внешние данные. */
export const SELF_CITATION_RE = /INCI Analyzer curation/i;

/** Минимальная форма записи, нужная проверке (без полного типа overlay). */
export interface ProvenanceQualityInput {
  source?: unknown;
  evidenceGrade?: unknown;
}

/** Есть ли в source конкретная внешняя ссылка. */
export function hasConcreteCitation(source: unknown): boolean {
  return typeof source === 'string' && CITATION_RE.test(source);
}

/** Является ли source self-citation («INCI Analyzer curation …»). */
export function isSelfCitation(source: unknown): boolean {
  return typeof source === 'string' && SELF_CITATION_RE.test(source);
}

/**
 * Проверить качество provenance записи. Возвращает список нарушений (пусто = OK).
 * Правила:
 *  - self-citation запрещён всегда (любой grade);
 *  - grade 'A' обязан иметь конкретную ссылку (B/C — описательный источник допустим).
 */
export function checkProvenanceQuality(key: string, entry: ProvenanceQualityInput): string[] {
  const problems: string[] = [];

  if (isSelfCitation(entry.source)) {
    problems.push(
      `${key}: source — self-citation ("INCI Analyzer curation"); укажи внешний источник (CosIng/CIR/SCCS/PMC/DOI)`,
    );
  }

  if (entry.evidenceGrade === 'A' && !hasConcreteCitation(entry.source)) {
    problems.push(
      `${key}: evidenceGrade 'A' без конкретной ссылки (PMC/DOI/CIR/SCCS/CosIng/IARC/Reg)`,
    );
  }

  return problems;
}

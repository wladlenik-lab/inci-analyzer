/** Quality gates for knowledge provenance. */

/** Stable identifiers that can be independently resolved to a publication or regulation. */
export const STRUCTURED_CITATION_RE =
  /(?:\bPMC\d{4,}\b|\bPMID\s*[:#]?\s*\d{5,}\b|\b10\.\d{4,9}\/[\w.()/:;-]+|\bCELEX\s*[:#]?\s*(?:02009R1223|3\d{4}R\d{4})\b|\bSCCS\/\d{4}\/\d{2,4}\b|\bNBK\d{4,}\b|\b(?:Regulation|Reg\.)\s*\((?:EU|EC)\)\s*\d{4}\/\d+\b|\bIARC\s+Monographs?\s+(?:Vol(?:ume)?\.?\s*)?\d+[A-Z]?\b)/i;
/** Compatibility alias for existing data-audit scripts. */
export const CITATION_RE = STRUCTURED_CITATION_RE;

/** Sources that are commercial directories, retailer content, or non-primary blogs. */
export const BLOCKED_SOURCE_RE =
  /\b(?:patsnap|specialchem|boldpurity|ataman(?:\s+chemical)?|dermalogica|healthline|veoli(?:\s+botanica)?|luxejoie|corquimia|chenlang|elchemy|typology|researchgate|sincere\s*skincare|ory\s+skincare|zxchem|gw\s+united|clean\s+formulation|retailer|shop(?:ping)?\s+site|product\s+page)\b/i;

export const SELF_CITATION_RE = /INCI Analyzer curation/i;

export interface ProvenanceQualityInput {
  source?: unknown;
  evidenceGrade?: unknown;
}

export function hasConcreteCitation(source: unknown): boolean {
  return typeof source === 'string' && STRUCTURED_CITATION_RE.test(source);
}

export function containsBlockedSource(source: unknown): boolean {
  return typeof source === 'string' && BLOCKED_SOURCE_RE.test(source);
}

export function isSelfCitation(source: unknown): boolean {
  return typeof source === 'string' && SELF_CITATION_RE.test(source);
}

export function checkProvenanceQuality(key: string, entry: ProvenanceQualityInput): string[] {
  const problems: string[] = [];
  if (isSelfCitation(entry.source)) {
    problems.push(`${key}: source is self-citation (INCI Analyzer curation)`);
  }
  if (containsBlockedSource(entry.source)) {
    problems.push(`${key}: source contains a blocked blog, retailer, or commercial-directory reference`);
  }
  if (entry.evidenceGrade === 'A' && !hasConcreteCitation(entry.source)) {
    problems.push(`${key}: evidenceGrade 'A' requires a structured citation ID (PMID/PMC/DOI/CELEX/SCCS/NBK)`);
  }
  return problems;
}

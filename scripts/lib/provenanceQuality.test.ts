import { describe, it, expect } from 'vitest';
import { checkProvenanceQuality, hasConcreteCitation, isSelfCitation } from './provenanceQuality';

describe('provenanceQuality — инварианты достоверности источника (data-quality gate)', () => {
  describe('isSelfCitation', () => {
    it('ловит «INCI Analyzer curation» в любом регистре', () => {
      expect(isSelfCitation('INCI Analyzer curation (INCI function)')).toBe(true);
      expect(isSelfCitation('inci analyzer curation')).toBe(true);
    });
    it('реальный источник — не self-citation', () => {
      expect(isSelfCitation('CIR Final Report on Benzyl Benzoate')).toBe(false);
      expect(isSelfCitation(undefined)).toBe(false);
    });
  });

  describe('hasConcreteCitation', () => {
    it('распознаёт PMC/DOI/PubMed/CIR/SCCS/CosIng/IARC/Reg/http', () => {
      expect(hasConcreteCitation('PMC9618501')).toBe(true);
      expect(hasConcreteCitation('doi 10.1177/1091581820958692')).toBe(true);
      expect(hasConcreteCitation('PubMed 24894548')).toBe(true);
      expect(hasConcreteCitation('CIR Safety Assessment')).toBe(true);
      expect(hasConcreteCitation('SCCS opinion 2023')).toBe(true);
      expect(hasConcreteCitation('EU CosIng Annex IV')).toBe(true);
      expect(hasConcreteCitation('IARC Group 1')).toBe(true);
      expect(hasConcreteCitation('EU Reg. 1223/2009 Annex III')).toBe(true);
      expect(hasConcreteCitation('https://example.org/study')).toBe(true);
    });
    it('описательный текст — НЕ конкретная ссылка', () => {
      expect(hasConcreteCitation('botanical literature')).toBe(false);
      expect(hasConcreteCitation('dermatology studies')).toBe(false);
      expect(hasConcreteCitation(undefined)).toBe(false);
    });
  });

  describe('checkProvenanceQuality', () => {
    it('self-citation → нарушение (любой grade)', () => {
      const p = checkProvenanceQuality('x', { source: 'INCI Analyzer curation (X)', evidenceGrade: 'B' });
      expect(p).toHaveLength(1);
      expect(p[0]).toMatch(/self-citation/);
    });

    it("grade 'A' без конкретной ссылки → нарушение", () => {
      const p = checkProvenanceQuality('retinal', { source: 'dermatology RCTs', evidenceGrade: 'A' });
      expect(p).toHaveLength(1);
      expect(p[0]).toMatch(/evidenceGrade 'A'/);
    });

    it("grade 'A' с PMC/CIR/SCCS/Reg → OK", () => {
      expect(checkProvenanceQuality('retinal', { source: 'PMC9618501; PMC12928007', evidenceGrade: 'A' })).toHaveLength(0);
      expect(checkProvenanceQuality('x', { source: 'CIR Safety Assessment', evidenceGrade: 'A' })).toHaveLength(0);
      expect(checkProvenanceQuality('x', { source: 'EU Reg. 1223/2009 Annex III', evidenceGrade: 'A' })).toHaveLength(0);
    });

    it('grade B/C с описательным источником → допустимо (не нарушение)', () => {
      expect(checkProvenanceQuality('oil', { source: 'botanical literature', evidenceGrade: 'B' })).toHaveLength(0);
      expect(checkProvenanceQuality('x', { source: 'dermatology studies', evidenceGrade: 'C' })).toHaveLength(0);
    });

    it('self-citation + grade A без ссылки → два нарушения', () => {
      const p = checkProvenanceQuality('x', { source: 'INCI Analyzer curation', evidenceGrade: 'A' });
      expect(p).toHaveLength(2);
    });

    it("grade 'A' без source → нарушение; B без source → нет (presence проверяет валидатор отдельно)", () => {
      expect(checkProvenanceQuality('x', { evidenceGrade: 'A' })).toHaveLength(1);
      expect(checkProvenanceQuality('x', { evidenceGrade: 'B' })).toHaveLength(0);
    });
  });
});

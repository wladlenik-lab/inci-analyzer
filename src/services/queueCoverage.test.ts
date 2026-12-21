import { describe, expect, it } from 'vitest';
import compiled from '../data/cosing-compiled.json';
import knowledge from '../data/ingredient-knowledge.json';
import { decodeAll, type CompactEntry, type KnowledgeOverlayEntry } from './cosingDecode';
import { initializeIngredientsCache, resolveIngredients } from './cosingResolver';
import { normalizeIngredientName } from '../data/ingestRegistry';
import { findUvFilter } from '../data/uvRegistry';

/**
 * Гейт очереди верификации (23.10.2026, дополнен 24.10.2026).
 *
 * Очередь в админке накопила 45 строк, из которых реальной работы было 0:
 * все имена уже резолвились с экспертными данными, но строки никто не убирал.
 * Чтобы это не повторилось, здесь зафиксирован ровно тот список, который был
 * закрыт: каждое имя обязано оставаться expert, а курируемые записи — иметь
 * описание на двух языках, источник, оценку достоверности и дату проверки.
 *
 * 24.10.2026 добавлены 11 имён, у которых курируемой записи не было вовсе
 * (какао, гидрозоль чайного дерева, клевер, кокос, ламинария, артишок,
 * тростник, рисовая вода, цвет персика, зародыш и масло отрубей риса):
 * это были не «закрытые, но не убранные» строки, а настоящая работа.
 *
 * Если запись потеряется при правке ingredient-knowledge.json, тест упадёт
 * ровно на её имени — очередь снова начнёт показывать «работу», которой нет.
 */
const CLOSED_QUEUE = [
  'camellia sinensis leaf water',
  'poly c10-30 alkyl acrylate',
  'polyglyceryl-3 distearate',
  'rice amino acids',
  'polyether-1',
  'rice sh-oligopeptide-1',
  "2,4,6-trianilino-(p-carbo-2'-ethylhexyl-1'-oxy)-1,3,5-triazine",
  'dextrin',
  'vaccinium myrtillus fruit extract',
  'moringa oleifera seed extract',
  'agar',
  'chondrus crispus powder',
  'nicotinamide adenine dinucleotide',
  'dipeptide-15',
  '2-phenoxyethanol',
  'lactobacillus',
  'tannic acid',
  'potassium benzoate',
  'polyquaternium-67',
  'saccharide hydrolysate',
  'sea water',
  'sodium acetate',
  'phosphatidylcholine',
  'vinyl dimethicone',
  'c12-20 alkyl glucoside',
  'coptis japonica root extract',
  'centella asiatica leaf water',
  'potassium cocoyl glycinate',
  'bacillus',
  'monascus',
  'aspergillus ferment',
  'saccharomyces',
  'betaine salicylate',
  'candida bombicola',
  'artemisia princeps leaf extract',
  'yeast ferment extract',
  'sodium hyaluronate dimethylsilanol',
  'chamaecyparis obtusa leaf extract',
  'eclipta prostrata extract',
  'coccinia indica fruit extract',
  'diethoxyethyl succinate',
  'camellia sinensis seed oil',
  'dimethylsilanol hyaluronate',
  'gellan gum',
  'sucrose palmitate',
  'theobroma cacao extract',
  'melaleuca alternifolia leaf water',
  'trifolium pratense flower extract',
  'cocos nucifera fruit extract',
  'macrocystis pyrifera extract',
  'cynara scolymus leaf extract',
  'saccharum officinarum extract',
  'oryza sativa seed water',
  'prunus persica flower extract',
  'oryza sativa germ extract',
  'oryza sativa bran oil',
];

const overlay = knowledge as Record<
  string,
  KnowledgeOverlayEntry & { descriptionRu?: string; descriptionEn?: string }
>;
const entries = decodeAll(compiled as unknown as CompactEntry[], overlay);

/**
 * Индекс строится тем же способом, что и в приложении (initializeIngredientsCache):
 * ключ — полное имя в нижнем регистре + алиасы. Складывать записи в Map по
 * normalizeIngredientName нельзя: он режет имя на «/», и все ферментные комбо
 * «BACILLUS/…» схлопываются в ключ «bacillus», затирая настоящую запись.
 */
initializeIngredientsCache(entries);
const resolved = resolveIngredients(CLOSED_QUEUE);
const entryFor = (name: string) => resolved.get(name.trim().toLowerCase());

describe('очередь верификации: закрытые имена остаются экспертными', () => {
  it('список не потерял строки очереди', () => {
    expect(CLOSED_QUEUE).toHaveLength(56);
  });

  it.each(CLOSED_QUEUE)('%s → evidenceTier expert', (name) => {
    const entry = entryFor(name);
    expect(entry, `не резолвится: ${name}`).toBeDefined();
    expect(entry?.evidenceTier).toBe('expert');
  });

  it.each(CLOSED_QUEUE)('%s → карточка с описанием, источником и оценкой', (name) => {
    // Ключ оверлея — каноническое имя записи: алиас из состава
    // («2-phenoxyethanol») или длинное химическое имя UV-фильтра не совпадают
    // с ключом очереди, но карточка обязана иметь провенанс.
    const entry = entryFor(name)!;
    const record = [normalizeIngredientName(name), normalizeIngredientName(entry.name)]
      .map((key) => overlay[key])
      .find(Boolean);
    const uvProfile = findUvFilter(name) ?? findUvFilter(entry.name);
    if (!record && uvProfile) {
      expect(entry.category).toBe('uv_filter');
      expect(entry.casNumbers?.length, 'нет CAS из Annex VI').toBeGreaterThan(0);
      expect(uvProfile.euMaximumConcentration, 'нет предела Annex VI').toBeTruthy();
      return;
    }
    expect(record, 'нет курируемой записи').toBeDefined();
    expect(record!.descriptionRu?.trim().length, 'нет descriptionRu').toBeGreaterThan(20);
    expect(record!.descriptionEn?.trim().length, 'нет descriptionEn').toBeGreaterThan(20);
    expect(record!.source?.trim().length, 'нет source').toBeGreaterThan(10);
    expect(['A', 'B', 'C']).toContain(record!.evidenceGrade);
    expect(record!.lastReviewed).toMatch(/^\d{4}-\d{2}$/);
  });

  it('2-phenoxyethanol — полный консервант, а не пустая копия строки Annex V', () => {
    const entry = resolved.get('2-phenoxyethanol');
    expect(entry?.name.toLowerCase()).toBe('phenoxyethanol');
    expect(entry?.category).toBe('preservative');
    expect(entry?.functions).toContain('preservative');
  });
});

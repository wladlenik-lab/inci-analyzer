/**
 * Scalp Dose Registry — курируемый источник «высоких доз» для кожи головы/волос.
 *
 * Зеркало `irritantDoseRegistry.ts` (для лица), но для трихологических активов.
 * Раньше `highDoseService` полностью пропускал волосяные категории, поэтому
 * кетоконазол/цинк-пиритион/сульфид селена в высокой дозе не предупреждались.
 *
 * Принцип тот же: перечислены ТОЛЬКО реактивные активы, где genuinely высокая
 * доза способна вызвать реакцию, с явным проверенным порогом и текстом реакции.
 * Успокаивающие/кондиционирующие компоненты сюда не входят.
 */

import { normalizeIngredientName } from './ingestRegistry';
import type { IrritantDoseEntry } from './irritantDoseRegistry';

export const SCALP_DOSE_REGISTRY: IrritantDoseEntry[] = [
  {
    // 2% — стандартная OTC-доза; выше обычно рецептурные концентрации.
    name: 'Ketoconazole',
    match: ['ketoconazole'],
    cautionPct: 2,
    hardCeilingPct: 4,
    severity: 'warning',
    reactionRu: 'высокая доза может вызывать сухость, зуд и раздражение кожи головы',
    reactionEn: 'a high dose can cause scalp dryness, itching and irritation',
    rinseOffReduced: true,
  },
  {
    name: 'Zinc Pyrithione',
    match: ['zinc pyrithione', 'pyrithione zinc'],
    cautionPct: 1.5,
    hardCeilingPct: 3,
    severity: 'info',
    reactionRu: 'при высокой дозе возможно раздражение и сухость кожи головы',
    reactionEn: 'a high dose may cause scalp irritation and dryness',
    rinseOffReduced: true,
  },
  {
    name: 'Piroctone Olamine',
    match: ['piroctone olamine'],
    cautionPct: 1,
    severity: 'info',
    reactionRu: 'доза выше типичного рабочего диапазона, возможно раздражение',
    reactionEn: 'a dose above the typical working range, possible irritation',
    rinseOffReduced: true,
  },
  {
    name: 'Selenium Sulfide',
    match: ['selenium sulfide', 'selenium sulphide'],
    cautionPct: 2.5,
    hardCeilingPct: 3,
    severity: 'warning',
    reactionRu: 'высокая доза может раздражать кожу головы и обесцвечивать окрашенные волосы',
    reactionEn: 'a high dose can irritate the scalp and discolour dyed hair',
    rinseOffReduced: true,
  },
  {
    // Кератолитики на коже головы:Leave-on выше 3% уже агрессивно.
    name: 'Salicylic Acid',
    match: ['salicylic acid'],
    cautionPct: 3,
    hardCeilingPct: 6,
    severity: 'warning',
    reactionRu: 'высокая доза может пересушивать и раздражать кожу головы',
    reactionEn: 'a high dose can over-dry and irritate the scalp',
    rinseOffReduced: true,
  },
  {
    name: 'Benzoyl Peroxide',
    match: ['benzoyl peroxide'],
    cautionPct: 5,
    hardCeilingPct: 10,
    severity: 'warning',
    reactionRu: 'сухость и раздражение кожи головы; обесцвечивает волосы и ткани',
    reactionEn: 'scalp dryness and irritation; bleaches hair and fabrics',
    rinseOffReduced: true,
  },
  {
    name: 'Glycolic Acid',
    match: ['glycolic acid'],
    cautionPct: 10,
    hardCeilingPct: 20,
    severity: 'info',
    reactionRu: 'высокая доза может вызывать жжение и шелушение кожи головы',
    reactionEn: 'a high dose may cause scalp stinging and flaking',
    rinseOffReduced: true,
  },
];

/**
 * Найти скальп-dose запись для ингредиента, или undefined, если ингредиент не
 * является курируемым реактивным активом для кожи головы.
 */
export function findScalpDoseEntry(rawName: string): IrritantDoseEntry | undefined {
  const name = normalizeIngredientName(rawName);
  if (!name) return undefined;

  return SCALP_DOSE_REGISTRY.find((entry) => {
    const matches = entry.match.some((token) => name.includes(token));
    if (!matches) return false;
    if (entry.exclude?.some((token) => name.includes(token))) return false;
    return true;
  });
}

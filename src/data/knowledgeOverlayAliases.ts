/** Explicit common-name aliases for canonical knowledge entries. */
export const KNOWLEDGE_OVERLAY_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  'ascorbic acid': 'l-ascorbic acid',
  'mineral oil': 'paraffinum liquidum',
  'argan oil': 'argania spinosa kernel oil',
  'alpha arbutin': 'alpha-arbutin',
  oxybenzone: 'benzophenone-3',
  'vitamin c': 'l-ascorbic acid',
  'coconut oil': 'cocos nucifera oil',
  'jojoba oil': 'simmondsia chinensis seed oil',
  'sunflower oil': 'helianthus annuus seed oil',
  'rosehip oil': 'rosa canina fruit oil',
  'apricot kernel oil': 'prunus armeniaca kernel oil',
  'olive oil': 'olea europaea fruit oil',
  'almond oil': 'prunus amygdalus dulcis oil',
  'grapeseed oil': 'vitis vinifera seed oil',
  'marula oil': 'sclerocarya birrea seed oil',
  'castor oil': 'ricinus communis seed oil',
  'borage oil': 'borago officinalis seed oil',
  'evening primrose oil': 'oenothera biennis oil',
  'shea butter': 'butyrospermum parkii butter',
});

export function canonicalKnowledgeKey(name: string): string {
  const key = name.trim().toLowerCase();
  return KNOWLEDGE_OVERLAY_ALIASES[key] ?? key;
}

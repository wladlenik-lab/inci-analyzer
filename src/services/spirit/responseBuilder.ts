/**
 * Response Builder for Spirit AI Expert System.
 *
 * Generates formatted markdown responses based on intent + entities + context.
 * Each intent type has a dedicated response formatter.
 */

import { IntentResult, IntentType } from './intentClassifier';
import { ExtractedEntities } from './entityExtractor';
import {
  EnrichedIngredient,
  getEnrichedIngredient,
  getEnrichedIngredients,
  KnowledgeConflict,
  KnowledgeSynergy,
} from './knowledgeOverlay';

// ─── Context types ─────────────────────────────────────────────────────────────

export interface ResponseContext {
  cosmeticBag?: Array<{ name?: string; ingredients?: string[] }>;
  profile?: {
    skinType?: string;
    concerns?: string[];
    isPregnant?: boolean;
    isSensitive?: boolean;
  };
  seasonalNotes?: string[];
}

// ─── Main entry ────────────────────────────────────────────────────────────────

export async function buildResponse(
  intent: IntentResult,
  entities: ExtractedEntities,
  context: ResponseContext,
): Promise<string> {
  // Handle compound questions: primary + secondary
  if (intent.isCompound && intent.secondaryIntent) {
    const primary = await buildForIntent(intent.intent, entities, context);
    const secondary = await buildForIntent(intent.secondaryIntent, entities, context);
    return `${primary}\n\n---\n\n${secondary}`;
  }

  return buildForIntent(intent.intent, entities, context);
}

async function buildForIntent(
  intent: IntentType,
  entities: ExtractedEntities,
  context: ResponseContext,
): Promise<string> {
  switch (intent) {
    case 'INGREDIENT_INFO':
      return buildIngredientInfo(entities, context);
    case 'INGREDIENT_SAFETY':
      return buildIngredientSafety(entities, context);
    case 'INGREDIENT_CONCENTRATION':
      return buildIngredientConcentration(entities, context);
    case 'INGREDIENT_COMPARE':
      return buildIngredientCompare(entities, context);
    case 'INGREDIENT_COMBINE':
      return buildIngredientCombine(entities, context);
    case 'USAGE_TIMING':
      return buildUsageTiming(entities);
    case 'ROUTINE_ANALYSIS':
      return buildRoutineAnalysis(entities, context);
    case 'CATEGORY_SEARCH':
      return buildCategorySearch(entities, context);
    case 'SEASONAL_ADVICE':
      return buildSeasonalAdvice(context);
    case 'GENERAL_SKINCARE':
      return buildGeneralSkincare(entities, context);
    case 'HELP':
      return buildHelp();
    default:
      return buildHelp();
  }
}

// ─── INGREDIENT_INFO ───────────────────────────────────────────────────────────

async function buildIngredientInfo(
  entities: ExtractedEntities,
  context: ResponseContext = {},
): Promise<string> {
  const ingredients = await getEnrichedFromEntities(entities);

  if (ingredients.length === 0) {
    return buildSmartFallback(entities, context);
  }

  const parts = ingredients.map(ing => formatIngredientCard(ing, 'full'));
  return parts.join('\n\n---\n\n');
}

function formatIngredientCard(ing: EnrichedIngredient, mode: 'full' | 'safety' | 'concentration'): string {
  const lines: string[] = [];

  // Header
  const categoryRu = CATEGORY_LABELS_RU[ing.category] ?? humanizeLabel(ing.category);
  const ratingEmoji = RATING_EMOJI[ing.rating] ?? '';
  lines.push(`**${ing.name}** — ${categoryRu} ${ratingEmoji}`);
  lines.push('');

  // Description
  if (ing.description) {
    lines.push(ing.description);
    lines.push('');
  }

  // Functions
  if (ing.functions.length > 0) {
    const funcLabels = ing.functions.map(f => FUNCTION_LABELS_RU[f] ?? humanizeLabel(f)).join(', ');
    lines.push(`**Функции:** ${funcLabels}`);
  }

  // Concentration (always in 'full' and 'concentration' modes)
  if (mode !== 'safety' && ing.workingConcentrations) {
    const wc = ing.workingConcentrations;
    const concParts: string[] = [];
    if (wc.min != null) concParts.push(`от ${wc.min}%`);
    if (wc.max != null) concParts.push(`до ${wc.max}%`);
    if (wc.typical) concParts.push(`(обычно ${wc.typical})`);
    lines.push(`**Рабочая концентрация:** ${concParts.join(' ')}`);
  }

  // Usage timing
  if (ing.usageTiming) {
    lines.push(`**Когда наносить:** ${ing.usageTiming}`);
  }

  // Safety info (always in 'full' and 'safety' modes)
  if (mode !== 'concentration') {
    const safetyParts: string[] = [];
    if (ing.pregnancySafe === true) safetyParts.push('Безопасен при беременности');
    else if (ing.pregnancySafe === false) safetyParts.push('**Не** безопасен при беременности');
    if (ing.comedogenic != null && ing.comedogenic > 2) {
      safetyParts.push(`Комедогенность: ${ing.comedogenic}/5`);
    }
    if (ing.comedogenic != null && ing.comedogenic <= 1) {
      safetyParts.push('Не комедогенен');
    }
    if (safetyParts.length > 0) {
      lines.push(`**Безопасность:** ${safetyParts.join(' • ')}`);
    }
  }

  // Best for
  if (ing.bestFor.length > 0) {
    lines.push(`**Подходит для:** ${ing.bestFor.map(c => CONCERN_LABELS_RU[c] ?? humanizeLabel(c)).join(', ')}`);
  }

  // Avoid if
  if (ing.avoidIf.length > 0) {
    lines.push(`**Избегать при:** ${ing.avoidIf.map(c => CONCERN_LABELS_RU[c] ?? humanizeLabel(c)).join(', ')}`);
  }

  // Conflicts
  if (ing.conflicts.length > 0 && mode !== 'concentration') {
    lines.push('');
    lines.push('**Конфликты:**');
    for (const c of ing.conflicts) {
      const sevIcon = c.severity === 'high' ? '🔴' : c.severity === 'medium' ? '🟡' : '🟢';
      lines.push(`- ${sevIcon} ${c.with}: ${c.reason}`);
    }
  }

  // Synergies
  if (ing.synergies.length > 0) {
    lines.push('');
    lines.push('**Синергии:**');
    for (const s of ing.synergies) {
      lines.push(`- ✨ ${s.with}: ${s.reason}`);
    }
  }

  // Alternatives
  if (ing.overlay?.alternatives && ing.overlay.alternatives.length > 0) {
    lines.push('');
    lines.push(`**Альтернативы:** ${ing.overlay.alternatives.join(', ')}`);
  }

  // Fun fact
  if (mode === 'full' && ing.overlay?.funFactRu) {
    lines.push('');
    lines.push(`💡 *${ing.overlay.funFactRu}*`);
  }

  return lines.join('\n');
}

// ─── INGREDIENT_SAFETY ─────────────────────────────────────────────────────────

async function buildIngredientSafety(
  entities: ExtractedEntities,
  context: ResponseContext,
): Promise<string> {
  const ingredients = await getEnrichedFromEntities(entities);
  if (ingredients.length === 0) return buildSmartFallback(entities, context);

  const parts = ingredients.map(ing => {
    const lines: string[] = [];
    lines.push(formatIngredientCard(ing, 'safety'));

    // Personalised warnings based on profile
    if (context.profile) {
      const warnings: string[] = [];
      if (context.profile.isPregnant && ing.pregnancySafe === false) {
        warnings.push(`⚠️ **${ing.name} не рекомендуется при беременности.**`);
        if (ing.overlay?.alternatives?.length) {
          warnings.push(`Безопасные альтернативы: ${ing.overlay.alternatives.join(', ')}`);
        }
      }
      if (context.profile.isSensitive && ing.comedogenic != null && ing.comedogenic >= 3) {
        warnings.push(`⚠️ Высокая комедогенность (${ing.comedogenic}/5) — может забивать поры.`);
      }
      if (warnings.length > 0) {
        lines.push('');
        lines.push(warnings.join('\n'));
      }
    }

    return lines.join('\n');
  });

  return parts.join('\n\n---\n\n');
}

// ─── INGREDIENT_CONCENTRATION ──────────────────────────────────────────────────

async function buildIngredientConcentration(
  entities: ExtractedEntities,
  context: ResponseContext = {},
): Promise<string> {
  const ingredients = await getEnrichedFromEntities(entities);
  if (ingredients.length === 0) return buildSmartFallback(entities, context);

  const parts = ingredients.map(ing => formatIngredientCard(ing, 'concentration'));
  return parts.join('\n\n---\n\n');
}

// ─── INGREDIENT_COMPARE ────────────────────────────────────────────────────────

async function buildIngredientCompare(
  entities: ExtractedEntities,
  context: ResponseContext = {},
): Promise<string> {
  const ingredients = await getEnrichedFromEntities(entities);

  if (ingredients.length < 2) {
    if (ingredients.length === 1) {
      return `Для сравнения укажите два ингредиента. Например: *«ретинол и ниацинамид»*.\n\n---\n\n${formatIngredientCard(ingredients[0], 'full')}`;
    }
    // "что лучше для увлажнения" and similar — route to topical advice instead of a dead end
    return buildSmartFallback(entities, context);
  }

  const [a, b] = ingredients;

  const lines: string[] = [];
  lines.push(`**${a.name} vs ${b.name}**\n`);

  // Comparison table
  lines.push('| | ' + a.name + ' | ' + b.name + ' |');
  lines.push('|--|--------|--------|');
  lines.push(`| Категория | ${CATEGORY_LABELS_RU[a.category] ?? humanizeLabel(a.category)} | ${CATEGORY_LABELS_RU[b.category] ?? humanizeLabel(b.category)} |`);
  lines.push(`| Рейтинг | ${RATING_EMOJI[a.rating] ?? ''} ${a.rating} | ${RATING_EMOJI[b.rating] ?? ''} ${b.rating} |`);
  lines.push(`| Функции | ${a.functions.slice(0, 3).map(f => FUNCTION_LABELS_RU[f] ?? humanizeLabel(f)).join(', ')} | ${b.functions.slice(0, 3).map(f => FUNCTION_LABELS_RU[f] ?? humanizeLabel(f)).join(', ')} |`);

  if (a.workingConcentrations || b.workingConcentrations) {
    const aConc = a.workingConcentrations?.typical ?? '—';
    const bConc = b.workingConcentrations?.typical ?? '—';
    lines.push(`| Концентрация | ${aConc} | ${bConc} |`);
  }

  lines.push(`| Беременность | ${a.pregnancySafe === true ? 'Безопасен' : a.pregnancySafe === false ? 'Нет' : '?'} | ${b.pregnancySafe === true ? 'Безопасен' : b.pregnancySafe === false ? 'Нет' : '?'} |`);

  if (a.comedogenic != null || b.comedogenic != null) {
    lines.push(`| Комедогенность | ${a.comedogenic ?? '?'} / 5 | ${b.comedogenic ?? '?'} / 5 |`);
  }

  // Cross-conflict check
  lines.push('');
  const aConflictsWithB = a.conflicts.some(c =>
    b.name.toLowerCase().includes(c.with.toLowerCase()) ||
    c.with.toLowerCase().includes(b.name.toLowerCase()),
  );
  const bConflictsWithA = b.conflicts.some(c =>
    a.name.toLowerCase().includes(c.with.toLowerCase()) ||
    c.with.toLowerCase().includes(a.name.toLowerCase()),
  );

  if (aConflictsWithB || bConflictsWithA) {
    const conflict = a.conflicts.find(c =>
      b.name.toLowerCase().includes(c.with.toLowerCase()) ||
      c.with.toLowerCase().includes(b.name.toLowerCase()),
    ) ?? b.conflicts.find(c =>
      a.name.toLowerCase().includes(c.with.toLowerCase()) ||
      c.with.toLowerCase().includes(a.name.toLowerCase()),
    );
    if (conflict) {
      lines.push(`⚠️ **Конфликт:** ${conflict.reason}`);
    }
  } else {
    lines.push(`✅ Прямых конфликтов не обнаружено.`);
  }

  // Summary
  lines.push('');
  const aFuncs = new Set(a.functions);
  const bFuncs = new Set(b.functions);
  const commonFuncs = [...aFuncs].filter(f => bFuncs.has(f));
  if (commonFuncs.length > 0) {
    lines.push(`Общие функции: ${commonFuncs.map(f => FUNCTION_LABELS_RU[f] ?? humanizeLabel(f)).join(', ')}`);
  }

  return lines.join('\n');
}

// ─── INGREDIENT_COMBINE ────────────────────────────────────────────────────────

async function buildIngredientCombine(
  entities: ExtractedEntities,
  context: ResponseContext = {},
): Promise<string> {
  const ingredients = await getEnrichedFromEntities(entities);

  if (ingredients.length < 2) {
    if (ingredients.length === 1) {
      const ing = ingredients[0];
      const lines: string[] = [];
      lines.push(`**${ing.name} — совместимость**\n`);
      if (ing.conflicts.length > 0) {
        lines.push('⚠️ **Избегайте сочетания с:**');
        for (const c of ing.conflicts) {
          const sev = c.severity === 'high' ? '🔴' : c.severity === 'medium' ? '🟡' : '🟢';
          lines.push(`- ${sev} ${c.with}: ${c.reason}`);
        }
      } else {
        lines.push('✅ Нет известных конфликтов — можно сочетать с большинством ингредиентов.');
      }
      if (ing.synergies.length > 0) {
        lines.push('\n✨ **Лучшие сочетания:**');
        for (const s of ing.synergies) {
          lines.push(`- ${s.with}: ${s.reason}`);
        }
      }
      return lines.join('\n');
    }
    return buildSmartFallback(entities, context);
  }

  const [a, b] = ingredients;
  const lines: string[] = [];
  lines.push(`**Совместимость: ${a.name} + ${b.name}**\n`);

  // Check conflicts
  const aConflictsWithB = a.conflicts.find(c =>
    b.name.toLowerCase().includes(c.with.toLowerCase()) ||
    c.with.toLowerCase().includes(b.name.toLowerCase()),
  );
  const bConflictsWithA = b.conflicts.find(c =>
    a.name.toLowerCase().includes(c.with.toLowerCase()) ||
    c.with.toLowerCase().includes(a.name.toLowerCase()),
  );

  // Check synergies
  const aSynergizesWithB = a.synergies.find(s =>
    b.name.toLowerCase().includes(s.with.toLowerCase()) ||
    s.with.toLowerCase().includes(b.name.toLowerCase()),
  );
  const bSynergizesWithA = b.synergies.find(s =>
    a.name.toLowerCase().includes(s.with.toLowerCase()) ||
    s.with.toLowerCase().includes(a.name.toLowerCase()),
  );

  if (aSynergizesWithB || bSynergizesWithA) {
    const syn = aSynergizesWithB ?? bSynergizesWithA;
    lines.push(`✅ **Отличное сочетание!**`);
    lines.push(`✨ ${syn!.reason}`);
  } else if (aConflictsWithB || bConflictsWithA) {
    const conflict = aConflictsWithB ?? bConflictsWithA;
    const sev = conflict!.severity === 'high' ? '🔴' : conflict!.severity === 'medium' ? '🟡' : '🟢';
    lines.push(`⚠️ **Не рекомендуется сочетать:**`);
    lines.push(`${sev} ${conflict!.reason}`);
    if (conflict!.severity === 'high') {
      lines.push('\n**Не используйте вместе!** Это может привести к раздражению или инактивации активов.');
    } else if (conflict!.severity === 'medium') {
      lines.push('\n💡 **Рекомендация:** Используйте в разное время суток или через день.');
    }
  } else {
    lines.push(`✅ **Можно сочетать.** Прямых конфликтов не обнаружено.`);
  }

  // Show individual timing
  if (a.usageTiming || b.usageTiming) {
    lines.push('\n**Когда наносить:**');
    if (a.usageTiming) lines.push(`- ${a.name}: ${a.usageTiming}`);
    if (b.usageTiming) lines.push(`- ${b.name}: ${b.usageTiming}`);
  }

  return lines.join('\n');
}

// ─── USAGE_TIMING ──────────────────────────────────────────────────────────────

async function buildUsageTiming(entities: ExtractedEntities): Promise<string> {
  const ingredients = await getEnrichedFromEntities(entities);

  if (ingredients.length === 0) {
    // No specific ingredient found — give general routine order guide
    return [
      '**Порядок нанесения продуктов (от лёгкого к тяжёлому):**\n',
      '🌅 **Утро:**',
      '1. Очищение (мягкий гель/пенка)',
      '2. Тонер',
      '3. Сыворотка (витамин C, ниацинамид)',
      '4. Увлажняющий крем',
      '5. SPF (обязательно!)',
      '',
      '🌙 **Вечер:**',
      '1. Демакияж (гидрофильное масло/мицеллярка)',
      '2. Очищение',
      '3. Тонер',
      '4. Активы (ретинол, AHA/BHA, пептиды)',
      '5. Увлажняющий крем/масло',
      '',
      '💡 *Правило: от самой жидкой текстуры к самой густой.*',
    ].join('\n');
  }

  const parts = ingredients.map(ing => {
    const lines: string[] = [];
    lines.push(`**${ing.name} — когда наносить**\n`);
    if (ing.usageTiming) {
      lines.push(`⏰ ${ing.usageTiming}`);
    } else {
      lines.push('Нет специфических рекомендаций по времени.');
    }
    if (ing.conflicts.length > 0) {
      lines.push('\n⚠️ **Не сочетайте с:**');
      for (const c of ing.conflicts) {
        lines.push(`- ${c.with}: ${c.reason}`);
      }
    }
    return lines.join('\n');
  });

  return parts.join('\n\n---\n\n');
}

// ─── ROUTINE_ANALYSIS ──────────────────────────────────────────────────────────

async function buildRoutineAnalysis(
  _entities: ExtractedEntities,
  context: ResponseContext,
): Promise<string> {
  const bag = context.cosmeticBag;
  if (!bag || bag.length === 0) {
    return 'В вашей косметичке пока нет продуктов. Добавьте продукты через анализ фото или ручной ввод — и я смогу проанализировать вашу рутину!';
  }

  const lines: string[] = [];
  lines.push(`**Анализ вашей рутины** (${bag.length} продуктов)\n`);

  // List products
  for (const product of bag) {
    lines.push(`• ${product.name ?? 'Без названия'} (${product.ingredients?.length ?? 0} ингредиентов)`);
  }

  // Collect all ingredients from all products
  const allIngredientNames = bag.flatMap(p => p.ingredients ?? []);
  const enriched = await getEnrichedIngredients(allIngredientNames);

  // Find cross-product conflicts
  if (enriched.length > 0) {
    const conflicts: string[] = [];
    for (const ing of enriched) {
      for (const conflict of ing.conflicts) {
        // Check if the conflicting ingredient is in another product
        for (const other of enriched) {
          if (other.name === ing.name) continue;
          const match =
            other.name.toLowerCase().includes(conflict.with.toLowerCase()) ||
            conflict.with.toLowerCase().includes(other.name.toLowerCase());
          if (match) {
            conflicts.push(`⚠️ **${ing.name}** + **${other.name}**: ${conflict.reason}`);
          }
        }
      }
    }

    // Deduplicate
    const uniqueConflicts = [...new Set(conflicts)];
    if (uniqueConflicts.length > 0) {
      lines.push('\n**Обнаруженные конфликты:**');
      lines.push(...uniqueConflicts.slice(0, 5));
    } else {
      lines.push('\n✅ Конфликтов между продуктами не обнаружено.');
    }

    // Summary stats
    const goodCount = enriched.filter(i => i.rating === 'good').length;
    const badCount = enriched.filter(i => i.rating === 'bad').length;
    const warnCount = enriched.filter(i => i.rating === 'warning').length;
    lines.push(`\n**Сводка:** ${goodCount} хороших, ${warnCount} спорных, ${badCount} проблемных ингредиентов`);

    // Pregnancy warning
    if (context.profile?.isPregnant) {
      const unsafe = enriched.filter(i => i.pregnancySafe === false);
      if (unsafe.length > 0) {
        lines.push(`\n⚠️ **При беременности не рекомендуется:** ${unsafe.map(i => i.name).join(', ')}`);
      }
    }
  }

  return lines.join('\n');
}

// ─── CATEGORY_SEARCH ───────────────────────────────────────────────────────────

async function buildCategorySearch(
  entities: ExtractedEntities,
  context: ResponseContext = {},
): Promise<string> {
  // If user mentioned a concern, give concrete ingredient recommendations
  if (entities.concerns.length > 0) {
    return buildGeneralSkincare(entities, context);
  }

  // If user mentioned a product type, explain what to look for
  if (entities.productTypes.length > 0) {
    return buildProductTypeAdvice(entities.productTypes[0]);
  }

  return 'Что ищем? Уточните:\n- Название ингредиента (напр. *«ретинол»*)\n- Тип проблемы (напр. *«акне»*, *«морщины»*)\n- Категорию (напр. *«антиоксиданты»*, *«UV фильтры»*)';
}

// ─── SEASONAL_ADVICE ───────────────────────────────────────────────────────────

function buildSeasonalAdvice(context: ResponseContext): string {
  const month = new Date().getMonth();
  let season: string;
  let tips: string[];

  if (month >= 11 || month <= 1) {
    season = 'зима';
    tips = [
      'Усильте увлажнение — сухой воздух в помещениях обезвоживает кожу',
      'Используйте окклюзивы (вазелин, сквалан) для защиты барьера',
      'Не забывайте SPF даже зимой — UVA проникает через облака',
      'Добавьте сыворотку с витамином C для борьбы с тусклостью',
      'Ретинол зимой можно использовать активнее — меньше UV-риска',
    ];
  } else if (month >= 2 && month <= 4) {
    season = 'весна';
    tips = [
      'Начинайте усиливать SPF-защиту — солнце становится активнее',
      'Введите антиоксиданты (витамин C, ресвератрол) для защиты от фотостарения',
      'Лёгкие пилинги (AHA 5-10%) помогут обновить кожу после зимы',
      'Переходите на более лёгкие текстуры — тяжёлые кремы могут быть лишними',
    ];
  } else if (month >= 5 && month <= 7) {
    season = 'лето';
    tips = [
      'SPF 30-50 обязателен, обновляйте каждые 2 часа на солнце',
      'Избегайте ретинола и сильных кислот — они повышают фоточувствительность',
      'Лёгкие текстуры: гели, сыворотки, мист-спреи',
      'Антиоксиданты утром усиливают защиту от UV (витамин C + E + феруловая кислота)',
      'Увлажняйте гиалуроновой кислотой — она не утяжеляет',
    ];
  } else {
    season = 'осень';
    tips = [
      'Отличное время для введения ретинола и AHA-пилингов',
      'Восстановите барьер после лета: церамиды, холестерин, жирные кислоты',
      'Ниацинамид поможет выровнять тон после летней пигментации',
      'Постепенно переходите на более питательные текстуры',
    ];
  }

  const lines: string[] = [
    `**Сезонные советы (${season})**\n`,
    ...tips.map(t => `• ${t}`),
  ];

  if (context.seasonalNotes && context.seasonalNotes.length > 0) {
    lines.push('\n**Ваши заметки:**');
    lines.push(...context.seasonalNotes.map(n => `• ${n}`));
  }

  return lines.join('\n');
}

// ─── GENERAL_SKINCARE ──────────────────────────────────────────────────────────

function buildGeneralSkincare(entities: ExtractedEntities, context: ResponseContext): string {
  const q = `${entities.rawQuestion ?? ''} ${entities.rawIngredientTerms.join(' ')}`.toLowerCase();
  const concerns = entities.concerns;

  // Pregnancy
  if (/беремен|pregnan|лактац|кормл|гв\b|breastfeed/i.test(q)) {
    return [
      '**Уход во время беременности и ГВ**\n',
      'Безопасны и эффективны:',
      '• **Азелаиновая кислота** — против акне, розацеа и пигментации',
      '• **Ниацинамид** — барьер, себум, тон',
      '• **Гиалуроновая кислота, глицерин, пантенол** — увлажнение',
      '• **Витамин C** — антиоксидант и сияние',
      '• **Минеральный SPF** (zinc oxide, titanium dioxide)',
      '',
      '**Избегайте:** ретиноиды (ретинол, адапален, третиноин), высокие дозы салициловой кислоты, гидрохинон.',
      '',
      '💡 *При сомнениях по конкретному средству спросите меня — например «ретинол при беременности».*',
    ].join('\n');
  }

  // SPF-related
  if (/spf|солнц|sun|защит|загар/i.test(q) || concerns.includes('photodamage')) {
    return [
      '**SPF-защита: что нужно знать**\n',
      '• **SPF 15** блокирует ~93% UVB, **SPF 30** — ~97%, **SPF 50** — ~98%',
      '• UVA-лучи проникают через облака и стекло — SPF нужен ежедневно',
      '• Наносите **за 15-20 минут** до выхода на солнце',
      '• Обновляйте каждые **2 часа** на солнце, после купания или потоотделения',
      '• **Минеральные фильтры** (zinc oxide, titanium dioxide) — для чувствительной кожи',
      '• **Химические фильтры** (avobenzone, octocrylene) — более лёгкие текстуры',
      '• Антиоксиданты (витамин C, E) усиливают защиту от фотостарения',
      '',
      '💡 *SPF — самый эффективный антивозрастной продукт. Ни один ретинол не компенсирует отсутствие солнцезащиты.*',
    ].join('\n');
  }

  // Acne-related
  if (/акне|acne|прыщ|breakout|высыпан/i.test(q) || concerns.includes('acne')) {
    return [
      '**Борьба с акне: стратегия**\n',
      '• **Салициловая кислота (BHA 1-2%)** — очищает поры изнутри',
      '• **Ниацинамид (2-5%)** — контролирует себум, уменьшает воспаление',
      '• **Азелаиновая кислота (10-20%)** — антибактериальная + осветляет пост-акне',
      '• **Бензоилпероксид (2.5%)** — убивает бактерии (но не с ретинолом!)',
      '• **Ретинол/адапален** — предотвращает закупорку пор',
      '',
      '**Избегайте:** кокосовое масло, высокие концентрации масел, тяжёлые окклюзивы на лице',
      '',
      '💡 *Азелаиновая кислота — один из немногих активов, безопасных при беременности.*',
    ].join('\n');
  }

  // Oily / sebum
  if (/жирн|себум|sebum|oily|блеск|лоснит/i.test(q) || concerns.includes('oily')) {
    return [
      '**Уход за жирной кожей**\n',
      '• **Ниацинамид (5%)** — снижает выработку себума и сужает поры',
      '• **Салициловая кислота (BHA 1-2%)** — растворяет себум внутри пор',
      '• **Цинк (Zinc PCA)** — матирует и успокаивает',
      '• **Лёгкое увлажнение** — гель/флюид с гиалуроновой кислотой (не пропускайте!)',
      '• **Матирующий SPF** без жирной плёнки',
      '',
      '**Избегайте:** агрессивного очищения и спирта — они усиливают жирность в ответ.',
      '',
      '💡 *Жирная кожа тоже нуждается в увлажнении — обезвоженность провоцирует ещё больше себума.*',
    ].join('\n');
  }

  // Sensitive / redness
  if (/чувствительн|раздраж|покрасн|sensitive|redness|купероз|розацеа/i.test(q) ||
      concerns.includes('sensitive') || concerns.includes('redness') ||
      concerns.includes('rosacea') || concerns.includes('couperose')) {
    return [
      '**Уход за чувствительной кожей**\n',
      '• **Минимализм** — короткая рутина из мягких средств',
      '• **Успокаивающие:** центелла, пантенол, аллантоин, бета-глюкан',
      '• **Барьер:** церамиды, сквалан, холестерин',
      '• **Ниацинамид (2-5%)** — укрепляет барьер, снижает реактивность',
      '• **Минеральный SPF** — мягче для реактивной кожи',
      '',
      '**Избегайте:** отдушек, эфирных масел, высоких концентраций кислот и спирта.',
      '',
      '💡 *Вводите по одному средству и делайте патч-тест — так легко найти триггер.*',
    ].join('\n');
  }

  // Moisturization
  if (/увлажн|moistur|сух|dry|dehydrat|шелуш|стянут/i.test(q) || concerns.includes('dry') || concerns.includes('dehydrated')) {
    return [
      '**Увлажнение кожи: как это работает**\n',
      'Три типа увлажняющих ингредиентов:',
      '• **Гумектанты** (притягивают воду): глицерин, гиалуроновая кислота, мочевина, пантенол',
      '• **Эмоленты** (смягчают): сквалан, масла жожоба, подсолнечное масло',
      '• **Окклюзивы** (запечатывают): вазелин, минеральное масло, пчелиный воск',
      '',
      '**Правило нанесения:** гумектанты → эмоленты → окклюзивы',
      '',
      '💡 *Для максимального увлажнения наносите гумектанты на влажную кожу — они притягивают воду, а не из воздуха.*',
    ].join('\n');
  }

  // Hyperpigmentation
  if (/пигмент|пятн|тон\b|осветл|brighten|pigment|dark spot/i.test(q) ||
      concerns.includes('hyperpigmentation')) {
    return [
      '**Борьба с пигментацией и неровным тоном**\n',
      '• **Витамин C (10-20%)** — антиоксидант, осветляет и выравнивает тон',
      '• **Ниацинамид (5%)** — тормозит перенос меланина',
      '• **Азелаиновая кислота (10-20%)** — безопасна при беременности',
      '• **Альфа-арбутин, транексамовая кислота** — точечно по пятнам',
      '• **AHA-кислоты** — ускоряют обновление и сходят пост-акне',
      '',
      '**Главное правило:** ежедневный SPF — без него пигментация возвращается.',
      '',
      '💡 *Результат по пигментации виден через 8-12 недель — наберитесь терпения.*',
    ].join('\n');
  }

  // Aging
  if (/морщин|wrinkl|старен|aging|омолож|возрастн/i.test(q) || concerns.includes('aging') || concerns.includes('wrinkles')) {
    return [
      '**Антивозрастной уход: что реально работает**\n',
      '**Доказанная эффективность:**',
      '• **SPF ежедневно** — предотвращает 80% видимого старения',
      '• **Ретинол (0.1-0.5%)** — золотой стандарт, стимулирует коллаген',
      '• **Витамин C (10-20%)** — антиоксидант + синтез коллагена',
      '• **Пептиды** — сигнальные молекулы для обновления',
      '• **Ниацинамид** — укрепляет барьер, выравнивает тон',
      '',
      '**Начните с:** SPF утром + ретинол вечером + увлажнение',
      '',
      '💡 *Бакучиол — растительная альтернатива ретинолу, если кожа слишком чувствительна.*',
    ].join('\n');
  }

  // Default general response
  const lines = [
    '**Общие рекомендации по уходу за кожей:**\n',
    '• Очищение → тонер → сыворотка → увлажнение → SPF (утро)',
    '• Очищение → тонер → активы → увлажнение (вечер)',
    '• Вводите новые продукты по одному, с интервалом 2 недели',
    '• Патч-тест перед первым использованием',
  ];
  const personal = profileHint(context);
  if (personal) {
    lines.push('', personal);
  }
  lines.push(
    '',
    'Задайте мне конкретный вопрос — например:',
    '• *«что делает ретинол?»*',
    '• *«можно ли мешать AHA и витамин C?»*',
    '• *«как бороться с акне?»*',
    '• *«SPF 30 vs 50»*',
  );
  return lines.join('\n');
}

/** Short personalised line based on the user's profile, if available. */
function profileHint(context: ResponseContext): string | null {
  const p = context.profile;
  if (!p) return null;
  const bits: string[] = [];
  if (p.skinType) {
    const label = CONCERN_LABELS_RU[p.skinType] ?? p.skinType;
    bits.push(`тип кожи: ${label}`);
  }
  if (p.isPregnant) bits.push('беременность');
  if (p.isSensitive) bits.push('чувствительность');
  if (p.concerns && p.concerns.length > 0) {
    bits.push(p.concerns.map(c => CONCERN_LABELS_RU[c] ?? c).slice(0, 3).join(', '));
  }
  if (bits.length === 0) return null;
  return `С учётом вашего профиля (${bits.join('; ')}) могу подобрать активы — спросите «что подойдёт для…».`;
}

// ─── HELP ──────────────────────────────────────────────────────────────────────

function buildHelp(): string {
  return [
    '**Что я умею:**\n',
    '🧪 **Ингредиенты:**',
    '• Назовите ингредиент — расскажу что это, для чего, концентрации, конфликты',
    '• *«что такое ретинол?»*, *«ниацинамид»*, *«hyaluronic acid»*',
    '',
    '🛡️ **Безопасность:**',
    '• *«ретинол при беременности?»*, *«комедогенность кокосового масла?»*',
    '',
    '🧴 **Сочетание:**',
    '• *«можно ли сочетать ретинол и ниацинамид?»*, *«retinol + vitamin C»*',
    '',
    '⏰ **Когда наносить:**',
    '• *«когда наносить ретинол?»*, *«порядок нанесения»*',
    '',
    '📊 **Сравнение:**',
    '• *«ретинол vs бакучиол»*, *«AHA или BHA?»*',
    '',
    '📋 **Концентрации:**',
    '• *«рабочая концентрация ниацинамида?»*, *«сколько % ретинола?»*',
    '',
    '🧴 **Рутина:**',
    '• *«анализ моей рутины»*, *«конфликты в моей косметичке?»*',
    '',
    '☀️ **Советы:**',
    '• *«как защитить кожу от солнца?»*, *«борьба с акне»*, *«сезонные советы»*',
    '',
    'Я использую базу из 36,000+ проверенных ингредиентов и экспертные знания о самых популярных активах.',
  ].join('\n');
}

// ─── Helpers ───────────────────────────────────────────────────────────────────

/** Fallback: convert raw key like 'film_forming' to 'film forming' */
function humanizeLabel(key: string): string {
  return key.replace(/_/g, ' ');
}

function buildNoIngredientFound(): string {
  return 'Не удалось найти ингредиент по вашему запросу. Попробуйте:\n- Ввести название на английском (напр. *«Retinol»*)\n- Использовать другое написание\n- Написать *«помощь»* для списка команд';
}

// Greeting / small-talk detection. JS \b is ASCII-only and breaks on Cyrillic,
// so we match prefixes for longer words and exact tokens for short ones.
const GREETING_PREFIXES = ['привет', 'здравствуй', 'добрый день', 'доброе утро', 'добрый вечер', 'спасибо', 'благодар', 'hello', 'thank'];
const GREETING_EXACT = new Set(['хай', 'hi', 'hey', 'yo', 'ок', 'окей', 'ok', 'thanks']);

function isGreeting(q: string): boolean {
  const s = q.toLowerCase().replace(/[!,.?…]+$/, '').trim();
  if (!s) return false;
  if (GREETING_EXACT.has(s)) return true;
  return GREETING_PREFIXES.some(g => s === g || s.startsWith(g + ' '));
}

/**
 * Context-aware fallback when no specific ingredient was resolved.
 * Routes the user to genuinely useful advice instead of a dead end.
 */
function buildSmartFallback(entities: ExtractedEntities, context: ResponseContext): string {
  const q = (entities.rawQuestion ?? '').trim();

  // Greeting / small talk
  if (isGreeting(q)) {
    return [
      'Привет! Я помогу разобраться с косметикой и уходом. 🌿\n',
      'Спросите меня, например:',
      '• *«что такое ниацинамид?»*',
      '• *«можно ли сочетать ретинол и витамин C?»*',
      '• *«уход для жирной кожи»*',
      '• *«анализ моей рутины»*',
    ].join('\n');
  }

  // Concern mentioned (e.g. "как избавиться от прыщей", "сухая кожа") → topical advice
  if (entities.concerns.length > 0) {
    return buildGeneralSkincare(entities, context);
  }

  // Product type mentioned (e.g. "какой крем выбрать") → what to look for
  if (entities.productTypes.length > 0) {
    return buildProductTypeAdvice(entities.productTypes[0]);
  }

  // User typed something that looked like an ingredient name but nothing matched
  if (entities.rawIngredientTerms.length > 0) {
    return buildNoIngredientFound();
  }

  // Truly generic — give a helpful general answer (better than an error)
  return buildGeneralSkincare(entities, context);
}

const PRODUCT_TYPE_LABELS_RU: Record<string, string> = {
  cream: 'крем', serum: 'сыворотка', toner: 'тонер', gel: 'гель',
  lotion: 'лосьон', mask: 'маска', scrub: 'скраб', peel: 'пилинг',
  cleanser: 'очищающее средство', shampoo: 'шампунь', conditioner: 'кондиционер',
  balm: 'бальзам', oil: 'масло', spray: 'спрей', essence: 'эссенция',
  moisturizer: 'увлажняющий крем', sunscreen: 'солнцезащита', spf: 'SPF', soap: 'мыло',
};

function buildProductTypeAdvice(type: string): string {
  const label = PRODUCT_TYPE_LABELS_RU[type] ?? type;
  const specifics: Record<string, string[]> = {
    cream: [
      '• **Для сухой кожи:** церамиды, сквалан, масла, мочевина',
      '• **Для жирной кожи:** лёгкий гель-крем, ниацинамид, без тяжёлых масел',
      '• **Для чувствительной:** пантенол, центелла, без отдушек',
    ],
    cleanser: [
      '• **Для сухой/чувствительной:** мягкие ПАВ, кремовая текстура, без SLS',
      '• **Для жирной:** гель, может содержать салициловую кислоту',
      '• Не должно быть ощущения стянутости после умывания',
    ],
    serum: [
      '• **Сияние/тон:** витамин C, ниацинамид',
      '• **Увлажнение:** гиалуроновая кислота, пантенол',
      '• **Анти-эйдж:** ретинол, пептиды (вечер)',
    ],
    sunscreen: [
      '• **SPF 30-50**, защита широкого спектра (UVA+UVB)',
      '• **Минеральные** (zinc/titanium) — для чувствительной кожи',
      '• Наносите за 15-20 минут, обновляйте каждые 2 часа на солнце',
    ],
    spf: [
      '• **SPF 30-50**, защита широкого спектра (UVA+UVB)',
      '• **Минеральные** (zinc/titanium) — для чувствительной кожи',
      '• Наносите за 15-20 минут, обновляйте каждые 2 часа на солнце',
    ],
  };
  const tips = specifics[type] ?? [
    '• Ориентируйтесь на свой тип кожи и цель ухода',
    '• Изучите состав: активы должны быть в начале списка',
    '• Избегайте отдушек, если кожа реактивна',
  ];
  return [
    `**Как выбрать: ${label}**\n`,
    ...tips,
    '',
    'Назовите конкретный продукт или ингредиент — и я разберу состав подробнее.',
  ].join('\n');
}

async function getEnrichedFromEntities(entities: ExtractedEntities): Promise<EnrichedIngredient[]> {
  // First try entities found by fuzzy search
  if (entities.ingredients.length > 0) {
    return getEnrichedIngredients(entities.ingredients.map(i => i.name));
  }
  // Fallback: try raw terms
  if (entities.rawIngredientTerms.length > 0) {
    return getEnrichedIngredients(entities.rawIngredientTerms);
  }
  return [];
}

// ─── Label maps ────────────────────────────────────────────────────────────────

const CATEGORY_LABELS_RU: Record<string, string> = {
  active: 'активный компонент',
  humectant: 'увлажнитель',
  emollient: 'эмолент',
  occlusive: 'окклюзив',
  surfactant: 'ПАВ',
  emulsifier: 'эмульгатор',
  preservative: 'консервант',
  fragrance: 'отдушка',
  solvent: 'растворитель',
  'uv_filter': 'УФ-фильтр',
  thickener: 'загуститель',
  antioxidant: 'антиоксидант',
  'pH_adjuster': 'регулятор pH',
  colorant: 'краситель',
  chelating: 'хелатирующий агент',
  antimicrobial: 'антимикробный агент',
  botanical: 'растительный экстракт',
  silicone: 'силикон',
  unknown: 'ингредиент',
};

const FUNCTION_LABELS_RU: Record<string, string> = {
  hydration: 'увлажнение',
  moisturizing: 'увлажнение',
  barrier_repair: 'восстановление барьера',
  anti_aging: 'антивозрастное',
  exfoliation: 'отшелушивание',
  brightening: 'осветление',
  sebum_control: 'контроль себума',
  cell_renewal: 'обновление клеток',
  antioxidant: 'антиоксидант',
  soothing: 'успокоение',
  'anti_inflammatory': 'противовоспалительное',
  cleansing: 'очищение',
  conditioning: 'кондиционирование',
  film_forming: 'плёнкообразование',
  'UV_protection': 'УФ-защита',
  preservative: 'консервация',
  emulsifying: 'эмульгирование',
  fragrance: 'ароматизация',
  thickening: 'загущение',
  'pH_adjusting': 'регулирование pH',
  chelating: 'хелатирование',
  antimicrobial: 'антимикробное',
};

const CONCERN_LABELS_RU: Record<string, string> = {
  oily: 'жирная кожа',
  dry: 'сухая кожа',
  sensitive: 'чувствительная кожа',
  combination: 'комбинированная',
  normal: 'нормальная кожа',
  acne: 'акне',
  hyperpigmentation: 'гиперпигментация',
  aging: 'возрастные изменения',
  wrinkles: 'морщины',
  pores: 'расширенные поры',
  'dark spots': 'тёмные пятна',
  dehydrated: 'обезвоженная',
  'dull skin': 'тусклая кожа',
  redness: 'покраснения',
  irritation: 'раздражение',
  'damaged barrier': 'повреждённый барьер',
  eczema: 'экзема',
  rosacea: 'розацеа',
  pregnancy: 'беременность',
  blackheads: 'чёрные точки',
  texture: 'неровная текстура',
  photodamage: 'фотостарение',
  scars: 'рубцы',
  'eye area': 'зона вокруг глаз',
  puffiness: 'отёчность',
  'dark circles': 'тёмные круги',
  'very dry': 'очень сухая',
  'rough skin': 'грубая кожа',
  keratosis: 'кератоз',
  melasma: 'мелазма',
  'acne-prone': 'склонная к акне',
  'all skin types': 'все типы кожи',
  winter: 'зимний уход',
  slugging: 'слафинг',
  'sensitive (occlusive layer can trap bacteria)': 'чувствительная (окклюзив может задерживать бактерии)',
};

const RATING_EMOJI: Record<string, string> = {
  good: '✅',
  warning: '⚠️',
  bad: '🔴',
  neutral: '⚪',
  unknown: '❓',
};

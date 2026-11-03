/**
 * routineBuilderCopy.ts — тексты общего этапа «подбор средств по шагам» (RU/EN).
 *
 * Ключи попадают в `match.builder.*`, поэтому проверка паритета i18n сверяет
 * симметрию объектов автоматически (RU типизирован как `typeof EN`).
 *
 * Здесь намеренно нет ни одной формулировки, обещющей цену, наличие или
 * «самое популярное средство»: шаг рутины обязан говорить только то, что
 * каталог действительно знает.
 */
export const ROUTINE_BUILDER_EN = {
  title: 'Products for your routine, step by step',
  subtitle:
    'From cleansing to cream and SPF. Everything is pre-picked from the catalog — untick what you do not want.',
  phaseAm: 'Morning',
  phasePm: 'Evening',
  phaseWeekly: '1–2 times a week',
  phaseHair: 'Hair',
  stepLabel: 'Step {{number}} of {{total}}',
  requiredBadge: 'must have',
  optionalBadge: 'optional',
  spfNote: 'SPF — if you use acids or retinoids, and in daylight',
  reasonLabel: 'Why this one',
  reasonActives: 'Actives that fit the goal: {{names}}',
  reasonGoal: 'Confirms the goal: {{names}}',
  reasons: {
    cleanFormula: 'Clean formula by our scale ({{score}}/100)',
    curated: 'Source-checked formula',
    brandVariety: 'A different brand than the other steps',
  },
  included: 'Will be added',
  excluded: 'Not added',
  swap: 'Choose another',
  // Короткая подпись для переключателя в шапке строки: полное «Choose another»
  // съедало ширину, и название средства резалось до 12 символов.
  swapShort: 'Swap',
  swapTitle: 'Other candidates for this step',
  swapNote:
    'Same step, same requirements, ranked the same way as the search — you can also ask for a brand.',
  swapEmpty: 'The catalog has no other candidate for this step.',
  queryLabel: 'Find something else for this step',
  queryPlaceholder: 'e.g. “from COSRX”, “fragrance-free”, “up to 1500 ₽”',
  queryEmpty: 'Nothing of that kind on this shelf.',
  queryUnknownBrand: 'Brand “{{brand}}” has no product for this step',
  queryBrandElsewhere: '“{{brand}}” has {{count}} products in the catalog, but none for this step.',
  queryApply: 'Apply',
  queryClear: 'Back to the suggested one',
  rebuild: 'Rebuild',
  rebuildAll: 'Rebuild all products',
  rebuildSheetTitle: 'What should be rebuilt?',
  rebuildSheetNote: 'Tick the steps you want another pick for; the rest stay as they are.',
  rebuildSteps: '{{count}} step',
  rebuildStepsMany: '{{count}} steps',
  rebuildConfirm: 'Rebuild selected',
  unmet: 'No candidate for: {{steps}}',
  unmetNote:
    'These steps stay empty — the catalog has nothing that fits them. It is better than offering something random.',
  toBag: 'Add {{count}} to the bag',
  toWishlist: 'Save {{count}} to wishlist',
  toBagOne: 'Add to bag',
  toWishlistOne: 'Wishlist',
  addedToBag: 'Added to “{{card}}”',
  addedToWishlist: 'Saved {{count}} products to your wishlist',
  nothingSelected: 'Tick at least one product',
  selectedCount: '{{count}} of {{total}} selected',
  ownedAlready: 'Already in your bag',
  handoff:
    'Morning/evening order, frequency and conflicts are handled by the Cosmetic Bag mentor once the products are there.',
  backToGoals: 'Back to goals',
};

export const ROUTINE_BUILDER_RU: typeof ROUTINE_BUILDER_EN = {
  title: 'Средства по шагам рутины',
  subtitle:
    'От умывания до крема и SPF. Всё уже подобрано по каталогу — снимите галочку с того, что не нужно.',
  phaseAm: 'Утро',
  phasePm: 'Вечер',
  phaseWeekly: '1–2 раза в неделю',
  phaseHair: 'Волосы',
  stepLabel: 'Шаг {{number}} из {{total}}',
  requiredBadge: 'обязательно',
  optionalBadge: 'по желанию',
  spfNote: 'SPF — если используете кислоты или ретиноиды и выходите днём',
  reasonLabel: 'Почему это',
  reasonActives: 'Активы под цель: {{names}}',
  reasonGoal: 'Подтверждает цель: {{names}}',
  reasons: {
    cleanFormula: 'Формула чистая по нашей шкале ({{score}}/100)',
    curated: 'Состав сверен по источнику',
    brandVariety: 'Другая марка, чем в остальных шагах',
  },
  included: 'Будет добавлено',
  excluded: 'Не добавляем',
  swap: 'Выбрать другое',
  swapShort: 'Другое',
  swapTitle: 'Другие кандидаты этого шага',
  swapNote:
    'Тот же шаг и те же требования, ранжирование то же, что и в поиске — можно искать и по марке.',
  swapEmpty: 'Для этого шага в каталоге больше нет кандидата.',
  queryLabel: 'Найти другое средство для этого шага',
  queryPlaceholder: 'например, «от Косрикс», «без отдушки», «до 1500 ₽»',
  queryEmpty: 'На этой полке такого нет.',
  queryUnknownBrand: 'Марки «{{brand}}» с этим шагом в каталоге нет',
  queryBrandElsewhere: 'У марки «{{brand}}» есть в каталоге {{count}} средств, но не этого шага.',
  queryApply: 'Найти',
  queryClear: 'Вернуть предложенное',
  rebuild: 'Пересобрать',
  rebuildAll: 'Пересобрать все средства',
  rebuildSheetTitle: 'Что пересобрать?',
  rebuildSheetNote: 'Отметьте шаги, где хотите другой вариант; остальные останутся как есть.',
  rebuildSteps: '{{count}} шаг',
  rebuildStepsMany: '{{count}} шагов',
  rebuildConfirm: 'Пересобрать выбранное',
  unmet: 'Не подобрано: {{steps}}',
  unmetNote:
    'Эти шаги остаются пустыми — подходящего средства в каталоге нет. Это честнее, чем предложить что попало.',
  toBag: 'Добавить {{count}} в косметичку',
  toWishlist: 'Сохранить {{count}} в избранное',
  toBagOne: 'В косметичку',
  toWishlistOne: 'В избранное',
  addedToBag: 'Добавлено в «{{card}}»',
  addedToWishlist: 'Сохранено в избранном: {{count}} средств',
  nothingSelected: 'Отметьте хотя бы одно средство',
  selectedCount: 'выбрано {{count}} из {{total}}',
  ownedAlready: 'Уже в косметичке',
  handoff:
    'Порядок утро/вечер, частоту и конфликты разберёт наставник косметички, когда средства окажутся там.',
  backToGoals: 'К целям',
};

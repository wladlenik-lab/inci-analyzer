/**
 * Типы чистого движка «Косметичка-наставник» (src/services/routine/).
 *
 * Движок детерминированный, без React и без сетевых вызовов:
 * UV-индекс приходит ВХОДНЫМ параметром (weatherService вызывает UI-хук).
 */

import type {
  ActiveRequirementMode,
  CosmeticBagItem,
  CosmeticGoal,
  ProductType,
  SkinType,
} from '../../types';

/** Активные классы средств — единый словарь тегов движка. */
export type ActiveTag =
  | 'retinoid'
  | 'vitamin_c'
  | 'aha'
  | 'bha'
  | 'enzyme'
  | 'niacinamide'
  | 'tea_tree'
  | 'peptide'
  | 'copper'
  | 'benzoyl_peroxide'
  | 'azelaic'
  | 'arbutin'
  | 'tranexamic'
  | 'hydroquinone'
  | 'hyaluronic'
  | 'panthenol'
  | 'ceramide'
  | 'cholesterol'
  | 'zinc'
  | 'centella'
  | 'spf'
  | 'cleansing_oil'
  | 'hydrating_toner'
  | 'cleanser'
  | 'moisturizer';

/** Полный список тегов движка (для UI-выбора желаемых активов). */
export const ALL_ACTIVE_TAGS: ActiveTag[] = [
  'retinoid',
  'vitamin_c',
  'aha',
  'bha',
  'enzyme',
  'niacinamide',
  'tea_tree',
  'peptide',
  'copper',
  'benzoyl_peroxide',
  'azelaic',
  'arbutin',
  'tranexamic',
  'hydroquinone',
  'hyaluronic',
  'panthenol',
  'ceramide',
  'cholesterol',
  'zinc',
  'centella',
];

/** Кастомизация слота шаблона (редактирование жёлтой рекомендации). */
export interface SlotEdit {
  /** Заменить желаемый тип продукта в слоте. */
  productType?: ProductType;
  /** Заменить желаемые активы слота. */
  wantedTags?: ActiveTag[];
}

/** UV-индекс как входной параметр (движок сам weatherService не вызывает). */
export interface UvInput {
  value: number;
  /** true, если значение — сезонная оценка, а не данные API. */
  estimated: boolean;
}

export type PlanSeverity = 'critical' | 'warning' | 'info';

/** Менторское сообщение: i18n-ключ + параметры интерполяции. */
export interface PlanMessage {
  key: string;
  params?: Record<string, string | number>;
  severity: PlanSeverity;
}

/** Причина выбора слота/средства: i18n-ключ + параметры. */
export interface SlotReason {
  key: string;
  params?: Record<string, string | number>;
}

/** «Что докупить»: отсутствует тип продукта и/или нужные активы. */
export interface MissingSlot {
  type: ProductType;
  /** Теги активов, которые движок хотел бы видеть в этом слоте. */
  wantedActives: ActiveTag[];
  /** Defaults to anyOf for legacy saved/custom slots. */
  activeMode?: ActiveRequirementMode;
}

/** Слот AM/PM-расписания. */
export interface PlanSlot {
  /** Ключ слота: `${am|pm}:${productType}` или `${am|pm}:serum:${tag}` / `${pm}:exfoliant`. */
  slotKey: string;
  /** Порядок нанесения внутри фазы (с 0). */
  order: number;
  /** Выбранное СВОЁ средство пользователя (если нашлось). */
  item?: CosmeticBagItem;
  /** Если подходящего средства нет — рекомендация «что докупить». */
  missingSlot?: MissingSlot;
  /** Менторские объяснения выбора (i18n-ключи + параметры). */
  reasons: SlotReason[];
  /** Теги выбранного средства либо желаемые теги для missingSlot. */
  tags: ActiveTag[];
}

/** День недельной частотной матрицы. */
export interface WeeklyDayPlan {
  /** i18n-ключ дня: cosmeticBag.dayMon … cosmeticBag.daySun. */
  dayKey: string;
  /** Item-id средств утреннего шага в порядке нанесения. */
  am: string[];
  /** Item-id средств вечернего шага в порядке нанесения. */
  pm: string[];
  /** Тип вечера — для проверок и UI-подсветки. */
  eveningKind: 'retinoid' | 'exfoliant' | 'support' | 'rest' | 'brightening' | 'hydrating';
  /** День восстановления: активный слот пуст, только базовый уход. */
  restDay: boolean;
  /** Заметка ментора на этот день. */
  note?: PlanMessage;
}

/** Профиль пользователя, необходимый движку. */
export interface MentorProfile {
  pregnancy: boolean;
  sensitivity: 'low' | 'medium' | 'high';
  skinType: SkinType;
  allergies?: string[];
}

/** Вход buildRoutinePlan. */
export interface RoutinePlanInput {
  goals: CosmeticGoal[];
  bag: CosmeticBagItem[];
  profile: MentorProfile;
  /** null, если данных об UV нет (offline без сезонной оценки). */
  uv: UvInput | null;
  /** Ручные назначения: slotKey → CosmeticBagItem.id (имеют приоритет). */
  overrides?: Record<string, string>;
  /** Ключи слотов, скрытые пользователем (не показывать рекомендации). */
  dismissedSlotKeys?: string[];
  /** Кастомизация слотов: slotKey → желаемый тип/активы. */
  slotEdits?: Record<string, SlotEdit>;
  /** Ручные правки вечеров дней (dayIdx → тема). Пересобирают шаги под тему. */
  dayEdits?: Record<number, { eveningKind?: WeeklyDayPlan['eveningKind'] }>;
}

/** Результат сборки плана. */
export interface RoutinePlan {
  am: PlanSlot[];
  pm: PlanSlot[];
  /** Недельная частотная матрица: 7 дней × am/pm. */
  weekly: WeeklyDayPlan[];
  warnings: PlanMessage[];
  tips: PlanMessage[];
}

import type { CosmeticBagItem, CosmeticGoal } from '../../types';
import type { ActiveTag, MentorProfile } from './types';
import { classifyItem } from './ingredientTags';
import { isOccasionalType } from '../../data/goalSynergy';

/**
 * Аудит косметички («Проверить косметичку»): детерминированные проверки
 * полноты и конфликтов с привязкой к конкретным средствам, чтобы каждая
 * находка предлагала действие, а не просто текст.
 *
 * Формат находки: «что не так → почему → как исправить» (i18n-ключи) +
 * список действий (перенести, убрать из рутины, в архив, поиск, добавить).
 */

export type AuditSeverity = 'critical' | 'warning' | 'info';

export type AuditAction =
  | { kind: 'move'; itemId: string; to: 'am' | 'pm' }
  | { kind: 'shelf'; itemId: string }
  | { kind: 'archive'; itemId: string }
  | { kind: 'search'; query: string }
  | { kind: 'add'; dest: 'am' | 'pm' };

export interface AuditFinding {
  id: string;
  severity: AuditSeverity;
  titleKey: string;
  titleParams?: Record<string, string>;
  whyKey: string;
  whyParams?: Record<string, string>;
  fixKey: string;
  fixParams?: Record<string, string>;
  actions: AuditAction[];
}

export interface BagAuditInput {
  bag: CosmeticBagItem[];
  profile: MentorProfile;
  goals: CosmeticGoal[];
}

const EXFOLIANT_TAGS: ActiveTag[] = ['aha', 'bha', 'enzyme'];
const isExfoliant = (tags: ActiveTag[]) => tags.some((t) => EXFOLIANT_TAGS.includes(t));
const has = (tags: ActiveTag[], tag: ActiveTag) => tags.includes(tag);

/** Теги-активы, дубли которых в одной фазе — бессмысленная нагрузка. */
const DUPLICATE_SENSITIVE_TAGS: ActiveTag[] = [
  'retinoid',
  'vitamin_c',
  'aha',
  'bha',
  'enzyme',
  'niacinamide',
];

export function auditCosmeticBag(input: BagAuditInput): AuditFinding[] {
  const findings: AuditFinding[] = [];
  const active = input.bag.filter((i) => !i.archived);
  const tagsOf = new Map<string, ActiveTag[]>();
  const tagsFor = (item: CosmeticBagItem): ActiveTag[] => {
    let tags = tagsOf.get(item.id);
    if (!tags) {
      try {
        tags = classifyItem(item);
      } catch {
        tags = [];
      }
      tagsOf.set(item.id, tags);
    }
    return tags;
  };

  const phaseItems = (phase: 'am' | 'pm') =>
    active.filter((i) => i.timeOfDay === phase || i.timeOfDay === 'both');
  const am = phaseItems('am');
  const pm = phaseItems('pm');

  /* Предложить перенести одно из средств конфликта в другую фазу
     (только если оно не «both» — такое средство присутствует в обеих). */
  const moveOne = (phase: 'am' | 'pm', candidates: CosmeticBagItem[]): AuditAction[] => {
    const other = phase === 'am' ? 'pm' : 'am';
    const movable = candidates.find((i) => i.timeOfDay === phase);
    return movable ? [{ kind: 'move', itemId: movable.id, to: other }] : [];
  };

  /* ── 1. Утро без SPF ──────────────────────────────────────────────── */
  if (am.length > 0 && !am.some((i) => i.productType === 'spf')) {
    findings.push({
      id: 'missing-spf',
      severity: 'critical',
      titleKey: 'cosmeticBag.audit.missingSpfTitle',
      whyKey: 'cosmeticBag.audit.missingSpfWhy',
      fixKey: 'cosmeticBag.audit.missingSpfFix',
      actions: [
        { kind: 'add', dest: 'am' },
        { kind: 'search', query: 'spf' },
      ],
    });
  }

  /* ── 2. Фаза со средствами, но без очищения ───────────────────────── */
  (['am', 'pm'] as const).forEach((phase) => {
    const items = phase === 'am' ? am : pm;
    if (items.length >= 2 && !items.some((i) => i.productType === 'cleanser')) {
      findings.push({
        id: `missing-cleanser-${phase}`,
        severity: 'warning',
        titleKey: 'cosmeticBag.audit.missingCleanserTitle',
        titleParams: { phase: `{{cosmeticBag.audit.auditPhase.${phase}}}` },
        whyKey: 'cosmeticBag.audit.missingCleanserWhy',
        fixKey: 'cosmeticBag.audit.missingCleanserFix',
        fixParams: { phase: `{{cosmeticBag.audit.auditPhase.${phase}}}` },
        actions: [{ kind: 'add', dest: phase }],
      });
    }
  });

  /* ── 3. Конфликты активов внутри одной фазы ───────────────────────── */
  (['am', 'pm'] as const).forEach((phase) => {
    const items = phase === 'am' ? am : pm;
    const withTags = items.map((item) => ({ item, tags: tagsFor(item) }));

    const retinoids = withTags.filter((x) => has(x.tags, 'retinoid'));
    const exfoliants = withTags.filter((x) => isExfoliant(x.tags));
    const bpo = withTags.filter((x) => has(x.tags, 'benzoyl_peroxide'));
    const copper = withTags.filter((x) => has(x.tags, 'copper'));
    const vitC = withTags.filter((x) => has(x.tags, 'vitamin_c'));

    // Ретиноид + кислоты в одной фазе — перегрузка и раздражение.
    if (retinoids.length > 0 && exfoliants.length > 0) {
      const r = retinoids[0].item;
      const e = exfoliants[0].item;
      const actions: AuditAction[] = [
        ...moveOne(phase, [r, e]),
        { kind: 'search', query: 'niacinamide' },
      ];
      findings.push({
        id: `conflict-retinoid-acid-${phase}`,
        severity: 'warning',
        titleKey: 'cosmeticBag.audit.conflictRetinoidAcidTitle',
        titleParams: { a: r.name, b: e.name },
        whyKey: 'cosmeticBag.audit.conflictRetinoidAcidWhy',
        fixKey: 'cosmeticBag.audit.conflictRetinoidAcidFix',
        actions,
      });
    }

    // Бензоилпероксид + ретиноид: оба теряют эффективность и раздражают.
    if (bpo.length > 0 && retinoids.length > 0) {
      const b = bpo[0].item;
      const r = retinoids[0].item;
      const actions: AuditAction[] = [
        ...moveOne(phase, [b, r]),
        { kind: 'search', query: 'azelaic acid' },
      ];
      findings.push({
        id: `conflict-bpo-retinoid-${phase}`,
        severity: 'critical',
        titleKey: 'cosmeticBag.audit.conflictBpoRetinoidTitle',
        titleParams: { a: b.name, b: r.name },
        whyKey: 'cosmeticBag.audit.conflictBpoRetinoidWhy',
        fixKey: 'cosmeticBag.audit.conflictBpoRetinoidFix',
        actions,
      });
    }

    // Медный пептид + витамин C в одном нанесении — взаимно ослабляются.
    if (copper.length > 0 && vitC.length > 0) {
      const c = copper[0].item;
      const v = vitC[0].item;
      const actions: AuditAction[] = [...moveOne(phase, [c, v])];
      findings.push({
        id: `conflict-copper-vitc-${phase}`,
        severity: 'warning',
        titleKey: 'cosmeticBag.audit.conflictCopperVitCTitle',
        titleParams: { a: c.name, b: v.name },
        whyKey: 'cosmeticBag.audit.conflictCopperVitCWhy',
        fixKey: 'cosmeticBag.audit.conflictCopperVitCFix',
        actions,
      });
    }

    // Кислоты + витамин C у чувствительной кожи — щиплет и краснит.
    if (input.profile.sensitivity === 'high' && vitC.length > 0 && exfoliants.length > 0) {
      const v = vitC[0].item;
      const e = exfoliants[0].item;
      findings.push({
        id: `conflict-vitc-acid-sensitive-${phase}`,
        severity: 'warning',
        titleKey: 'cosmeticBag.audit.conflictVitCAcidSensitiveTitle',
        titleParams: { a: v.name, b: e.name },
        whyKey: 'cosmeticBag.audit.conflictVitCAcidSensitiveWhy',
        fixKey: 'cosmeticBag.audit.conflictVitCAcidSensitiveFix',
        actions: [{ kind: 'search', query: 'niacinamide' }],
      });
    }

    /* ── 4. Дубли активных в одной фазе ─────────────────────────────── */
    const seen = new Map<ActiveTag, (typeof items)[number]>();
    for (const { item, tags } of withTags) {
      for (const tag of tags) {
        if (!DUPLICATE_SENSITIVE_TAGS.includes(tag)) continue;
        const first = seen.get(tag);
        if (first && first.id !== item.id) {
          findings.push({
            id: `duplicate-${tag}-${phase}`,
            severity: 'info',
            titleKey: 'cosmeticBag.audit.duplicateActiveTitle',
            titleParams: { a: first.name, b: item.name },
            whyKey: 'cosmeticBag.audit.duplicateActiveWhy',
            fixKey: 'cosmeticBag.audit.duplicateActiveFix',
            actions:
              item.timeOfDay === 'both'
                ? [{ kind: 'shelf', itemId: item.id }]
                : [{ kind: 'move', itemId: item.id, to: phase === 'am' ? 'pm' : 'am' }],
          });
        } else if (!first) {
          seen.set(tag, item);
        }
      }
    }
  });

  /* ── 5. Просроченные средства ─────────────────────────────────────── */
  const now = new Date();
  for (const item of active) {
    if (item.expiryDate && new Date(item.expiryDate) < now) {
      findings.push({
        id: `expired-${item.id}`,
        severity: 'warning',
        titleKey: 'cosmeticBag.audit.expiredTitle',
        titleParams: { name: item.name },
        whyKey: 'cosmeticBag.audit.expiredWhy',
        fixKey: 'cosmeticBag.audit.expiredFix',
        actions: [{ kind: 'archive', itemId: item.id }],
      });
    }
  }

  /* ── 6. Профиль: беременность ─────────────────────────────────────── */
  if (input.profile.pregnancy) {
    for (const item of active) {
      const tags = tagsFor(item);
      if (has(tags, 'retinoid')) {
        findings.push({
          id: `pregnancy-retinoid-${item.id}`,
          severity: 'critical',
          titleKey: 'cosmeticBag.audit.pregnancyRetinoidTitle',
          titleParams: { name: item.name },
          whyKey: 'cosmeticBag.audit.pregnancyRetinoidWhy',
          fixKey: 'cosmeticBag.audit.pregnancyRetinoidFix',
          actions: [
            { kind: 'shelf', itemId: item.id },
            { kind: 'search', query: 'bakuchiol' },
          ],
        });
      } else if (has(tags, 'bha')) {
        findings.push({
          id: `pregnancy-bha-${item.id}`,
          severity: 'warning',
          titleKey: 'cosmeticBag.audit.pregnancyBhaTitle',
          titleParams: { name: item.name },
          whyKey: 'cosmeticBag.audit.pregnancyBhaWhy',
          fixKey: 'cosmeticBag.audit.pregnancyBhaFix',
          actions: [
            { kind: 'shelf', itemId: item.id },
            { kind: 'search', query: 'azelaic acid' },
          ],
        });
      }
    }
  }

  /* ── 7. Чувствительная кожа и избыток кислот ──────────────────────── */
  if (input.profile.sensitivity === 'high') {
    const exfoliantItems = active.filter((i) => isExfoliant(tagsFor(i)));
    if (exfoliantItems.length >= 2) {
      findings.push({
        id: 'sensitive-many-acids',
        severity: 'warning',
        titleKey: 'cosmeticBag.audit.sensitiveAcidsTitle',
        titleParams: { a: exfoliantItems[0].name, b: exfoliantItems[1].name },
        whyKey: 'cosmeticBag.audit.sensitiveAcidsWhy',
        fixKey: 'cosmeticBag.audit.sensitiveAcidsFix',
        actions: [{ kind: 'shelf', itemId: exfoliantItems[1].id }],
      });
    }
  }

  /* ── 8. Кислотная маска в один вечер с ретиноидом ─────────────────── */
  (['am', 'pm'] as const).forEach((phase) => {
    const items = phase === 'am' ? am : pm;
    const acidMask = items.find((i) => isOccasionalType(i.productType) && isExfoliant(tagsFor(i)));
    const ret = items.find((i) => has(tagsFor(i), 'retinoid'));
    if (acidMask && ret) {
      findings.push({
        id: `mask-acid-retinoid-${phase}`,
        severity: 'warning',
        titleKey: 'cosmeticBag.audit.maskAcidRetinoidTitle',
        titleParams: { a: acidMask.name, b: ret.name },
        whyKey: 'cosmeticBag.audit.maskAcidRetinoidWhy',
        fixKey: 'cosmeticBag.audit.maskAcidRetinoidFix',
        actions: [],
      });
    }
  });

  /* ── 9. Пробелы относительно целей карточки ───────────────────────── */
  const allTags = active.flatMap((i) => tagsFor(i));
  if (input.goals.includes('antiaging') && !allTags.includes('retinoid')) {
    findings.push({
      id: 'goal-antiaging-no-retinoid',
      severity: 'info',
      titleKey: 'cosmeticBag.audit.goalAntiagingTitle',
      whyKey: 'cosmeticBag.audit.goalAntiagingWhy',
      fixKey: 'cosmeticBag.audit.goalAntiagingFix',
      actions: [{ kind: 'search', query: 'retinol' }],
    });
  }
  if (
    input.goals.includes('acne') &&
    !(['niacinamide', 'azelaic', 'bha', 'benzoyl_peroxide'] as ActiveTag[]).some((t) =>
      allTags.includes(t),
    )
  ) {
    findings.push({
      id: 'goal-acne-no-actives',
      severity: 'info',
      titleKey: 'cosmeticBag.audit.goalAcneTitle',
      whyKey: 'cosmeticBag.audit.goalAcneWhy',
      fixKey: 'cosmeticBag.audit.goalAcneFix',
      actions: [{ kind: 'search', query: 'niacinamide' }],
    });
  }

  const rank: Record<AuditSeverity, number> = { critical: 0, warning: 1, info: 2 };
  return findings.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

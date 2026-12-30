import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router';
import {
  ArrowLeft,
  Loader2,
  FlaskConical,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Baby,
  Sparkles,
  Shield,
  Info,
  Clock,
  Target,
  Ban,
} from 'lucide-react';
import { useTranslation, ingredientCategoryLabel, ingredientFunctionLabel } from '../i18n';
import { useAppStore } from '../store';
import { getEnrichedIngredient, type EnrichedIngredient } from '../services/knowledgeOverlay';
import { concernOrFunctionLabel, functionLabel } from '../services/ingredientLabels';
import {
  EvidenceTierBadge,
  IngredientInteractions,
} from '../components/analysis/ingredientCardParts';
import { ensureCosingLoaded } from '../services/cosingLoader';
import { resolvePregnancyUiState, type PregnancyUiState } from '../services/pregnancySafety';
import { resolveSafetyTier } from '../services/safetyTier';
import { getRuIngredientDisplayName } from '../services/ruIngredientNames';
import { EmptyState } from '../components/common';

export function IngredientDetailScreen() {
  const { name } = useParams<{ name: string }>();
  const navigate = useNavigate();
  const { profile } = useAppStore();
  const lang = profile.language === 'en' ? 'en' : 'ru';
  const { tt } = useTranslation(profile.language);

  const [enriched, setEnriched] = useState<EnrichedIngredient | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!name) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      // Гарантируем, что COSING-кэш готов (важно при прямом глубоком линке).
      await ensureCosingLoaded();
      const result = await getEnrichedIngredient(decodeURIComponent(name), lang);
      if (!cancelled) setEnriched(result);
    })().finally(() => {
      if (!cancelled) setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [name, lang]);

  if (loading) {
    return (
      <div className="bg-background flex flex-1 items-center justify-center">
        <Loader2 size={24} className="text-primary animate-spin" />
      </div>
    );
  }

  if (!enriched) {
    return (
      <div className="bg-background flex flex-1 flex-col">
        <div className="bg-background/95 border-border-main/50 pt-safe-4 sticky top-0 z-20 border-b px-4 pb-3 backdrop-blur-sm">
          <button
            onClick={() => navigate(-1)}
            aria-label={tt('common.back', 'Назад', 'Back')}
            className="bg-surface-secondary text-text-secondary flex h-10 w-10 items-center justify-center rounded-xl"
          >
            <ArrowLeft size={18} />
          </button>
        </div>
        <div className="flex flex-1 items-center justify-center px-4">
          <EmptyState
            icon={FlaskConical}
            title={tt('ingredient.notFound', 'Ингредиент не найден', 'Ingredient not found')}
            description={tt(
              'ingredient.notFoundDesc',
              'Проверьте название или воспользуйтесь поиском',
              'Check the name or use search',
            )}
            actionLabel={tt('common.search', 'Поиск', 'Search')}
            onAction={() => navigate('/search')}
          />
        </div>
      </div>
    );
  }

  const cosing = enriched.cosing;
  const overlay = enriched.overlay;
  // Уровень достоверности драйвит все честные бейджи (Волна 0).
  const tier = cosing?.evidenceTier ?? 'registry_only';
  const isExpert = tier === 'expert';

  const displayName =
    lang === 'ru' ? (getRuIngredientDisplayName(enriched.name) ?? enriched.name) : enriched.name;

  // ── Рейтинг безопасности: зелёный «Безопасен» ТОЛЬКО для экспертных записей ──
  const ratingConfig: Record<
    string,
    { color: string; bg: string; border: string; icon: React.ReactNode; label: string }
  > = {
    good: {
      color: 'text-status-good',
      bg: 'bg-status-good-light',
      border: 'border-status-good-border',
      icon: <CheckCircle2 size={18} />,
      label: tt('ingredient.ratingGood', 'Безопасен', 'Safe'),
    },
    warning: {
      color: 'text-status-warning',
      bg: 'bg-status-warning-light',
      border: 'border-status-warning-border',
      icon: <AlertTriangle size={18} />,
      label: tt('ingredient.ratingWarning', 'Осторожно', 'Caution'),
    },
    bad: {
      color: 'text-status-danger',
      bg: 'bg-status-danger-light',
      border: 'border-status-danger-border',
      icon: <XCircle size={18} />,
      label: tt('ingredient.ratingBad', 'Опасен', 'Dangerous'),
    },
  };
  const neutralRating = {
    color: 'text-text-secondary',
    bg: 'bg-surface-secondary',
    border: 'border-border-light',
    icon: <Info size={18} />,
    label: tt('ingredient.noExpertRating', 'Нет экспертной оценки', 'No expert rating'),
  };
  // Рейтинг-бейдж: единый резолвер честной безопасности (safetyTier). Курируемые
  // safety-флаги и уровень достоверности важнее реестрового rating COSING (иначе
  // oxybenzone с endocrineDisruptor показал бы зелёный «Безопасен»).
  const safetyTier = resolveSafetyTier({
    rating: enriched.rating,
    evidenceTier: cosing?.evidenceTier,
    carcinogenFlag: cosing?.carcinogenFlag,
    endocrineDisruptor: cosing?.endocrineDisruptor,
    // DAT-01: запрещённое Annex II вещество обязано давать 'danger'.
    prohibitedFlag: cosing?.prohibitedFlag,
    // Annex II с профессиональным Annex III-исключением (гидрохинон) — тоже 'danger'.
    regulatoryRestrictions: cosing?.regulatoryRestrictions,
  });
  const rc =
    safetyTier === 'safe'
      ? ratingConfig.good
      : safetyTier === 'caution'
        ? ratingConfig.warning
        : safetyTier === 'danger'
          ? ratingConfig.bad
          : neutralRating;

  // ── Беременность: единый 4-состоянийный резолвер (общий с попапом анализа) ──
  const rawName = decodeURIComponent(name ?? enriched.name);
  const pregnancyState = resolvePregnancyUiState(rawName, cosing);

  const pregnancyView: Record<
    PregnancyUiState,
    { className: string; icon: React.ReactNode; text: string }
  > = {
    unsafe: {
      className: 'text-status-danger',
      icon: <XCircle size={13} />,
      text: tt('cosmeticBag.ingredientDetail.pregnancyUnsafe', 'избегать', 'avoid'),
    },
    caution: {
      className: 'text-status-warning',
      icon: <AlertTriangle size={13} />,
      text: tt('cosmeticBag.ingredientDetail.pregnancyCaution', 'с осторожностью', 'with caution'),
    },
    safe: {
      className: 'text-status-good',
      icon: <Baby size={13} />,
      text: tt('cosmeticBag.ingredientDetail.pregnancySafe', 'безопасно', 'safe'),
    },
    unknown: {
      className: 'text-text-secondary',
      icon: <Info size={13} />,
      text: tt('cosmeticBag.ingredientDetail.pregnancyUnknown', 'нет данных', 'no data'),
    },
  };
  const preg = pregnancyView[pregnancyState];

  const yes = tt('common.yes', 'Да', 'Yes');
  const no = tt('common.no', 'Нет', 'No');
  const typicalConc = enriched.workingConcentrations?.typical || cosing?.typicalConcentration || '';

  const sections: { title: string; items: { label: string; value: React.ReactNode }[] }[] = [];

  // Basic info
  sections.push({
    title: tt('ingredient.basicInfo', 'Основная информация', 'Basic info'),
    items: [
      {
        label: tt('ingredient.category', 'Категория', 'Category'),
        value: ingredientCategoryLabel(profile.language, enriched.category),
      },
      ...(typicalConc
        ? [
            {
              label: tt(
                'cosmeticBag.ingredientDetail.typical',
                'Типичная концентрация',
                'Typical concentration',
              ),
              value: typicalConc as React.ReactNode,
            },
          ]
        : []),
      ...(enriched.comedogenic != null && isExpert
        ? [
            {
              label: tt(
                'cosmeticBag.ingredientDetail.comedogenic',
                'Комедогенность',
                'Comedogenicity',
              ),
              value: `${enriched.comedogenic}/5` as React.ReactNode,
            },
          ]
        : []),
    ],
  });

  // Safety
  sections.push({
    title: tt('ingredient.safety', 'Безопасность', 'Safety'),
    items: [
      {
        label: tt('cosmeticBag.ingredientDetail.pregnancy', 'Беременность', 'Pregnancy'),
        value: (
          <span className={`flex items-center gap-1 ${preg.className}`}>
            {preg.icon} {preg.text}
          </span>
        ),
      },
      ...(cosing?.allergenFlag
        ? [
            {
              label: tt('cosmeticBag.ingredientDetail.allergen', 'Аллерген', 'Allergen'),
              value: (
                <span className="flex items-center gap-1 text-red-600">
                  <AlertTriangle size={12} /> {yes}
                </span>
              ),
            },
          ]
        : []),
      ...(cosing?.endocrineDisruptor
        ? [
            {
              label: tt('cosmeticBag.ingredientDetail.endocrine', 'Эндокринный', 'Endocrine'),
              value: (
                <span className="flex items-center gap-1 text-amber-600">
                  <AlertTriangle size={12} /> {yes}
                </span>
              ),
            },
          ]
        : []),
      ...(cosing?.carcinogenFlag
        ? [
            {
              label: tt('ingredient.carcinogen', 'Канцероген', 'Carcinogen'),
              value: (
                <span className="flex items-center gap-1 text-red-600">
                  <XCircle size={12} /> {yes}
                </span>
              ),
            },
          ]
        : []),
    ],
  });

  // Hair-specific
  const hairItems: { label: string; value: React.ReactNode }[] = [];
  if (cosing?.hairFunctions && cosing.hairFunctions.length > 0) {
    hairItems.push({
      label: tt('ingredient.hairFunctions', 'Функции для волос', 'Hair functions'),
      value: cosing.hairFunctions.map((h) => functionLabel(lang, h)).join(', '),
    });
  }
  if (cosing?.scalpIrritant) {
    hairItems.push({
      label: tt('ingredient.scalpIrritant', 'Раздражает кожу головы', 'Irritates scalp'),
      value: <span className="text-amber-600">{yes}</span>,
    });
  }
  if (cosing?.sulfateFree) {
    hairItems.push({
      label: tt('ingredient.sulfateFree', 'Без сульфатов', 'Sulfate-free'),
      value: <span className="text-emerald-600">{yes}</span>,
    });
  }
  if (cosing?.waterSoluble) {
    hairItems.push({
      label: tt('ingredient.waterSoluble', 'Водорастворимый', 'Water-soluble'),
      value: <span className="text-emerald-600">{yes}</span>,
    });
  }
  if (cosing?.filmForming) {
    hairItems.push({
      label: tt('ingredient.filmForming', 'Образует плёнку', 'Film-forming'),
      value: yes,
    });
  }
  if (cosing?.dhtBlocker) {
    hairItems.push({
      label: tt('ingredient.dhtBlocker', 'Блокирует DHT', 'Blocks DHT'),
      value: (
        <span className="flex items-center gap-1 text-emerald-600">
          <Shield size={12} /> {yes}
        </span>
      ),
    });
  }
  if (cosing?.proteinSensitive) {
    hairItems.push({
      label: tt('ingredient.proteinSensitive', 'Чувствителен к протеинам', 'Protein-sensitive'),
      value: yes,
    });
  }
  if (cosing?.fungalScalpSafe === true) {
    hairItems.push({
      label: tt('ingredient.fungalSafe', 'Безопасен для грибковой кожи', 'Fungal-safe'),
      value: (
        <span className="flex items-center gap-1 text-emerald-600">
          <CheckCircle2 size={12} /> {yes}
        </span>
      ),
    });
  }
  if (cosing?.fungalScalpSafe === false) {
    hairItems.push({
      label: tt('ingredient.fungalUnsafe', 'Безопасен для грибковой кожи', 'Fungal-safe'),
      value: <span className="text-amber-600">{no}</span>,
    });
  }
  if (hairItems.length > 0) {
    sections.push({
      title: tt('ingredient.hairSection', 'Для волос', 'For hair'),
      items: hairItems,
    });
  }

  const mechanism =
    lang === 'en' ? (overlay?.mechanismEn ?? overlay?.mechanismRu) : overlay?.mechanismRu;
  const usageTiming =
    lang === 'en' ? (overlay?.usageTimingEn ?? overlay?.usageTiming) : overlay?.usageTiming;
  const foundIn = lang === 'en' ? (overlay?.foundInEn ?? overlay?.foundInRu) : overlay?.foundInRu;
  const action = lang === 'en' ? (overlay?.actionEn ?? overlay?.actionRu) : overlay?.actionRu;
  const bestFor = overlay?.bestFor ?? [];
  const avoidIf = overlay?.avoidIf ?? [];
  const conflicts = enriched.conflicts ?? [];
  const synergies = enriched.synergies ?? [];

  return (
    <div className="bg-background pb-safe-10 flex flex-1 flex-col overflow-y-auto">
      {/* Header */}
      <div className="bg-background/95 border-border-main/50 pt-safe-4 sticky top-0 z-20 flex items-center gap-3 border-b px-4 pb-3 backdrop-blur-sm">
        <button
          onClick={() => navigate(-1)}
          className="bg-surface-secondary text-text-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl active:opacity-70"
          aria-label={tt('common.back', 'Назад', 'Back')}
        >
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-text-primary truncate font-sans text-[16px] font-semibold">
            {displayName}
          </h1>
          {lang === 'ru' && getRuIngredientDisplayName(enriched.name) && (
            <p className="text-text-tertiary truncate font-sans text-[11px]">{enriched.name}</p>
          )}
        </div>
      </div>

      <div className="space-y-4 px-4 pt-4">
        {/* Source tier badge (honest provenance) — общий компонент (Ступень 3) */}
        <EvidenceTierBadge tier={tier} language={profile.language} />

        {/* Rating badge — only meaningful for expert-curated entries */}
        <div className={`rounded-2xl border p-4 ${rc.bg} ${rc.border}`}>
          <div className="flex items-center gap-3">
            <div className={rc.color}>{rc.icon}</div>
            <div>
              <p className={`font-sans text-[15px] font-semibold ${rc.color}`}>{rc.label}</p>
              <p className="text-text-tertiary mt-0.5 font-sans text-[12px]">
                {isExpert
                  ? tt('ingredient.verified', 'Проверено экспертами', 'Expert-verified')
                  : tt(
                      'ingredient.registryOnlyNote',
                      'Данные из реестра COSING без экспертной оценки безопасности',
                      'Data from the COSING registry without expert safety review',
                    )}
              </p>
              {/* Утверждение «проверено экспертами» обязано быть проверяемым: в
                  оверлее знаний у всех 685 записей заполнено поле source (CIR,
                  PMC-идентификаторы), но до этой правки оно нигде не
                  показывалось — пользователь видел голословный бейдж. */}
              {overlay?.source && (
                <p
                  className="text-text-tertiary mt-1.5 font-sans text-[11px] leading-snug"
                  data-testid="ingredient-source"
                >
                  {tt('ingredient.sourceLabel', 'Источник', 'Source')}
                  {overlay.evidenceGrade ? ` (${overlay.evidenceGrade})` : ''}: {overlay.source}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Description */}
        {enriched.description && (
          <div className="bg-surface border-border-main rounded-2xl border p-4">
            <p className="text-text-secondary font-sans text-[13px] leading-relaxed">
              {enriched.description}
            </p>
          </div>
        )}

        {/* Mechanism of action */}
        {mechanism && (
          <div className="bg-surface border-border-main rounded-2xl border p-4">
            <p className="text-text-tertiary mb-2 font-sans text-[12px] font-medium tracking-wide uppercase">
              {tt('ingredient.mechanism', 'Как работает', 'How it works')}
            </p>
            <p className="text-text-secondary font-sans text-[13px] leading-relaxed">{mechanism}</p>
          </div>
        )}

        {/* Functions tags */}
        {enriched.functions.length > 0 && (
          <div className="bg-surface border-border-main rounded-2xl border p-4">
            <p className="text-text-tertiary mb-2 font-sans text-[12px] font-medium tracking-wide uppercase">
              {tt('cosmeticBag.ingredientDetail.functions', 'Функции', 'Functions')}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {enriched.functions.map((f) => (
                <span
                  key={f}
                  className="bg-primary/10 text-primary rounded-lg px-2.5 py-1 font-sans text-[12px]"
                >
                  {ingredientFunctionLabel(profile.language, f)}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Best for / Avoid if */}
        {(bestFor.length > 0 || avoidIf.length > 0) && (
          <div className="grid grid-cols-1 gap-3">
            {bestFor.length > 0 && (
              <div className="bg-surface border-border-main rounded-2xl border p-4">
                <p className="text-text-tertiary mb-2 flex items-center gap-1.5 font-sans text-[12px] font-medium tracking-wide uppercase">
                  <Target size={13} className="text-status-good" />
                  {tt('ingredient.bestFor', 'Подходит для', 'Best for')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {bestFor.map((b) => (
                    <span
                      key={b}
                      className="bg-status-good-light text-status-good rounded-lg px-2.5 py-1 font-sans text-[12px]"
                    >
                      {concernOrFunctionLabel(lang, b)}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {avoidIf.length > 0 && (
              <div className="bg-surface border-border-main rounded-2xl border p-4">
                <p className="text-text-tertiary mb-2 flex items-center gap-1.5 font-sans text-[12px] font-medium tracking-wide uppercase">
                  <Ban size={13} className="text-status-warning" />
                  {tt('ingredient.avoidIf', 'Избегать, если', 'Avoid if')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {avoidIf.map((a) => (
                    <span
                      key={a}
                      className="bg-status-warning-light text-status-warning rounded-lg px-2.5 py-1 font-sans text-[12px]"
                    >
                      {concernOrFunctionLabel(lang, a)}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Conflicts & Synergies — общий компонент (Ступень 3) */}
        <IngredientInteractions
          conflicts={conflicts}
          synergies={synergies}
          language={profile.language}
        />

        {/* Usage timing / found in / action */}
        {(usageTiming || foundIn || action) && (
          <div className="bg-surface border-border-main space-y-2 rounded-2xl border p-4">
            {usageTiming && (
              <p className="text-text-secondary flex items-start gap-2 font-sans text-[12px] leading-relaxed">
                <Clock size={13} className="text-primary mt-0.5 shrink-0" />
                <span>{usageTiming}</span>
              </p>
            )}
            {foundIn && (
              <p className="text-text-secondary font-sans text-[12px] leading-relaxed">
                <span className="text-text-tertiary">
                  {tt('ingredient.foundIn', 'Встречается в:', 'Found in:')}
                </span>{' '}
                {foundIn}
              </p>
            )}
            {action && (
              <p className="text-text-secondary font-sans text-[12px] leading-relaxed">
                <span className="text-text-tertiary">
                  {tt('ingredient.action', 'Что делать:', 'What to do:')}
                </span>{' '}
                {action}
              </p>
            )}
          </div>
        )}

        {/* Sections (basic / safety / hair) */}
        {sections.map((section) =>
          section.items.length > 0 ? (
            <div
              key={section.title}
              className="bg-surface border-border-main overflow-hidden rounded-2xl border"
            >
              <div className="border-border-main/50 border-b px-4 py-3">
                <p className="text-text-tertiary font-sans text-[12px] font-medium tracking-wide uppercase">
                  {section.title}
                </p>
              </div>
              <div className="divide-border-main/30 divide-y">
                {section.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-start justify-between gap-3 px-4 py-3"
                  >
                    <span className="text-text-secondary shrink-0 font-sans text-[13px]">
                      {item.label}
                    </span>
                    <span className="text-text-primary min-w-0 text-right font-sans text-[13px] break-words">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null,
        )}

        {/* Notes */}
        {cosing?.notes && (
          <div className="bg-primary/5 border-primary/10 rounded-2xl border p-4">
            <div className="mb-2 flex items-center gap-2">
              <Sparkles size={14} className="text-primary" />
              <p className="text-text-tertiary font-sans text-[12px] font-medium tracking-wide uppercase">
                {tt('ingredient.notes', 'Примечания', 'Notes')}
              </p>
            </div>
            <p className="text-text-secondary font-sans text-[12px] leading-relaxed">
              {cosing.notes}
            </p>
          </div>
        )}

        {/* Aliases */}
        {cosing?.aliases && cosing.aliases.length > 0 && (
          <div className="bg-surface border-border-main rounded-2xl border p-4">
            <p className="text-text-tertiary mb-2 font-sans text-[12px] font-medium tracking-wide uppercase">
              {tt('ingredient.aliases', 'Синонимы', 'Synonyms')}
            </p>
            <p className="text-text-secondary font-sans text-[12px]">{cosing.aliases.join(', ')}</p>
          </div>
        )}

        <p
          data-testid="medical-disclaimer"
          className="text-text-tertiary px-2 pt-1 text-center font-sans text-[11px] leading-relaxed"
        >
          {tt(
            'legal.inlineDisclaimer',
            'Анализ носит справочный характер и не заменяет консультацию дерматолога. Реакция кожи индивидуальна.',
            'For informational purposes only — not medical advice or a substitute for a dermatologist. Individual reactions vary.',
          )}
        </p>
      </div>
    </div>
  );
}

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
} from 'lucide-react';
import { useTranslation, ingredientCategoryLabel, ingredientFunctionLabel } from '../i18n';
import { useAppStore } from '../store';
import { findIngredientByName } from '../services/ingredientDbService';
import { getRuIngredientDisplayName } from '../services/ruIngredientNames';
import { IngredientDBEntry } from '../data/ingredientsDatabase';
import { EmptyState } from '../components/common';

export function IngredientDetailScreen() {
  const { name } = useParams<{ name: string }>();
  const navigate = useNavigate();
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  const [ingredient, setIngredient] = useState<IngredientDBEntry | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!name) {
      setLoading(false);
      return;
    }
    setLoading(true);
    findIngredientByName(decodeURIComponent(name))
      .then((entry) => setIngredient(entry))
      .finally(() => setLoading(false));
  }, [name]);

  if (loading) {
    return (
      <div className="bg-background flex flex-1 items-center justify-center">
        <Loader2 size={24} className="text-primary animate-spin" />
      </div>
    );
  }

  if (!ingredient) {
    return (
      <div className="bg-background flex flex-1 flex-col">
        <div className="bg-background/95 border-border-main/50 sticky top-0 z-20 border-b px-4 pt-4 pb-3 backdrop-blur-sm">
          <button
            onClick={() => navigate(-1)}
            className="bg-surface-secondary text-text-secondary flex h-9 w-9 items-center justify-center rounded-xl"
          >
            <ArrowLeft size={18} />
          </button>
        </div>
        <div className="flex flex-1 items-center justify-center px-4">
          <EmptyState
            icon={FlaskConical}
            title={t('ingredient.notFound') || 'Ингредиент не найден'}
            description={
              t('ingredient.notFoundDesc') || 'Проверьте название или воспользуйтесь поиском'
            }
            actionLabel={t('common.search') || 'Поиск'}
            onAction={() => navigate('/search')}
          />
        </div>
      </div>
    );
  }

  const ratingConfig: Record<
    string,
    { color: string; bg: string; border: string; icon: React.ReactNode; label: string }
  > = {
    good: {
      color: 'text-emerald-700',
      bg: 'bg-emerald-50',
      border: 'border-emerald-200',
      icon: <CheckCircle2 size={18} />,
      label: t('ingredient.ratingGood') || 'Безопасен',
    },
    warning: {
      color: 'text-amber-700',
      bg: 'bg-amber-50',
      border: 'border-amber-200',
      icon: <AlertTriangle size={18} />,
      label: t('ingredient.ratingWarning') || 'Осторожно',
    },
    bad: {
      color: 'text-red-700',
      bg: 'bg-red-50',
      border: 'border-red-200',
      icon: <XCircle size={18} />,
      label: t('ingredient.ratingBad') || 'Опасен',
    },
    unknown: {
      color: 'text-text-tertiary',
      bg: 'bg-surface-secondary',
      border: 'border-border-light',
      icon: <Info size={18} />,
      label: t('ingredient.ratingUnknown') || 'Неизвестно',
    },
  };

  const rc = ratingConfig[ingredient.rating] || ratingConfig.unknown;
  const pregnancyItem =
    ingredient.pregnancySafe === true
      ? {
          label: t('cosmeticBag.ingredientDetail.pregnancy') || 'Беременность',
          value: (
            <span className="flex items-center gap-1 text-emerald-600">
              <Baby size={12} /> {t('cosmeticBag.ingredientDetail.pregnancySafe')}
            </span>
          ),
        }
      : ingredient.pregnancySafe === false
        ? {
            label: t('cosmeticBag.ingredientDetail.pregnancy') || 'Беременность',
            value: (
              <span className="flex items-center gap-1 text-amber-600">
                <AlertTriangle size={12} /> {t('cosmeticBag.ingredientDetail.pregnancyCaution')}
              </span>
            ),
          }
        : {
            label: t('cosmeticBag.ingredientDetail.pregnancy') || 'Беременность',
            value: (
              <span className="text-text-secondary flex items-center gap-1">
                <Info size={12} /> {t('cosmeticBag.ingredientDetail.pregnancyUnknown')}
              </span>
            ),
          };

  const sections: { title: string; items: { label: string; value: string | React.ReactNode }[] }[] =
    [];

  // Basic info
  sections.push({
    title: t('ingredient.basicInfo') || 'Основная информация',
    items: [
      {
        label: t('ingredient.category') || 'Категория',
        value: ingredientCategoryLabel(profile.language, ingredient.category),
      },
      ...(ingredient.typicalConcentration
        ? [
            {
              label: t('cosmeticBag.ingredientDetail.typical') || 'Типичная концентрация',
              value: ingredient.typicalConcentration,
            },
          ]
        : []),
      ...(ingredient.comedogenic != null
        ? [
            {
              label: t('cosmeticBag.ingredientDetail.comedogenic') || 'Комедогенность',
              value: `${ingredient.comedogenic}/5`,
            },
          ]
        : []),
    ],
  });

  // Safety
  sections.push({
    title: t('ingredient.safety') || 'Безопасность',
    items: [
      pregnancyItem,
      ...(ingredient.allergenFlag
        ? [
            {
              label: t('cosmeticBag.ingredientDetail.allergen') || 'Аллерген',
              value: (
                <span className="flex items-center gap-1 text-red-600">
                  <AlertTriangle size={12} /> Да
                </span>
              ),
            },
          ]
        : []),
      ...(ingredient.endocrineDisruptor
        ? [
            {
              label: t('cosmeticBag.ingredientDetail.endocrine') || 'Эндокринный',
              value: (
                <span className="flex items-center gap-1 text-amber-600">
                  <AlertTriangle size={12} /> Да
                </span>
              ),
            },
          ]
        : []),
      ...(ingredient.carcinogenFlag
        ? [
            {
              label: t('ingredient.carcinogen') || 'Канцероген',
              value: (
                <span className="flex items-center gap-1 text-red-600">
                  <XCircle size={12} /> Да
                </span>
              ),
            },
          ]
        : []),
    ],
  });

  // Hair-specific (Phase 4+)
  const hairItems: { label: string; value: string | React.ReactNode }[] = [];
  if (ingredient.hairFunctions && ingredient.hairFunctions.length > 0) {
    hairItems.push({
      label: t('ingredient.hairFunctions') || 'Функции для волос',
      value: ingredient.hairFunctions.join(', '),
    });
  }
  if (ingredient.scalpIrritant) {
    hairItems.push({
      label: t('ingredient.scalpIrritant') || 'Раздражает кожу головы',
      value: <span className="text-amber-600">Да</span>,
    });
  }
  if (ingredient.sulfateFree) {
    hairItems.push({
      label: t('ingredient.sulfateFree') || 'Без сульфатов',
      value: <span className="text-emerald-600">Да</span>,
    });
  }
  if (ingredient.waterSoluble) {
    hairItems.push({
      label: t('ingredient.waterSoluble') || 'Водорастворимый',
      value: <span className="text-emerald-600">Да</span>,
    });
  }
  if (ingredient.filmForming) {
    hairItems.push({ label: t('ingredient.filmForming') || 'Образует плёнку', value: 'Да' });
  }
  if (ingredient.dhtBlocker) {
    hairItems.push({
      label: t('ingredient.dhtBlocker') || 'Блокирует DHT',
      value: (
        <span className="flex items-center gap-1 text-emerald-600">
          <Shield size={12} /> Да
        </span>
      ),
    });
  }
  if (ingredient.proteinSensitive) {
    hairItems.push({
      label: t('ingredient.proteinSensitive') || 'Чувствителен к протеинам',
      value: 'Да',
    });
  }
  if (ingredient.fungalScalpSafe === true) {
    hairItems.push({
      label: t('ingredient.fungalSafe') || 'Безопасен для грибковой кожи',
      value: (
        <span className="flex items-center gap-1 text-emerald-600">
          <CheckCircle2 size={12} /> Да
        </span>
      ),
    });
  }
  if (ingredient.fungalScalpSafe === false) {
    hairItems.push({
      label: t('ingredient.fungalUnsafe') || 'Безопасен для грибковой кожи',
      value: <span className="text-amber-600">Нет</span>,
    });
  }
  if (hairItems.length > 0) {
    sections.push({ title: t('ingredient.hairSection') || 'Для волос', items: hairItems });
  }

  return (
    <div className="bg-background flex flex-1 flex-col overflow-y-auto pb-6">
      {/* Header */}
      <div className="bg-background/95 border-border-main/50 sticky top-0 z-20 flex items-center gap-3 border-b px-4 pt-4 pb-3 backdrop-blur-sm">
        <button
          onClick={() => navigate(-1)}
          className="bg-surface-secondary text-text-secondary flex h-9 w-9 shrink-0 items-center justify-center rounded-xl active:opacity-70"
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="text-text-primary truncate font-sans text-[16px] font-semibold">
            {profile.language === 'ru'
              ? (getRuIngredientDisplayName(ingredient.name) ?? ingredient.name)
              : ingredient.name}
          </h1>
          {profile.language === 'ru' && getRuIngredientDisplayName(ingredient.name) && (
            <p className="text-text-tertiary truncate font-sans text-[11px]">{ingredient.name}</p>
          )}
        </div>
      </div>

      <div className="space-y-4 px-4 pt-4">
        {/* Rating badge */}
        <div className={`rounded-2xl border p-4 ${rc.bg} ${rc.border}`}>
          <div className="flex items-center gap-3">
            <div className={`${rc.color}`}>{rc.icon}</div>
            <div>
              <p className={`font-sans text-[15px] font-semibold ${rc.color}`}>{rc.label}</p>
              <p className="text-text-tertiary mt-0.5 font-sans text-[12px]">
                {ingredient.verified
                  ? t('ingredient.verified') || 'Проверено экспертами'
                  : t('ingredient.unverified') || 'Не проверено'}
              </p>
            </div>
          </div>
        </div>

        {/* Description */}
        {ingredient.description && (
          <div className="bg-surface border-border-main rounded-2xl border p-4">
            <p className="text-text-secondary font-sans text-[13px] leading-relaxed">
              {ingredient.description}
            </p>
          </div>
        )}

        {/* Functions tags */}
        {ingredient.functions.length > 0 && (
          <div className="bg-surface border-border-main rounded-2xl border p-4">
            <p className="text-text-tertiary mb-2 font-sans text-[12px] font-medium tracking-wide uppercase">
              {t('cosmeticBag.ingredientDetail.functions') || 'Функции'}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ingredient.functions.map((f) => (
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

        {/* Sections */}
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
                    <span className="text-text-primary text-right font-sans text-[13px]">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null,
        )}

        {/* Notes */}
        {ingredient.notes && (
          <div className="bg-primary/5 border-primary/10 rounded-2xl border p-4">
            <div className="mb-2 flex items-center gap-2">
              <Sparkles size={14} className="text-primary" />
              <p className="text-text-tertiary font-sans text-[12px] font-medium tracking-wide uppercase">
                {t('ingredient.notes') || 'Примечания'}
              </p>
            </div>
            <p className="text-text-secondary font-sans text-[12px] leading-relaxed">
              {ingredient.notes}
            </p>
          </div>
        )}

        {/* Aliases */}
        {ingredient.aliases.length > 0 && (
          <div className="bg-surface border-border-main rounded-2xl border p-4">
            <p className="text-text-tertiary mb-2 font-sans text-[12px] font-medium tracking-wide uppercase">
              {t('ingredient.aliases') || 'Синонимы'}
            </p>
            <p className="text-text-secondary font-sans text-[12px]">
              {ingredient.aliases.join(', ')}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

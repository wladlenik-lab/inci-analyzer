import React from 'react';
import {
  ChevronLeft,
  HelpCircle,
  Droplets,
  Pipette,
  Shield,
  Sun,
  Sparkles,
  Eye,
  FlaskConical,
  RefreshCw,
  Leaf,
  Flower2,
  TrendingUp,
  Target,
  Layers,
  Stethoscope,
  Brush,
  CircleDot,
  type LucideIcon,
} from 'lucide-react';
import { useAppStore } from '../store';
import { FACE_CATEGORIES, HAIR_CATEGORIES } from '../constants/categories';
import { useTranslation } from '../i18n';
import { useNavigate } from 'react-router';

// PERF FIX: previously this file did `import * as Icons from 'lucide-react'`
// which pulled the ENTIRE lucide library (~800KB minified) into the chunk
// because Rollup can't tree-shake namespace imports. We hand-pick only the
// icons actually referenced in categories.ts.
const ICON_MAP: Record<string, LucideIcon> = {
  Droplets,
  Pipette,
  Shield,
  Sun,
  Sparkles,
  Eye,
  FlaskConical,
  RefreshCw,
  Leaf,
  Flower2,
  TrendingUp,
  Target,
  Layers,
  Stethoscope,
  Brush,
  // FE-04: «Пэды для лица» ссылаются на CircleDot — без него рендерился '?'.
  CircleDot,
};

export function SubcategoryScreen() {
  const { selectedCategory, selectSubcategory, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  // FE-04: категория персистится в сторе; для прямого захода без выбора
  // дефолт — лицо (основной сценарий), а не молчаливые волосы.
  const category = selectedCategory ?? 'face';
  const categories = category === 'face' ? FACE_CATEGORIES : HAIR_CATEGORIES;
  const title = category === 'face' ? t('subcategory.faceCare') : t('subcategory.hairCare');

  return (
    <div className="bg-background flex min-h-0 flex-1 flex-col">
      {/* Header */}
      <div className="relative flex h-14 shrink-0 items-center px-2 pt-4">
        <button
          onClick={() => navigate('/')}
          aria-label={t('common.back')}
          className="absolute left-2 z-10 flex h-11 w-11 items-center justify-center active:opacity-50"
        >
          <ChevronLeft size={24} className="text-text-primary" />
        </button>
        <div className="flex-1 text-center">
          <h1 className="text-text-primary font-sans text-[18px] font-semibold">{title}</h1>
          <p className="text-text-secondary font-sans text-[13px]">{t('subcategory.selectType')}</p>
        </div>
      </div>

      {/* Grid */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 pb-12">
        <div className="grid grid-cols-2 gap-3">
          {categories.map((cat) => {
            const Icon = ICON_MAP[cat.icon] || HelpCircle;
            return (
              <button
                key={cat.id}
                onClick={() => {
                  selectSubcategory(cat);
                  navigate('/input');
                }}
                className="bg-surface border-border-main flex min-h-27.5 flex-col items-start rounded-2xl border p-4 text-left shadow-sm transition-transform active:scale-95"
              >
                <Icon size={28} className="text-primary mb-2 shrink-0" />
                <h3 className="text-text-primary mb-1 font-sans text-[15px] leading-tight font-semibold">
                  {t(`categories.${cat.id}.title`)}
                </h3>
                <p className="text-primary font-sans text-[12px] leading-tight">
                  {t(`categories.${cat.id}.description`)}
                </p>
              </button>
            );
          })}
        </div>

        {/* Universal Analysis Button */}
        <div className="mt-10 mb-6 flex justify-center">
          <button
            onClick={() => {
              selectSubcategory({
                id: 'universal',
                title: t('subcategory.universalAnalysis'),
                description: '',
                icon: '',
                type: selectedCategory || 'face',
              });
              navigate('/input');
            }}
            className="text-primary font-sans text-[15px] font-medium transition-opacity active:opacity-50"
          >
            {t('subcategory.otherProduct')} &rarr; {t('subcategory.universalAnalysis')}
          </button>
        </div>
      </div>
    </div>
  );
}

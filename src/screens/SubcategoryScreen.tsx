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
  type LucideIcon,
} from 'lucide-react';
import { useAppStore } from '../store';
import { FACE_CATEGORIES, HAIR_CATEGORIES } from '../constants/categories';
import { useTranslation } from '../i18n';
import { useNavigate } from 'react-router-dom';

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
};

export function SubcategoryScreen() {
  const { selectedCategory, selectSubcategory, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  const categories = selectedCategory === 'face' ? FACE_CATEGORIES : HAIR_CATEGORIES;
  const title = selectedCategory === 'face' ? t('subcategory.faceCare') : t('subcategory.hairCare');

  return (
    <div className="flex-1 flex flex-col bg-background min-h-0">
      {/* Header */}
      <div className="pt-4 px-2 flex items-center relative h-14 shrink-0">
        <button 
          onClick={() => navigate('/')}
          className="w-11 h-11 flex items-center justify-center active:opacity-50 absolute left-2 z-10"
        >
          <ChevronLeft size={24} className="text-text-primary" />
        </button>
        <div className="flex-1 text-center">
          <h1 className="font-sans font-semibold text-[18px] text-text-primary">{title}</h1>
          <p className="font-sans text-[13px] text-text-secondary">{t('subcategory.selectType')}</p>
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto p-4 pb-12 min-h-0">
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
                className="h-[110px] bg-surface border border-border-main rounded-2xl p-4 shadow-sm flex flex-col items-start text-left active:scale-95 transition-transform"
              >
                <Icon size={28} className="text-primary mb-2" />
                <h3 className="font-sans font-semibold text-[15px] text-text-primary mb-1 leading-tight">{t(`categories.${cat.id}.title` as any)}</h3>
                <p className="font-sans text-[12px] text-primary leading-tight">{t(`categories.${cat.id}.description` as any)}</p>
              </button>
            );
          })}
        </div>

        {/* Universal Analysis Button */}
        <div className="mt-10 mb-6 flex justify-center">
          <button
            onClick={() => {
              selectSubcategory({ id: 'universal', title: t('subcategory.universalAnalysis'), description: '', icon: '', type: selectedCategory || 'face' });
              navigate('/input');
            }}
            className="font-sans font-medium text-[15px] text-[#2A9D8F] active:opacity-50 transition-opacity"
          >
            {t('subcategory.otherProduct')} &rarr; {t('subcategory.universalAnalysis')}
          </button>
        </div>
      </div>
    </div>
  );
}


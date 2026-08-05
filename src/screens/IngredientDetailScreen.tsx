import React, { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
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
} from "lucide-react";
import { useTranslation, ingredientCategoryLabel, ingredientFunctionLabel } from "../i18n";
import { useAppStore } from "../store";
import { findIngredientByName } from "../services/ingredientDbService";
import { IngredientDBEntry } from "../data/ingredientsDatabase";
import { EmptyState } from "../components/common";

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
      <div className="flex-1 flex items-center justify-center bg-background">
        <Loader2 size={24} className="text-primary animate-spin" />
      </div>
    );
  }

  if (!ingredient) {
    return (
      <div className="flex-1 flex flex-col bg-background">
        <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm px-4 pt-4 pb-3 border-b border-border-main/50">
          <button
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-xl bg-surface-secondary flex items-center justify-center text-text-secondary"
          >
            <ArrowLeft size={18} />
          </button>
        </div>
        <div className="flex-1 flex items-center justify-center px-4">
          <EmptyState
            icon={FlaskConical}
            title={t("ingredient.notFound") || "Ингредиент не найден"}
            description={t("ingredient.notFoundDesc") || "Проверьте название или воспользуйтесь поиском"}
            actionLabel={t("common.search") || "Поиск"}
            onAction={() => navigate("/search")}
          />
        </div>
      </div>
    );
  }

  const ratingConfig: Record<string, { color: string; bg: string; border: string; icon: React.ReactNode; label: string }> = {
    good: {
      color: "text-emerald-700",
      bg: "bg-emerald-50",
      border: "border-emerald-200",
      icon: <CheckCircle2 size={18} />,
      label: t("ingredient.ratingGood") || "Безопасен",
    },
    warning: {
      color: "text-amber-700",
      bg: "bg-amber-50",
      border: "border-amber-200",
      icon: <AlertTriangle size={18} />,
      label: t("ingredient.ratingWarning") || "Осторожно",
    },
    bad: {
      color: "text-red-700",
      bg: "bg-red-50",
      border: "border-red-200",
      icon: <XCircle size={18} />,
      label: t("ingredient.ratingBad") || "Опасен",
    },
    unknown: {
      color: "text-text-tertiary",
      bg: "bg-surface-secondary",
      border: "border-border-light",
      icon: <Info size={18} />,
      label: t("ingredient.ratingUnknown") || "Неизвестно",
    },
  };

  const rc = ratingConfig[ingredient.rating] || ratingConfig.unknown;
  const pregnancyItem =
    ingredient.pregnancySafe === true ? {
      label: t("cosmeticBag.ingredientDetail.pregnancy") || "Беременность",
      value: <span className="text-emerald-600 flex items-center gap-1"><Baby size={12} /> {t("cosmeticBag.ingredientDetail.pregnancySafe")}</span>,
    } : ingredient.pregnancySafe === false ? {
      label: t("cosmeticBag.ingredientDetail.pregnancy") || "Беременность",
      value: <span className="text-amber-600 flex items-center gap-1"><AlertTriangle size={12} /> {t("cosmeticBag.ingredientDetail.pregnancyCaution")}</span>,
    } : {
      label: t("cosmeticBag.ingredientDetail.pregnancy") || "Беременность",
      value: <span className="text-text-secondary flex items-center gap-1"><Info size={12} /> {t("cosmeticBag.ingredientDetail.pregnancyUnknown")}</span>,
    };

  const sections: { title: string; items: { label: string; value: string | React.ReactNode }[] }[] = [];

  // Basic info
  sections.push({
    title: t("ingredient.basicInfo") || "Основная информация",
    items: [
      { label: t("ingredient.category") || "Категория", value: ingredientCategoryLabel(profile.language, ingredient.category) },
      ...(ingredient.typicalConcentration ? [{ label: t("cosmeticBag.ingredientDetail.typical") || "Типичная концентрация", value: ingredient.typicalConcentration }] : []),
      ...(ingredient.comedogenic != null ? [{ label: t("cosmeticBag.ingredientDetail.comedogenic") || "Комедогенность", value: `${ingredient.comedogenic}/5` }] : []),
    ],
  });

  // Safety
  sections.push({
    title: t("ingredient.safety") || "Безопасность",
    items: [
      pregnancyItem,
      ...(ingredient.allergenFlag ? [{ label: t("cosmeticBag.ingredientDetail.allergen") || "Аллерген", value: <span className="text-red-600 flex items-center gap-1"><AlertTriangle size={12} /> Да</span> }] : []),
      ...(ingredient.endocrineDisruptor ? [{ label: t("cosmeticBag.ingredientDetail.endocrine") || "Эндокринный", value: <span className="text-amber-600 flex items-center gap-1"><AlertTriangle size={12} /> Да</span> }] : []),
      ...(ingredient.carcinogenFlag ? [{ label: t("ingredient.carcinogen") || "Канцероген", value: <span className="text-red-600 flex items-center gap-1"><XCircle size={12} /> Да</span> }] : []),
    ],
  });

  // Hair-specific (Phase 4+)
  const hairItems: { label: string; value: string | React.ReactNode }[] = [];
  if (ingredient.hairFunctions && ingredient.hairFunctions.length > 0) {
    hairItems.push({ label: t("ingredient.hairFunctions") || "Функции для волос", value: ingredient.hairFunctions.join(", ") });
  }
  if (ingredient.scalpIrritant) {
    hairItems.push({ label: t("ingredient.scalpIrritant") || "Раздражает кожу головы", value: <span className="text-amber-600">Да</span> });
  }
  if (ingredient.sulfateFree) {
    hairItems.push({ label: t("ingredient.sulfateFree") || "Без сульфатов", value: <span className="text-emerald-600">Да</span> });
  }
  if (ingredient.waterSoluble) {
    hairItems.push({ label: t("ingredient.waterSoluble") || "Водорастворимый", value: <span className="text-emerald-600">Да</span> });
  }
  if (ingredient.filmForming) {
    hairItems.push({ label: t("ingredient.filmForming") || "Образует плёнку", value: "Да" });
  }
  if (ingredient.dhtBlocker) {
    hairItems.push({ label: t("ingredient.dhtBlocker") || "Блокирует DHT", value: <span className="text-emerald-600 flex items-center gap-1"><Shield size={12} /> Да</span> });
  }
  if (ingredient.proteinSensitive) {
    hairItems.push({ label: t("ingredient.proteinSensitive") || "Чувствителен к протеинам", value: "Да" });
  }
  if (ingredient.fungalScalpSafe === true) {
    hairItems.push({ label: t("ingredient.fungalSafe") || "Безопасен для грибковой кожи", value: <span className="text-emerald-600 flex items-center gap-1"><CheckCircle2 size={12} /> Да</span> });
  }
  if (ingredient.fungalScalpSafe === false) {
    hairItems.push({ label: t("ingredient.fungalUnsafe") || "Безопасен для грибковой кожи", value: <span className="text-amber-600">Нет</span> });
  }
  if (hairItems.length > 0) {
    sections.push({ title: t("ingredient.hairSection") || "Для волос", items: hairItems });
  }

  return (
    <div className="flex-1 flex flex-col bg-background overflow-y-auto pb-6">
      {/* Header */}
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm px-4 pt-4 pb-3 border-b border-border-main/50 flex items-center gap-3">
        <button
          onClick={() => navigate(-1)}
          className="w-9 h-9 rounded-xl bg-surface-secondary flex items-center justify-center text-text-secondary active:opacity-70 shrink-0"
          aria-label="Back"
        >
          <ArrowLeft size={18} />
        </button>
        <h1 className="font-sans font-semibold text-[16px] text-text-primary truncate">
          {ingredient.name}
        </h1>
      </div>

      <div className="px-4 pt-4 space-y-4">
        {/* Rating badge */}
        <div className={`rounded-2xl border p-4 ${rc.bg} ${rc.border}`}>
          <div className="flex items-center gap-3">
            <div className={`${rc.color}`}>{rc.icon}</div>
            <div>
              <p className={`font-sans font-semibold text-[15px] ${rc.color}`}>
                {rc.label}
              </p>
              <p className="font-sans text-[12px] text-text-tertiary mt-0.5">
                {ingredient.verified ? t("ingredient.verified") || "Проверено экспертами" : t("ingredient.unverified") || "Не проверено"}
              </p>
            </div>
          </div>
        </div>

        {/* Description */}
        {ingredient.description && (
          <div className="rounded-2xl bg-surface border border-border-main p-4">
            <p className="font-sans text-[13px] text-text-secondary leading-relaxed">
              {ingredient.description}
            </p>
          </div>
        )}

        {/* Functions tags */}
        {ingredient.functions.length > 0 && (
          <div className="rounded-2xl bg-surface border border-border-main p-4">
            <p className="font-sans text-[12px] font-medium text-text-tertiary uppercase tracking-wide mb-2">
              {t("cosmeticBag.ingredientDetail.functions") || "Функции"}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {ingredient.functions.map((f) => (
                <span
                  key={f}
                  className="px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-[12px] font-sans"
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
            <div key={section.title} className="rounded-2xl bg-surface border border-border-main overflow-hidden">
              <div className="px-4 py-3 border-b border-border-main/50">
                <p className="font-sans text-[12px] font-medium text-text-tertiary uppercase tracking-wide">
                  {section.title}
                </p>
              </div>
              <div className="divide-y divide-border-main/30">
                {section.items.map((item) => (
                  <div key={item.label} className="px-4 py-3 flex items-start justify-between gap-3">
                    <span className="font-sans text-[13px] text-text-secondary shrink-0">
                      {item.label}
                    </span>
                    <span className="font-sans text-[13px] text-text-primary text-right">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null
        )}

        {/* Notes */}
        {ingredient.notes && (
          <div className="rounded-2xl bg-primary/5 border border-primary/10 p-4">
            <div className="flex items-center gap-2 mb-2">
              <Sparkles size={14} className="text-primary" />
              <p className="font-sans text-[12px] font-medium text-text-tertiary uppercase tracking-wide">
                {t("ingredient.notes") || "Примечания"}
              </p>
            </div>
            <p className="font-sans text-[12px] text-text-secondary leading-relaxed">
              {ingredient.notes}
            </p>
          </div>
        )}

        {/* Aliases */}
        {ingredient.aliases.length > 0 && (
          <div className="rounded-2xl bg-surface border border-border-main p-4">
            <p className="font-sans text-[12px] font-medium text-text-tertiary uppercase tracking-wide mb-2">
              {t("ingredient.aliases") || "Синонимы"}
            </p>
            <p className="font-sans text-[12px] text-text-secondary">
              {ingredient.aliases.join(", ")}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

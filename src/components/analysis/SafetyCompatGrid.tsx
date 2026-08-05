import React from "react";
import { clsx } from "clsx";
import {
  Shield,
  Baby,
  AlertOctagon,
  AlertTriangle,
  Sun,
  Target,
  Droplets,
  CheckCircle2,
  XCircle,
  HelpCircle,
} from "lucide-react";
import { useAppStore } from "../../store";
import { useTranslation } from "../../i18n";
import type {
  EndocrineAnalysis,
  SkinTypeFitAnalysis,
  UVFilterAnalysis,
  ProductTypeScore,
} from "../../types";

interface SafetyCompatGridProps {
  warnings?: string[];
  endocrine?: EndocrineAnalysis;
  skinTypeFit?: SkinTypeFitAnalysis;
  uvProtection?: UVFilterAnalysis;
  productFit?: ProductTypeScore;
  isSPF?: boolean;
}

/** Compact status indicator */
function StatusDot({ status }: { status: "good" | "warn" | "bad" | "neutral" }) {
  if (status === "good") return <CheckCircle2 size={16} className="text-emerald-500 shrink-0" />;
  if (status === "warn") return <AlertTriangle size={16} className="text-amber-500 shrink-0" />;
  if (status === "bad") return <XCircle size={16} className="text-red-500 shrink-0" />;
  return <HelpCircle size={16} className="text-gray-400 shrink-0" />;
}

function CompactRow({
  icon: Icon,
  label,
  value,
  status,
  detail,
}: {
  icon: React.ComponentType<{ size: number; className?: string }>;
  label: string;
  value: string;
  status: "good" | "warn" | "bad" | "neutral";
  detail?: string;
}) {
  return (
    <div className="flex items-center gap-3 py-2.5 px-4 border-b border-border-light last:border-0">
      <div className="w-8 h-8 rounded-lg bg-surface-secondary flex items-center justify-center shrink-0">
        <Icon size={15} className="text-text-secondary" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-medium text-text-primary">{label}</div>
        {detail && (
          <div className="text-[11px] text-text-tertiary truncate">{detail}</div>
        )}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <span
          className={clsx(
            "text-[12px] font-semibold",
            status === "good" ? "text-emerald-600" :
            status === "warn" ? "text-amber-600" :
            status === "bad" ? "text-red-600" : "text-text-tertiary"
          )}
        >
          {value}
        </span>
        <StatusDot status={status} />
      </div>
    </div>
  );
}

/**
 * Ф3г: детальная разбивка беременности (списки компонентов, дисклеймер)
 * живёт ТОЛЬКО в ProductSummaryCard. Здесь — компактная строка статуса
 * без дублирующей разбивки; терминология значений — единая с чипом
 * (analysis.pregnancyValue*, Ф3в).
 */
function buildPregnancyRow(
  safety: "safe" | "unsafe" | "unknown",
  checkedCount: number,
  unknownList: string[],
  unsafeList: string[],
  t: (key: string, params?: Record<string, unknown>) => string,
) {
  const hasEvidence = checkedCount > 0 || unknownList.length > 0 || unsafeList.length > 0;

  const value =
    safety === "unsafe"
      ? t("analysis.pregnancyValueNo")
      : safety === "unknown"
        ? hasEvidence
          ? t("analysis.pregnancyValuePartial")
          : t("analysis.pregnancyValueNoData")
        : t("analysis.pregnancyValueYes");
  const status: "good" | "warn" | "bad" | "neutral" =
    safety === "unsafe" ? "bad" : safety === "unknown" ? (hasEvidence ? "warn" : "neutral") : "good";
  const detail =
    safety === "unsafe"
      ? unsafeList.slice(0, 3).join(", ")
      : safety === "unknown" && hasEvidence
        ? t("result.pregnancyBreakdown", { checked: checkedCount, unknown: unknownList.length })
        : safety === "safe"
          ? t("result.pregnancyChecked", { count: checkedCount })
          : undefined;

  return (
    <CompactRow
      key="pregnancy"
      icon={Baby}
      label={t("analysis.pregnancyLabel")}
      value={value}
      status={status}
      detail={detail}
    />
  );
}

export function SafetyCompatGrid({
  warnings = [],
  endocrine,
  skinTypeFit,
  uvProtection,
  productFit,
  isSPF = false,
}: SafetyCompatGridProps) {
  const { profile, currentAnalysis } = useAppStore();
  const { t } = useTranslation(profile.language);

  // Detect BHT / Alcohol from warnings
  const bhtWarning = warnings.some((w) => w.toLowerCase().includes("bht"));
  const alcoholWarning = warnings.some((w) => {
    const l = w.toLowerCase();
    return l.includes("алкогол") || l.includes("спирт") || l.includes("alcohol") || l.includes("denat");
  });
  const pregnancySafety = currentAnalysis?.pregnancySafety ?? "unknown";
  const pregnancyUnknownList = currentAnalysis?.pregnancyUnknownIngredients ?? [];
  const pregnancyUnsafeList = currentAnalysis?.pregnancyUnsafeIngredients ?? [];
  const pregnancyCheckedCount = Math.max(
    0,
    (currentAnalysis?.ingredients?.length ?? 0) - pregnancyUnknownList.length - pregnancyUnsafeList.length,
  );

  // Build rows
  const rows: React.ReactNode[] = [];

  // --- Safety rows ---
  rows.push(
    buildPregnancyRow(
      pregnancySafety,
      pregnancyCheckedCount,
      pregnancyUnknownList,
      pregnancyUnsafeList,
      t as (key: string, params?: Record<string, unknown>) => string,
    ),
  );

  if (endocrine) {
    rows.push(
      <CompactRow
        key="endocrine"
        icon={AlertOctagon}
        label="Эндокринные дизрапторы"
        value={endocrine.hasDisruptors ? `${endocrine.severityScore}/10` : "Нет"}
        status={endocrine.hasDisruptors ? (endocrine.severityScore >= 5 ? "bad" : "warn") : "good"}
        detail={endocrine.hasDisruptors ? endocrine.disruptors.map((d) => d.name).join(", ") : undefined}
      />
    );
  }

  // BHT
  if (bhtWarning) {
    rows.push(
      <CompactRow
        key="bht"
        icon={AlertTriangle}
        label="BHT (антиоксидант)"
        value="Обнаружен"
        status="warn"
      />
    );
  }

  // Alcohol Denat
  if (alcoholWarning) {
    rows.push(
      <CompactRow
        key="alcohol"
        icon={AlertTriangle}
        label="Alcohol Denat"
        value="Обнаружен"
        status="warn"
      />
    );
  }

  // --- Compatibility rows ---
  if (skinTypeFit && profile.skinType) {
    const userScore = skinTypeFit[profile.skinType as keyof Omit<SkinTypeFitAnalysis, 'confidence'>];
    if (userScore) {
      const ratingMap: Record<string, { value: string; status: "good" | "warn" | "bad" | "neutral" }> = {
        excellent: { value: "Отлично", status: "good" },
        good: { value: "Хорошо", status: "good" },
        neutral: { value: "Нейтрально", status: "neutral" },
        poor: { value: "Осторожно", status: "warn" },
        avoid: { value: "Не подходит", status: "bad" },
      };
      const r = ratingMap[userScore.rating] || ratingMap.neutral;
      rows.push(
        <CompactRow
          key="skinfit"
          icon={Droplets}
          label={`Тип кожи (${profile.skinType})`}
          value={r.value}
          status={r.status}
          detail={userScore.contributors.slice(0, 2).map((c) => c.ingredient).join(", ")}
        />
      );
    }
  }

  if (productFit) {
    const fitPct = productFit.fitScore;
    const fitStatus = fitPct >= 70 ? "good" : fitPct >= 40 ? "warn" : "bad";
    rows.push(
      <CompactRow
        key="productfit"
        icon={Target}
        label={t("analysis.productFit") || "Соответствие категории"}
        value={`${fitPct}%`}
        status={fitStatus}
        detail={productFit.summary}
      />
    );
  }

  if (uvProtection && isSPF) {
    const covStatus = uvProtection.coverage === "broad_spectrum" || uvProtection.coverage === "broad_spectrum_mineral"
      ? "good"
      : uvProtection.coverage === "uvb_only" || uvProtection.coverage === "uva_only"
      ? "warn"
      : "bad";
    const covLabel: Record<string, string> = {
      none: "Нет",
      uvb_only: "UVB",
      uva_only: "UVA",
      broad_spectrum: "Широкий спектр",
      broad_spectrum_mineral: "Минеральный",
    };
    rows.push(
      <CompactRow
        key="uv"
        icon={Sun}
        label="UV-защита"
        value={covLabel[uvProtection.coverage] || uvProtection.coverage}
        status={covStatus}
        detail={uvProtection.filters.length > 0 ? uvProtection.filters.map((f) => f.name).join(", ") : undefined}
      />
    );
  }

  if (rows.length === 0) return null;

  return (
    <div className="px-4 pt-4">
      <div className="bg-surface border border-border-main rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-border-light bg-surface-secondary/50 flex items-center gap-2">
          <Shield size={16} className="text-primary" />
          <span className="text-[14px] font-semibold text-text-primary">
            {t("analysis.safetySummary") || "Безопасность и совместимость"}
          </span>
        </div>

        <div>{rows}</div>
      </div>
    </div>
  );
}

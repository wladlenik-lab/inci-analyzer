import React, { useState } from "react";
import {
  X,
  AlertTriangle,
  AlertCircle,
  CheckCircle,
  Sparkles,
  ListChecks,
  Copy,
  ChevronDown,
  Plus,
} from "lucide-react";
import type { InlineRoutineAnalysis, MissingStep } from "../../types";
import { useAppStore } from "../../store";
import { useTranslation } from "../../i18n";

interface Props {
  analysis: InlineRoutineAnalysis;
  onClose: () => void;
  onAddProduct?: (stepName: string) => void;
}

function MissingStepCard({ m, onAdd, t }: { m: MissingStep; onAdd?: () => void; t: (key: string) => any }) {
  const [open, setOpen] = useState(false);
  const isCritical = m.importance === "critical";
  return (
    <div
      className={`rounded-2xl border bg-surface p-4 transition-all ${
        open ? "border-primary shadow-md" : "border-border-light hover:border-primary/50"
      }`}
    >
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-start gap-3 text-left"
      >
        <div className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
          isCritical ? "bg-red-100 text-red-600" : "bg-amber-100 text-amber-600"
        }`}>
          {isCritical ? <AlertTriangle size={14} /> : <AlertCircle size={14} />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <p className="font-sans font-semibold text-[15px] text-text-primary">{m.step}</p>
            <ChevronDown size={16} className={`text-text-tertiary transition-transform shrink-0 ml-2 ${open ? "rotate-180" : ""}`} />
          </div>
          {!open && (
            <p className="font-sans text-[13px] text-text-secondary mt-1">{m.reason}</p>
          )}
        </div>
      </button>
      {open && (
        <div className="mt-3 pt-3 border-t border-border-light space-y-3">
          <div>
            <p className="font-sans text-[12px] font-medium text-text-secondary uppercase tracking-wide mb-1">{t('cosmeticBag.whyImportant')}</p>
            <p className="font-sans text-[14px] text-text-primary leading-relaxed">{m.reason}</p>
          </div>
          {m.suggestedProducts && m.suggestedProducts.length > 0 && (
            <div>
              <p className="font-sans text-[12px] font-medium text-text-secondary uppercase tracking-wide mb-1">{t('cosmeticBag.recommended')}</p>
              <div className="flex flex-wrap gap-1.5">
                {m.suggestedProducts.map((p, i) => (
                  <span key={i} className="text-[12px] font-medium bg-primary-light text-primary px-3 py-1.5 rounded-full">{p}</span>
                ))}
              </div>
            </div>
          )}
          {onAdd && (
            <button
              onClick={(e) => { e.stopPropagation(); onAdd(); }}
              className="w-full py-3 rounded-xl bg-primary text-white font-medium text-[14px] flex items-center justify-center gap-2 hover:bg-primary-dark transition-colors"
            >
              <Plus size={16} />
              {t('cosmeticBag.addProductBtn')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function AnalysisDetailSheet({ analysis, onClose, onAddProduct }: Props) {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  const healthMeta = {
    green: { label: t('cosmeticBag.healthGreen'), bg: "bg-green-50", text: "text-green-700", border: "border-green-200", icon: CheckCircle },
    yellow: { label: t('cosmeticBag.healthYellow'), bg: "bg-amber-50", text: "text-amber-700", border: "border-amber-200", icon: AlertCircle },
    red: { label: t('cosmeticBag.healthRed'), bg: "bg-red-50", text: "text-red-700", border: "border-red-200", icon: AlertTriangle },
  }[analysis.health];

  const Icon = healthMeta.icon;

  return (
    <div className="fixed inset-0 z-60">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="absolute bottom-0 left-0 right-0 bg-surface rounded-t-3xl max-h-[85vh] overflow-y-auto shadow-2xl">
        {/* Drag handle */}
        <div className="pt-3 pb-2 flex justify-center">
          <div className="w-10 h-1.5 bg-border-main rounded-full" />
        </div>

        {/* Header */}
        <div className="px-5 pb-4 flex items-center justify-between">
          <h2 className="font-serif font-bold text-[20px] text-text-primary">{t('cosmeticBag.sheetTitle')}</h2>
          <button onClick={onClose} className="p-2 text-text-tertiary hover:text-text-secondary rounded-full hover:bg-surface-secondary">
            <X size={20} />
          </button>
        </div>

        <div className="px-5 space-y-5 pb-24">
          {/* Health summary */}
          <div className={`rounded-2xl border ${healthMeta.border} ${healthMeta.bg} p-4 flex items-start gap-3`}>
            <Icon size={22} className={healthMeta.text + " shrink-0 mt-0.5"} />
            <div>
              <p className={`font-sans font-semibold text-[15px] ${healthMeta.text}`}>{healthMeta.label}</p>
              <p className="font-sans text-[13px] text-text-secondary mt-1">
                {analysis.healthLabelCount != null
                  ? String(t(analysis.healthLabel)).replace('{{count}}', String(analysis.healthLabelCount))
                  : t(analysis.healthLabel)}
              </p>
            </div>
          </div>

          {/* Conflicts */}
          {analysis.conflicts.length > 0 && (
            <section>
              <h3 className="font-sans font-semibold text-[14px] text-text-primary flex items-center gap-2 mb-3">
                <AlertTriangle size={16} className="text-red-500" />
                {t('cosmeticBag.conflictsLabel').replace('{{count}}', String(analysis.conflicts.length))}
              </h3>
              <div className="space-y-2">
                {analysis.conflicts.map((c, i) => (
                  <div key={i} className="rounded-xl border border-red-100 bg-red-50/50 p-3.5">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-full ${
                        c.severity === "critical" ? "bg-red-100 text-red-700" : "bg-amber-100 text-amber-700"
                      }`}>
                        {c.severity === "critical" ? t('cosmeticBag.conflictCritical') : t('cosmeticBag.conflictWarning')}
                      </span>
                    </div>
                    <p className="font-sans font-medium text-[14px] text-text-primary">{c.reason}</p>
                    <p className="font-sans text-[12px] text-text-secondary mt-1">
                      {t('cosmeticBag.productsWith').replace('{{products}}', c.products.join(' + '))}
                    </p>
                    {c.recommendation && (
                      <p className="font-sans text-[12px] text-text-secondary mt-1">
                        {t('cosmeticBag.recommendation').replace('{{text}}', c.recommendation)}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Synergies */}
          {analysis.synergies.length > 0 && (
            <section>
              <h3 className="font-sans font-semibold text-[14px] text-text-primary flex items-center gap-2 mb-3">
                <Sparkles size={16} className="text-green-500" />
                {t('cosmeticBag.synergiesLabel').replace('{{count}}', String(analysis.synergies.length))}
              </h3>
              <div className="space-y-2">
                {analysis.synergies.map((s, i) => (
                  <div key={i} className="rounded-xl border border-green-100 bg-green-50/50 p-3.5">
                    <p className="font-sans font-medium text-[14px] text-text-primary">{s.benefit}</p>
                    <p className="font-sans text-[12px] text-text-secondary mt-1">
                      {t('cosmeticBag.mechanism').replace('{{text}}', s.mechanism)}
                    </p>
                    <p className="font-sans text-[12px] text-text-secondary mt-0.5">
                      {t('cosmeticBag.productsWith').replace('{{products}}', s.products.join(' + '))}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Missing steps */}
          {analysis.missingSteps.length > 0 && (
            <section>
              <h3 className="font-sans font-semibold text-[14px] text-text-primary flex items-center gap-2 mb-3">
                <ListChecks size={16} className="text-amber-500" />
                {t('cosmeticBag.missingStepsLabel').replace('{{count}}', String(analysis.missingSteps.length))}
              </h3>
              <div className="space-y-3">
                {analysis.missingSteps.map((m, i) => (
                  <MissingStepCard key={i} m={m} t={t} onAdd={onAddProduct ? () => onAddProduct(m.step) : undefined} />
                ))}
              </div>
            </section>
          )}

          {/* Duplicate actives */}
          {analysis.duplicateActives.length > 0 && (
            <section>
              <h3 className="font-sans font-semibold text-[14px] text-text-primary flex items-center gap-2 mb-3">
                <Copy size={16} className="text-amber-500" />
                {t('cosmeticBag.duplicateActivesLabel').replace('{{count}}', String(analysis.duplicateActives.length))}
              </h3>
              <div className="space-y-2">
                {analysis.duplicateActives.map((d, i) => (
                  <div key={i} className="rounded-xl border border-amber-100 bg-amber-50/50 p-3.5">
                    <p className="font-sans font-medium text-[14px] text-text-primary capitalize">{d.name}</p>
                    <p className="font-sans text-[12px] text-text-secondary mt-1">
                      {t('cosmeticBag.foundIn').replace('{{products}}', d.products.join(', '))}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Empty state */}
          {analysis.conflicts.length === 0 && analysis.synergies.length === 0 && analysis.missingSteps.length === 0 && analysis.duplicateActives.length === 0 && (
            <div className="text-center py-8">
              <CheckCircle size={40} className="text-green-500 mx-auto mb-3" />
              <p className="font-sans font-medium text-[16px] text-text-primary">{t('cosmeticBag.allGoodTitle')}</p>
              <p className="font-sans text-[13px] text-text-secondary mt-1">{t('cosmeticBag.allGoodDesc')}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

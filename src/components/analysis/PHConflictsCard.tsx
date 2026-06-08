import React from "react";
import { AlertTriangle, Info } from "lucide-react";
import { useTranslation } from "../../i18n";
import { useAppStore } from "../../store";

export function PHConflictsCard() {
  const { currentAnalysis, profile } = useAppStore();
  const { t } = useTranslation(profile.language);

  // currentAnalysis.phConflicts comes from Phase 4 checkPHConflicts service
  const conflicts = (currentAnalysis as any).phConflicts || [];

  if (conflicts.length === 0) return null;

  return (
    <div className="px-4 pt-4">
      <div className="bg-surface rounded-2xl border border-amber-100 overflow-hidden shadow-sm">
        <div className="px-4 py-3 border-b border-amber-50 bg-amber-50/30">
          <div className="flex items-center gap-2">
            <AlertTriangle size={18} className="text-amber-600" />
            <span className="text-sm font-semibold text-amber-900">
              {t("analysis.ph_conflicts") || "Конфликты pH среды"}
            </span>
          </div>
        </div>

        <div className="p-4 space-y-3">
          {conflicts.map((conflict: any, idx: number) => (
            <div key={idx} className="flex gap-3">
              <div className="mt-0.5">
                <Info size={14} className="text-amber-500" />
              </div>
              <div className="space-y-1">
                <p className="text-[13px] font-medium text-text-primary">
                  {conflict.ingredient1} + {conflict.ingredient2}
                </p>
                <p className="text-[12px] text-text-secondary leading-relaxed">
                  {conflict.message}
                </p>
                <div className="flex gap-2 mt-1">
                  <span className="text-[10px] px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded-full font-medium">
                    pH {conflict.ph1}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 bg-amber-100 text-amber-700 rounded-full font-medium">
                    pH {conflict.ph2}
                  </span>
                </div>
              </div>
            </div>
          ))}
          <p className="text-[11px] text-amber-600/70 italic mt-2">
            Ингредиенты с разным pH могут нейтрализовать друг друга при одновременном нанесении.
          </p>
        </div>
      </div>
    </div>
  );
}

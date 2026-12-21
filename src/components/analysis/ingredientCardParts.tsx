import React from 'react';
import { CheckCircle2, Info, AlertTriangle, Zap } from 'lucide-react';
import { useTranslation } from '../../i18n';
import type { EvidenceTier } from '../../data/ingredientsDatabase';

/**
 * Общие части карточки ингредиента (Ступень 3 — «единая честная карточка»).
 * Используются И в IngredientDetailScreen, И в попапе IngredientsList, чтобы
 * уровень достоверности, конфликты и синергии рендерились идентично везде и не
 * разъезжались (тот же класс бага, что дважды чинили с беременностью).
 */

/** Бейдж уровня достоверности: expert / class_inferred / registry_only. */
export function EvidenceTierBadge({ tier, language }: { tier?: EvidenceTier; language: string }) {
  const { t } = useTranslation(language === 'en' ? 'en' : 'ru');
  const cfg =
    tier === 'expert'
      ? {
          icon: <CheckCircle2 size={13} />,
          cls: 'text-status-good bg-status-good-light border-status-good-border',
          label: t('ingredient.tierExpert'),
        }
      : tier === 'class_inferred'
        ? {
            icon: <Info size={13} />,
            cls: 'text-status-warning bg-status-warning-light border-status-warning-border',
            label: t('ingredient.tierClass'),
          }
        : {
            icon: <Info size={13} />,
            cls: 'text-text-tertiary bg-surface-secondary border-border-light',
            label: t('ingredient.tierRegistry'),
          };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-sans text-[12px] ${cfg.cls}`}
    >
      {cfg.icon}
      <span className="font-medium">{cfg.label}</span>
    </span>
  );
}

export interface InteractionItem {
  with: string;
  reason?: string;
  reasonEn?: string;
  severity?: 'low' | 'medium' | 'high';
}

/** Блоки конфликтов и синергий с причинами и тяжестью. */
export function IngredientInteractions({
  conflicts,
  synergies,
  language,
}: {
  conflicts: InteractionItem[];
  synergies: InteractionItem[];
  language: string;
}) {
  const { t } = useTranslation(language === 'en' ? 'en' : 'ru');
  const en = language === 'en';
  const reasonOf = (i: InteractionItem) => (en ? (i.reasonEn ?? i.reason) : i.reason);
  const sevLabel = (s: 'low' | 'medium' | 'high') =>
    s === 'high'
      ? t('ingredient.severityHigh')
      : s === 'medium'
        ? t('ingredient.severityMedium')
        : t('ingredient.severityLow');
  const sevCls = (s: 'low' | 'medium' | 'high') =>
    s === 'high'
      ? 'text-status-danger bg-status-danger-light border-status-danger-border'
      : s === 'medium'
        ? 'text-status-warning bg-status-warning-light border-status-warning-border'
        : 'text-text-tertiary bg-surface-secondary border-border-light';

  if (conflicts.length === 0 && synergies.length === 0) return null;

  return (
    <>
      {conflicts.length > 0 && (
        <div className="bg-surface border-border-main overflow-hidden rounded-2xl border">
          <div className="border-border-main/50 flex items-center gap-2 border-b px-4 py-3">
            <AlertTriangle size={14} className="text-red-500" />
            <p className="text-text-tertiary font-sans text-[12px] font-medium tracking-wide uppercase">
              {t('ingredient.conflicts')}
            </p>
          </div>
          <div className="divide-border-main/30 divide-y">
            {conflicts.map((c, i) => (
              <div key={`${c.with}-${i}`} className="px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-text-primary font-sans text-[13px] font-medium">
                    {c.with}
                  </span>
                  {c.severity && (
                    <span
                      className={`rounded-md border px-1.5 py-0.5 font-sans text-[10px] ${sevCls(c.severity)}`}
                    >
                      {sevLabel(c.severity)}
                    </span>
                  )}
                </div>
                {reasonOf(c) && (
                  <p className="text-text-secondary mt-1 font-sans text-[12px] leading-relaxed">
                    {reasonOf(c)}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {synergies.length > 0 && (
        <div className="bg-surface border-border-main overflow-hidden rounded-2xl border">
          <div className="border-border-main/50 flex items-center gap-2 border-b px-4 py-3">
            <Zap size={14} className="text-emerald-500" />
            <p className="text-text-tertiary font-sans text-[12px] font-medium tracking-wide uppercase">
              {t('ingredient.synergies')}
            </p>
          </div>
          <div className="divide-border-main/30 divide-y">
            {synergies.map((s, i) => (
              <div key={`${s.with}-${i}`} className="px-4 py-3">
                <span className="text-text-primary font-sans text-[13px] font-medium">
                  {s.with}
                </span>
                {reasonOf(s) && (
                  <p className="text-text-secondary mt-1 font-sans text-[12px] leading-relaxed">
                    {reasonOf(s)}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

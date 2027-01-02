import React, { useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router';
import { useShallow } from 'zustand/react/shallow';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import { resolveTranslationKey } from '../../utils/translationUtils';
import { auditCosmeticBag } from '../../services/routine';
import type { AuditAction, AuditFinding, AuditSeverity } from '../../services/routine';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  AlertTriangle,
  AlertCircle,
  Info,
  CheckCircle,
  ClipboardCheck,
  Search,
  ArrowRightLeft,
  Archive,
  PackageMinus,
  Plus,
} from 'lucide-react';

const SEVERITY_META: Record<
  AuditSeverity,
  { box: string; icon: React.ReactNode; labelKey: string }
> = {
  critical: {
    box: 'border-status-danger-border bg-status-danger-light',
    icon: <AlertTriangle size={15} className="text-status-danger" />,
    labelKey: 'cosmeticBag.audit.severityCritical',
  },
  warning: {
    box: 'border-status-warning-border bg-status-warning-light',
    icon: <AlertCircle size={15} className="text-status-warning" />,
    labelKey: 'cosmeticBag.audit.severityWarning',
  },
  info: {
    box: 'border-status-info/30 bg-status-info-light',
    icon: <Info size={15} className="text-status-info" />,
    labelKey: 'cosmeticBag.audit.severityInfo',
  },
};

interface BagAuditModalProps {
  onClose: () => void;
  /** «Добавить в утро/вечер» из находки: закрываем аудит и открываем модалку добавления. */
  onAddProduct: (dest: 'am' | 'pm') => void;
}

/**
 * «Проверить косметичку»: панель аудита. Каждая находка — карточка
 * «что не так → почему → как исправить» с действиями над конкретными
 * средствами (перенести, убрать из рутины, в архив, поиск, добавить).
 */
export function BagAuditModal({ onClose, onAddProduct }: BagAuditModalProps) {
  const dialogRef = useDialogA11y<HTMLDivElement>(true, onClose);
  const {
    cosmeticBag,
    profile,
    goals,
    moveItemTimeOfDay,
    archiveCosmeticBagItem,
    addToast,
    markBagAnalyzed,
  } = useAppStore(
    useShallow((s) => ({
      cosmeticBag: s.cosmeticBag,
      profile: s.profile,
      goals: (s.scenarios.find((sc) => sc.id === s.activeScenarioId)?.goals ?? []) as string[],
      moveItemTimeOfDay: s.moveItemTimeOfDay,
      archiveCosmeticBagItem: s.archiveCosmeticBagItem,
      addToast: s.addToast,
      markBagAnalyzed: s.markBagAnalyzed,
    })),
  );
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  /* Нажали «Проверить косметичку» — разбор состоялся: календарь оживает. */
  useEffect(() => {
    markBagAnalyzed();
  }, [markBagAnalyzed]);

  const findings = useMemo(
    () =>
      auditCosmeticBag({
        bag: cosmeticBag,
        profile: {
          pregnancy: profile.pregnancy,
          sensitivity: profile.sensitivity,
          skinType: profile.skinType,
          allergies: profile.allergies,
        },
        goals: goals as never[],
      }),
    [cosmeticBag, profile, goals],
  );

  /* Параметры находки могут ссылаться на другие ключи: '{{auditPhase.am}}'. */
  const resolveParams = (params?: Record<string, string>) => {
    if (!params) return undefined;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(params)) {
      const m = /^\{\{(.+)\}\}$/.exec(v);
      out[k] = m ? resolveTranslationKey(t, m[1]) : v;
    }
    return out;
  };
  const text = (key: string, params?: Record<string, string>) =>
    String(t(key, resolveParams(params)));

  const runAction = (action: AuditAction) => {
    switch (action.kind) {
      case 'move':
        moveItemTimeOfDay(action.itemId, action.to);
        addToast(String(t('cosmeticBag.audit.doneToast')), 'success');
        break;
      case 'shelf':
        moveItemTimeOfDay(action.itemId, 'shelf');
        addToast(String(t('cosmeticBag.audit.doneToast')), 'success');
        break;
      case 'archive':
        archiveCosmeticBagItem(action.itemId);
        addToast(String(t('cosmeticBag.audit.doneToast')), 'success');
        break;
      case 'search':
        navigate('/search', { state: { query: action.query } });
        break;
      case 'add':
        onAddProduct(action.dest);
        break;
    }
  };

  const actionLabel = (action: AuditAction): string => {
    switch (action.kind) {
      case 'move':
        return String(
          t(
            action.to === 'am'
              ? 'cosmeticBag.audit.actionMoveAm'
              : 'cosmeticBag.audit.actionMovePm',
          ),
        );
      case 'shelf':
        return String(t('cosmeticBag.audit.actionShelf'));
      case 'archive':
        return String(t('cosmeticBag.audit.actionArchive'));
      case 'search':
        return String(t('cosmeticBag.audit.actionSearch'));
      case 'add':
        return String(
          t(
            action.dest === 'am'
              ? 'cosmeticBag.audit.actionAddAm'
              : 'cosmeticBag.audit.actionAddPm',
          ),
        );
    }
  };

  const actionIcon = (action: AuditAction): React.ReactNode => {
    switch (action.kind) {
      case 'move':
        return <ArrowRightLeft size={13} />;
      case 'shelf':
        return <PackageMinus size={13} />;
      case 'archive':
        return <Archive size={13} />;
      case 'search':
        return <Search size={13} />;
      case 'add':
        return <Plus size={13} />;
    }
  };

  const counts = useMemo(() => {
    const c: Record<AuditSeverity, number> = { critical: 0, warning: 0, info: 0 };
    findings.forEach((f) => c[f.severity]++);
    return c;
  }, [findings]);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label={String(t('cosmeticBag.audit.title'))}
        tabIndex={-1}
        className="bg-surface max-h-[90dvh] w-full max-w-lg overflow-x-hidden overflow-y-auto rounded-t-2xl shadow-xl outline-none sm:rounded-2xl"
      >
        {/* Header */}
        <div className="border-border-main bg-surface sticky top-0 z-10 flex items-center justify-between gap-2 border-b px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="bg-primary/10 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
              <ClipboardCheck size={18} className="text-primary" />
            </div>
            <div className="min-w-0">
              <h2 className="text-text-primary truncate font-serif text-[18px] font-bold">
                {t('cosmeticBag.audit.title')}
              </h2>
              <p className="text-text-tertiary truncate text-[11px]">
                {counts.critical > 0 || counts.warning > 0 || counts.info > 0
                  ? `${counts.critical > 0 ? `${counts.critical} × ${t('cosmeticBag.audit.severityCritical')}` : ''}${counts.critical > 0 && counts.warning > 0 ? ' · ' : ''}${counts.warning > 0 ? `${counts.warning} × ${t('cosmeticBag.audit.severityWarning')}` : ''}${(counts.critical > 0 || counts.warning > 0) && counts.info > 0 ? ' · ' : ''}${counts.info > 0 ? `${counts.info} × ${t('cosmeticBag.audit.severityInfo')}` : ''}`
                  : t('cosmeticBag.audit.subtitle')}
              </p>
            </div>
          </div>
          <button
            data-testid="bag-audit-close"
            onClick={onClose}
            className="text-text-tertiary hover:text-text-secondary flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors"
            aria-label={String(t('cosmeticBag.wizardClose'))}
          >
            ✕
          </button>
        </div>

        <div className="pb-safe-5 space-y-3 px-5 pt-5">
          {findings.length === 0 ? (
            <div
              data-testid="bag-audit-all-good"
              className="border-status-good-border bg-status-good-light flex items-start gap-3 rounded-2xl border p-4"
            >
              <CheckCircle size={18} className="text-status-good mt-0.5 shrink-0" />
              <div>
                <p className="text-status-good text-[14px] font-bold">
                  {t('cosmeticBag.audit.allGoodTitle')}
                </p>
                <p className="text-text-secondary mt-1 text-[12px] leading-relaxed">
                  {t('cosmeticBag.audit.allGoodDesc')}
                </p>
              </div>
            </div>
          ) : (
            findings.map((f: AuditFinding) => {
              const meta = SEVERITY_META[f.severity];
              return (
                <div
                  key={f.id}
                  data-testid="bag-audit-finding"
                  className={`rounded-2xl border p-4 ${meta.box}`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className="mt-0.5 shrink-0">{meta.icon}</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-text-primary text-[11px] font-bold tracking-widest uppercase opacity-60">
                        {String(t(meta.labelKey))}
                      </p>
                      <p className="text-text-primary mt-0.5 text-[14px] font-bold">
                        {text(f.titleKey, f.titleParams)}
                      </p>
                      <p className="text-text-secondary mt-1.5 text-[12px] leading-relaxed">
                        {text(f.whyKey, f.whyParams)}
                      </p>
                      <p className="text-text-primary mt-1.5 text-[12px] leading-relaxed font-medium">
                        {text(f.fixKey, f.fixParams)}
                      </p>
                      {f.actions.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {f.actions.map((action, idx) => (
                            <button
                              key={idx}
                              data-testid="bag-audit-action"
                              onClick={() => runAction(action)}
                              className="bg-surface border-border-main text-text-primary hover:border-primary hover:text-primary flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition-colors"
                            >
                              {actionIcon(action)}
                              {actionLabel(action)}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}

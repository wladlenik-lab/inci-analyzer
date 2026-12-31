import { AlertTriangle, Check, CircleHelp, X, type LucideIcon } from 'lucide-react';
import type { FitReason, FitStatus } from '../../services/scoring/personalFit';

interface FitLook {
  icon: LucideIcon;
  text: string;
  soft: string;
  border: string;
}

export const FIT_LOOK: Record<FitStatus, FitLook> = {
  good: {
    icon: Check,
    text: 'text-status-good',
    soft: 'bg-status-good-light',
    border: 'border-status-good-border',
  },
  caution: {
    icon: AlertTriangle,
    text: 'text-status-warning',
    soft: 'bg-status-warning-light',
    border: 'border-status-warning-border',
  },
  avoid: {
    icon: X,
    text: 'text-status-danger',
    soft: 'bg-status-danger-light',
    border: 'border-status-danger-border',
  },
  unknown: {
    icon: CircleHelp,
    text: 'text-primary',
    soft: 'bg-primary-light',
    border: 'border-border-main',
  },
};

/** Сколько причин мешает ответить «да». */
export const obstacles = (reasons: FitReason[]): number =>
  reasons.filter((reason) => reason.verdict !== 'good').length;

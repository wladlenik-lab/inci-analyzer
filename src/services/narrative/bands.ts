/**
 * narrative/bands.ts — 4 пользовательских бенда на 10-балльной шкале.
 * Пороги согласованы с calibration.ts и прежними градиентами hero-карточки.
 */
import type { NarrativeBand } from './types';

export function getNarrativeBand(score: number): NarrativeBand {
  if (score >= 8) return 'excellent';
  if (score >= 6) return 'good';
  if (score >= 4) return 'mixed';
  return 'poor';
}

/** Compact traffic-light status shared by history/comparison score badges. */
export type ScoreStatus = 'good' | 'warning' | 'danger';

export function getScoreStatus(score: number): ScoreStatus {
  const band = getNarrativeBand(score);
  if (band === 'excellent' || band === 'good') return 'good';
  if (band === 'mixed') return 'warning';
  return 'danger';
}

export const SCORE_STATUS_CLASS: Record<ScoreStatus, string> = {
  good: 'bg-status-good/10 text-status-good',
  warning: 'bg-status-warning/10 text-status-warning',
  danger: 'bg-status-danger/10 text-status-danger',
};

export const SCORE_STATUS_TEXT_CLASS: Record<ScoreStatus, string> = {
  good: 'text-status-good',
  warning: 'text-status-warning',
  danger: 'text-status-danger',
};

export interface BandVisualStyle {
  /** Tailwind-классы фона hero-карточки (light + dark). */
  heroBg: string;
  /** Цвет крупного заголовка вердикта. */
  headline: string;
  /** Классы круга счёта. */
  scoreCircle: string;
  /** Короткое имя бенда для подписей («Отлично» и т.д. — через i18n-ключ). */
  labelKey: string;
}

export const BAND_STYLE: Record<NarrativeBand, BandVisualStyle> = {
  excellent: {
    heroBg: 'from-[#DDEEDF] to-[#C8E6C9] dark:from-[#123524] dark:to-[#1B4332]',
    headline: 'text-[#2E7D32] dark:text-[#A5D6A7]',
    scoreCircle: 'bg-white/80 text-[#2E7D32] dark:bg-[#0B241A]/70 dark:text-[#A5D6A7]',
    labelKey: 'narrative.bandExcellent',
  },
  good: {
    heroBg: 'from-[#EAF4EA] to-[#DCEADC] dark:from-[#10291B] dark:to-[#163524]',
    headline: 'text-[#388E3C] dark:text-[#9CCC9E]',
    scoreCircle: 'bg-white/80 text-[#388E3C] dark:bg-[#0B241A]/70 dark:text-[#9CCC9E]',
    labelKey: 'narrative.bandGood',
  },
  mixed: {
    heroBg: 'from-[#FFF6E5] to-[#FFE9C2] dark:from-[#3A2A10] dark:to-[#4A3413]',
    headline: 'text-[#B26A00] dark:text-[#FFCC80]',
    scoreCircle: 'bg-white/80 text-[#B26A00] dark:bg-[#2A1D0A]/70 dark:text-[#FFCC80]',
    labelKey: 'narrative.bandMixed',
  },
  poor: {
    heroBg: 'from-[#FDECEA] to-[#FFD9D4] dark:from-[#3B1412] dark:to-[#4A1A17]',
    headline: 'text-[#C62828] dark:text-[#EF9A9A]',
    scoreCircle: 'bg-white/80 text-[#C62828] dark:bg-[#2A0E0C]/70 dark:text-[#EF9A9A]',
    labelKey: 'narrative.bandPoor',
  },
};

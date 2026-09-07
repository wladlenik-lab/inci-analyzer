/**
 * matchPalettes.ts — palette → gradient + glyph mapping for «Мэтч» cards
 * (plan Step 2). Built on Tailwind default palette classes + lucide-react;
 * dark theme handled via dark: variants. No per-ingredient art in MVP.
 *
 * Plan families: hydration=blue/droplet, soothing=green/leaf, antiage=violet/clock,
 * radiance=yellow/sun, acids=coral/flask, peptides=lavender, oils=amber.
 */
import {
  Clock,
  Dna,
  Droplets,
  Droplet,
  FlaskConical,
  Leaf,
  Layers,
  Shield,
  Sparkles,
  Sun,
  Umbrella,
  type LucideIcon,
} from 'lucide-react';

/** Visual family for a goal/ingredient card (plan Step 2/6). */
export type MatchPalette =
  | 'hydration'
  | 'soothing'
  | 'antiage'
  | 'radiance'
  | 'acids'
  | 'peptides'
  | 'oils'
  | 'repair'
  | 'clay'
  | 'spf'
  | 'neutral';

export interface PaletteDef {
  /** Card gradient (light theme). */
  gradient: string;
  /** Card gradient (dark theme). */
  gradientDark: string;
  /** Chip/accent text color on light surfaces. */
  accentText: string;
  /** Glyph for the card face. */
  icon: LucideIcon;
}

export const MATCH_PALETTES: Record<MatchPalette, PaletteDef> = {
  hydration: {
    gradient: 'bg-gradient-to-br from-sky-400 to-cyan-500',
    gradientDark: 'dark:from-sky-600 dark:to-cyan-700',
    accentText: 'text-sky-600 dark:text-sky-400',
    icon: Droplets,
  },
  soothing: {
    gradient: 'bg-gradient-to-br from-emerald-400 to-green-500',
    gradientDark: 'dark:from-emerald-600 dark:to-green-700',
    accentText: 'text-emerald-600 dark:text-emerald-400',
    icon: Leaf,
  },
  antiage: {
    gradient: 'bg-gradient-to-br from-violet-500 to-purple-600',
    gradientDark: 'dark:from-violet-700 dark:to-purple-800',
    accentText: 'text-violet-600 dark:text-violet-400',
    icon: Clock,
  },
  radiance: {
    gradient: 'bg-gradient-to-br from-amber-300 to-yellow-500',
    gradientDark: 'dark:from-amber-500 dark:to-yellow-600',
    accentText: 'text-amber-600 dark:text-amber-400',
    icon: Sun,
  },
  acids: {
    gradient: 'bg-gradient-to-br from-rose-400 to-orange-500',
    gradientDark: 'dark:from-rose-600 dark:to-orange-700',
    accentText: 'text-rose-600 dark:text-rose-400',
    icon: FlaskConical,
  },
  peptides: {
    gradient: 'bg-gradient-to-br from-purple-400 to-fuchsia-500',
    gradientDark: 'dark:from-purple-600 dark:to-fuchsia-700',
    accentText: 'text-purple-600 dark:text-purple-400',
    icon: Dna,
  },
  oils: {
    gradient: 'bg-gradient-to-br from-amber-400 to-orange-600',
    gradientDark: 'dark:from-amber-600 dark:to-orange-800',
    accentText: 'text-orange-600 dark:text-orange-400',
    icon: Droplet,
  },
  repair: {
    gradient: 'bg-gradient-to-br from-teal-400 to-cyan-600',
    gradientDark: 'dark:from-teal-600 dark:to-cyan-800',
    accentText: 'text-teal-600 dark:text-teal-400',
    icon: Shield,
  },
  clay: {
    gradient: 'bg-gradient-to-br from-stone-400 to-stone-600',
    gradientDark: 'dark:from-stone-600 dark:to-stone-800',
    accentText: 'text-stone-600 dark:text-stone-400',
    icon: Layers,
  },
  spf: {
    gradient: 'bg-gradient-to-br from-orange-400 to-amber-500',
    gradientDark: 'dark:from-orange-600 dark:to-amber-700',
    accentText: 'text-orange-600 dark:text-orange-400',
    icon: Umbrella,
  },
  neutral: {
    gradient: 'bg-gradient-to-br from-slate-400 to-gray-500',
    gradientDark: 'dark:from-slate-600 dark:to-gray-700',
    accentText: 'text-slate-600 dark:text-slate-400',
    icon: Sparkles,
  },
};

/** Full gradient class string (light + dark) for a palette. */
export function paletteGradient(palette: MatchPalette): string {
  const p = MATCH_PALETTES[palette];
  return `${p.gradient} ${p.gradientDark}`;
}

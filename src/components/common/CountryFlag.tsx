import React from 'react';
import { clsx } from 'clsx';
import type { BrandCountryCode } from '../../data/brand-origins';

const COUNTRY_NAME_RU: Record<BrandCountryCode, string> = {
  KR: 'Южная Корея',
  JP: 'Япония',
  CN: 'Китай',
  TH: 'Таиланд',
  IN: 'Индия',
  FR: 'Франция',
  DE: 'Германия',
  IT: 'Италия',
  ES: 'Испания',
  GB: 'Великобритания',
  IE: 'Ирландия',
  NL: 'Нидерланды',
  BE: 'Бельгия',
  PL: 'Польша',
  SE: 'Швеция',
  DK: 'Дания',
  NO: 'Норвегия',
  CH: 'Швейцария',
  AT: 'Австрия',
  GR: 'Греция',
  CZ: 'Чехия',
  RU: 'Россия',
  UA: 'Украина',
  TR: 'Турция',
  US: 'США',
  CA: 'Канада',
  AU: 'Австралия',
  NZ: 'Новая Зеландия',
  ZA: 'ЮАР',
  BR: 'Бразилия',
};

const COUNTRY_NAME_EN: Record<BrandCountryCode, string> = {
  KR: 'South Korea',
  JP: 'Japan',
  CN: 'China',
  TH: 'Thailand',
  IN: 'India',
  FR: 'France',
  DE: 'Germany',
  IT: 'Italy',
  ES: 'Spain',
  GB: 'United Kingdom',
  IE: 'Ireland',
  NL: 'Netherlands',
  BE: 'Belgium',
  PL: 'Poland',
  SE: 'Sweden',
  DK: 'Denmark',
  NO: 'Norway',
  CH: 'Switzerland',
  AT: 'Austria',
  GR: 'Greece',
  CZ: 'Czechia',
  RU: 'Russia',
  UA: 'Ukraine',
  TR: 'Turkey',
  US: 'USA',
  CA: 'Canada',
  AU: 'Australia',
  NZ: 'New Zealand',
  ZA: 'South Africa',
  BR: 'Brazil',
};

function getCountryLabel(code: string | null | undefined, lang: 'ru' | 'en'): string | null {
  if (!code) return null;
  const upper = code.toUpperCase() as BrandCountryCode;
  return (lang === 'en' ? COUNTRY_NAME_EN : COUNTRY_NAME_RU)[upper] ?? upper;
}

function FlagSvgInner({ code }: { code: string }) {
  switch (code) {
    case 'KR':
      return (
        <>
          <rect width="24" height="24" fill="#FFFFFF" />
          {/* Taegeuk */}
          <circle cx="12" cy="12" r="5" fill="#C60C30" />
          <path
            d="M7 12 A5 5 0 0 0 17 12 A2.5 2.5 0 0 1 12 12 A2.5 2.5 0 0 0 7 12 Z"
            fill="#003478"
          />
          {/* Minimalist trigrams */}
          <g stroke="#111111" strokeWidth="1.2" strokeLinecap="butt">
            <line x1="4.2" y1="7.2" x2="7.2" y2="4.2" />
            <line x1="5.6" y1="8.6" x2="8.6" y2="5.6" />
            <line x1="16.8" y1="4.2" x2="19.8" y2="7.2" />
            <line x1="15.4" y1="5.6" x2="18.4" y2="8.6" />
            <line x1="4.2" y1="16.8" x2="7.2" y2="19.8" />
            <line x1="5.6" y1="15.4" x2="8.6" y2="18.4" />
            <line x1="16.8" y1="19.8" x2="19.8" y2="16.8" />
            <line x1="15.4" y1="18.4" x2="18.4" y2="15.4" />
          </g>
        </>
      );
    case 'FR':
      return (
        <>
          <rect width="8" height="24" x="0" fill="#002395" />
          <rect width="8" height="24" x="8" fill="#FFFFFF" />
          <rect width="8" height="24" x="16" fill="#ED2939" />
        </>
      );
    case 'DE':
      return (
        <>
          <rect width="24" height="8" y="0" fill="#1A1A1A" />
          <rect width="24" height="8" y="8" fill="#DD0000" />
          <rect width="24" height="8" y="16" fill="#FFCE00" />
        </>
      );
    case 'US':
      return (
        <>
          <rect width="24" height="24" fill="#FFFFFF" />
          <rect width="24" height="2.4" y="0" fill="#B22234" />
          <rect width="24" height="2.4" y="4.8" fill="#B22234" />
          <rect width="24" height="2.4" y="9.6" fill="#B22234" />
          <rect width="24" height="2.4" y="14.4" fill="#B22234" />
          <rect width="24" height="2.4" y="19.2" fill="#B22234" />
          <rect width="12" height="12" fill="#3C3B6E" />
          <circle cx="4" cy="4" r="0.9" fill="#FFFFFF" />
          <circle cx="8" cy="4" r="0.9" fill="#FFFFFF" />
          <circle cx="6" cy="7" r="0.9" fill="#FFFFFF" />
          <circle cx="4" cy="9.5" r="0.9" fill="#FFFFFF" />
          <circle cx="8" cy="9.5" r="0.9" fill="#FFFFFF" />
        </>
      );
    case 'JP':
      return (
        <>
          <rect width="24" height="24" fill="#FFFFFF" />
          <circle cx="12" cy="12" r="5.5" fill="#BC002D" />
        </>
      );
    case 'GB':
    case 'UK':
      return (
        <>
          <rect width="24" height="24" fill="#012169" />
          <path d="M0 0 L24 24 M24 0 L0 24" stroke="#FFFFFF" strokeWidth="4.2" />
          <path d="M0 0 L24 24 M24 0 L0 24" stroke="#C8102E" strokeWidth="1.8" />
          <path d="M12 0 V24 M0 12 H24" stroke="#FFFFFF" strokeWidth="6" />
          <path d="M12 0 V24 M0 12 H24" stroke="#C8102E" strokeWidth="3.4" />
        </>
      );
    case 'IT':
      return (
        <>
          <rect width="8" height="24" x="0" fill="#009246" />
          <rect width="8" height="24" x="8" fill="#FFFFFF" />
          <rect width="8" height="24" x="16" fill="#CE2B37" />
        </>
      );
    case 'ES':
      return (
        <>
          <rect width="24" height="6" y="0" fill="#AA151B" />
          <rect width="24" height="12" y="6" fill="#F1BF00" />
          <rect width="24" height="6" y="18" fill="#AA151B" />
        </>
      );
    case 'PL':
      return (
        <>
          <rect width="24" height="12" y="0" fill="#FFFFFF" />
          <rect width="24" height="12" y="12" fill="#DC143C" />
        </>
      );
    case 'CH':
      return (
        <>
          <rect width="24" height="24" fill="#D52B1E" />
          <rect x="10" y="5.5" width="4" height="13" fill="#FFFFFF" />
          <rect x="5.5" y="10" width="13" height="4" fill="#FFFFFF" />
        </>
      );
    case 'CA':
      return (
        <>
          <rect width="6" height="24" x="0" fill="#FF0000" />
          <rect width="12" height="24" x="6" fill="#FFFFFF" />
          <rect width="6" height="24" x="18" fill="#FF0000" />
          <path
            d="M12 7 L13.6 10.6 L16.2 9.8 L14.4 13 L15.5 14 L12.6 13.6 L12.6 17 L11.4 17 L11.4 13.6 L8.5 14 L9.6 13 L7.8 9.8 L10.4 10.6 Z"
            fill="#FF0000"
          />
        </>
      );
    case 'TR':
      return (
        <>
          <rect width="24" height="24" fill="#E30A17" />
          <circle cx="10.5" cy="12" r="5" fill="#FFFFFF" />
          <circle cx="12" cy="12" r="3.9" fill="#E30A17" />
          <circle cx="15.8" cy="12" r="1.4" fill="#FFFFFF" />
        </>
      );
    case 'GR':
      return (
        <>
          <rect width="24" height="24" fill="#0D5EAF" />
          <rect width="24" height="2.7" y="2.7" fill="#FFFFFF" />
          <rect width="24" height="2.7" y="8" fill="#FFFFFF" />
          <rect width="24" height="2.7" y="13.3" fill="#FFFFFF" />
          <rect width="24" height="2.7" y="18.6" fill="#FFFFFF" />
          <rect width="11" height="11" fill="#0D5EAF" />
          <rect x="4.5" y="0" width="2.2" height="11" fill="#FFFFFF" />
          <rect x="0" y="4.5" width="11" height="2.2" fill="#FFFFFF" />
        </>
      );
    case 'NL':
      return (
        <>
          <rect width="24" height="8" y="0" fill="#AE1C28" />
          <rect width="24" height="8" y="8" fill="#FFFFFF" />
          <rect width="24" height="8" y="16" fill="#21468B" />
        </>
      );
    case 'BE':
      return (
        <>
          <rect width="8" height="24" x="0" fill="#1A1A1A" />
          <rect width="8" height="24" x="8" fill="#FDDA24" />
          <rect width="8" height="24" x="16" fill="#EF3340" />
        </>
      );
    case 'SE':
      return (
        <>
          <rect width="24" height="24" fill="#006AA7" />
          <rect x="7" y="0" width="4" height="24" fill="#FECC02" />
          <rect x="0" y="10" width="24" height="4" fill="#FECC02" />
        </>
      );
    case 'DK':
      return (
        <>
          <rect width="24" height="24" fill="#C60C30" />
          <rect x="7" y="0" width="3.6" height="24" fill="#FFFFFF" />
          <rect x="0" y="10.2" width="24" height="3.6" fill="#FFFFFF" />
        </>
      );
    case 'NO':
      return (
        <>
          <rect width="24" height="24" fill="#BA0C2F" />
          <rect x="6.5" y="0" width="5" height="24" fill="#FFFFFF" />
          <rect x="0" y="9.5" width="24" height="5" fill="#FFFFFF" />
          <rect x="7.8" y="0" width="2.4" height="24" fill="#00205B" />
          <rect x="0" y="10.8" width="24" height="2.4" fill="#00205B" />
        </>
      );
    case 'RU':
      return (
        <>
          <rect width="24" height="8" y="0" fill="#FFFFFF" />
          <rect width="24" height="8" y="8" fill="#0039A6" />
          <rect width="24" height="8" y="16" fill="#D52B1E" />
        </>
      );
    case 'UA':
      return (
        <>
          <rect width="24" height="12" y="0" fill="#005BBB" />
          <rect width="24" height="12" y="12" fill="#FFD500" />
        </>
      );
    case 'AU':
    case 'NZ':
      return (
        <>
          <rect width="24" height="24" fill="#012169" />
          <rect width="12" height="12" fill="#012169" />
          <path d="M6 0 V12 M0 6 H12" stroke="#FFFFFF" strokeWidth="3" />
          <path d="M6 0 V12 M0 6 H12" stroke="#C8102E" strokeWidth="1.6" />
          <circle cx="17.5" cy="7" r="1.2" fill="#FFFFFF" />
          <circle cx="19.5" cy="13" r="1.2" fill="#FFFFFF" />
          <circle cx="15.5" cy="17.5" r="1.4" fill="#FFFFFF" />
        </>
      );
    case 'IN':
      return (
        <>
          <rect width="24" height="8" y="0" fill="#FF9933" />
          <rect width="24" height="8" y="8" fill="#FFFFFF" />
          <rect width="24" height="8" y="16" fill="#138808" />
          <circle cx="12" cy="12" r="2.3" fill="none" stroke="#000080" strokeWidth="1" />
        </>
      );
    case 'TH':
      return (
        <>
          <rect width="24" height="4" y="0" fill="#A51931" />
          <rect width="24" height="4" y="4" fill="#FFFFFF" />
          <rect width="24" height="8" y="8" fill="#2D2A4A" />
          <rect width="24" height="4" y="16" fill="#FFFFFF" />
          <rect width="24" height="4" y="20" fill="#A51931" />
        </>
      );
    case 'CN':
      return (
        <>
          <rect width="24" height="24" fill="#DE2910" />
          <circle cx="7.5" cy="8" r="2.4" fill="#FFDE00" />
          <circle cx="12.5" cy="6" r="0.9" fill="#FFDE00" />
          <circle cx="13.5" cy="9" r="0.9" fill="#FFDE00" />
          <circle cx="12" cy="12" r="0.9" fill="#FFDE00" />
        </>
      );
    case 'AT':
      return (
        <>
          <rect width="24" height="8" y="0" fill="#ED2939" />
          <rect width="24" height="8" y="8" fill="#FFFFFF" />
          <rect width="24" height="8" y="16" fill="#ED2939" />
        </>
      );
    case 'IE':
      return (
        <>
          <rect width="8" height="24" x="0" fill="#169B62" />
          <rect width="8" height="24" x="8" fill="#FFFFFF" />
          <rect width="8" height="24" x="16" fill="#FF883E" />
        </>
      );
    case 'BR':
      return (
        <>
          <rect width="24" height="24" fill="#009C3B" />
          <polygon points="12,4 21,12 12,20 3,12" fill="#FFDF00" />
          <circle cx="12" cy="12" r="3.6" fill="#002776" />
        </>
      );
    default:
      return (
        <>
          <rect width="24" height="24" fill="#E2E4DD" />
          <text
            x="12"
            y="15.5"
            textAnchor="middle"
            fontSize="9"
            fontWeight="700"
            fill="#4A5560"
            fontFamily="Inter, system-ui, sans-serif"
          >
            {code.slice(0, 2)}
          </text>
        </>
      );
  }
}

interface CountryFlagProps {
  code: string;
  size?: number;
  className?: string;
}

/** Crisp circular SVG country flag (consistent across Windows, iOS, Android). */
export function CountryFlag({ code, size = 18, className }: CountryFlagProps) {
  const upper = code.toUpperCase();
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full ring-1 ring-black/10 dark:ring-white/15',
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" width={size} height={size} className="block h-full w-full">
        <FlagSvgInner code={upper} />
      </svg>
    </span>
  );
}

interface CountryBadgeProps {
  code: string;
  lang: 'ru' | 'en';
  compact?: boolean;
  className?: string;
}

/** Circular flag + country name badge for Brand Hero and lists. */
export function CountryBadge({ code, lang, compact = false, className }: CountryBadgeProps) {
  const label = getCountryLabel(code, lang);
  if (!label) return null;
  return (
    <span
      className={clsx(
        'border-border-light bg-surface-subtle text-text-secondary inline-flex items-center gap-1.5 rounded-full border font-sans font-medium',
        compact ? 'py-0.5 pr-2 pl-1 text-[11px]' : 'py-1 pr-2.5 pl-1.5 text-[12px]',
        className,
      )}
    >
      <CountryFlag code={code} size={compact ? 14 : 16} />
      <span>{label}</span>
    </span>
  );
}

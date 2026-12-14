/**
 * narrative/types.ts — модель «нарративного» слоя экрана разбора.
 *
 * Слой собирает человеческую подачу (вердикт, обещания, дозы, предупреждения,
 * рутина) из уже посчитанных данных AnalysisResult, не пересчитывая ничего.
 * Все строки — RU-first (как и тексты анализаторов); UI-хромка — через i18n.
 */

import type { ClaimCheck, DoseWarning } from '../../types';

export type NarrativeBand = 'excellent' | 'good' | 'mixed' | 'poor';

/** Характер формулы: подтип внутри зоны оценки. */
export type FormulaCharacter =
  | 'marketing' // активы заявлены, но рабочих доз нет
  | 'basic' // активов нет вообще: чистая база
  | 'partial' // часть активов рабочая, часть — нет
  | 'working'; // все заявленные активы в рабочих дозах

export type CategoryFamily =
  | 'cleanse' // F1: очищение (cleanser, exfoliant, scalp_scrub)
  | 'tone' // F2: тонизация/пэды/маски (toner, essence, mask, pads)
  | 'treat' // F3: концентрированный leave-on (serum, retinol, cream, ...)
  | 'protect' // F4: SPF (spf, hair_spf)
  | 'hair_rinse' // F5: волос rinse-off (shampoo, conditioner, hair_mask)
  | 'hair_leave'; // F6: волос leave-on (hair_serum, hair_oil, leave_in, ...)

export type NarrativeSurface = 'skin' | 'hair' | 'scalp';

export interface CategoryNarrativeConfig {
  id: string;
  /** Существительное в именительном падеже: «шампунь», «пэды». */
  noun: string;
  /** То же со строчной буквы для подстановки в середину фразы. */
  nounLower: string;
  family: CategoryFamily;
  surface: NarrativeSurface;
  /** Rinse-off (смывается) или leave-on (остаётся на коже/волосах). */
  rinseOff: boolean;
  /** Канонический номер шага в рутине (1 = умывание и т.д.). */
  step: number;
  /** Дефолтная фаза использования. */
  phase: 'am' | 'pm' | 'both';
  /** Категорийный нюанс (1–2 строки), подставляется в hero и actives. */
  nuance: string;
  /** 2 категорийных совета по применению для секции рутины. */
  routineNotes: string[];
}

export type PromiseEvidence = 'confirmed' | 'likely' | 'weak';

export interface NarrativePromise {
  title: string;
  body: string;
  evidence: PromiseEvidence;
  ingredients: string[];
  /** Негативное «обещание» (возможный плохой исход). */
  negative: boolean;
}

export type ActiveBadge =
  | 'working'
  | 'likely'
  | 'trace'
  | 'marketing'
  /**
   * Доза по списку выглядит значимой, но рабочего порога для компонента нет:
   * нельзя честно сказать ни «рабочая», ни «следовая».
   */
  | 'unrated'
  /**
   * Признанный UV-фильтр: функция определена (защита от УФ), но вклад и доза
   * по списку INCI не определяются. Отдельный бейдж, чтобы не выдавать «рабочую
   * дозу» там, где концентрация и фактический SPF/UVA не измерялись (они
   * подтверждаются тестами готового продукта, а не составом).
   */
  | 'uv_filter';

export interface NarrativeActiveRow {
  name: string;
  /** «Увлажнение · 3-я позиция» */
  meta: string;
  badge: ActiveBadge;
  badgeLabel: string;
  /** «Что это и зачем»: короткая строка-глосс (пустая, если данных нет). */
  gloss: string;
  comment: string;
}

export interface NarrativeAttentionCard {
  kind: 'warning' | 'info';
  title: string;
  body: string;
  /** Action-строка «→ Сделайте патч-тест…». */
  action?: string;
  /** Раскрывающийся список (например, компоненты без открытых данных). */
  expandable?: string[];
}

export interface NarrativeRationaleRow {
  id: string;
  title: string;
  score: number; // 0-10
  subline: string;
  contributors: string[];
}

export interface NarrativePersonalStrip {
  goal: string;
  goalTone: 'normal' | 'accent';
  pregnancy: string;
  pregnancyTone: 'ok' | 'nuance' | 'danger' | 'unknown';
  sensitive: string;
  sensitiveTone: 'ok' | 'nuance' | 'unknown';
}

export interface NarrativeRoutine {
  stepLine: string;
  compatible: string[];
  bagNote: string;
  bagNoteTone: 'ok' | 'warn';
}

export interface NarrativeModel {
  band: NarrativeBand;
  config: CategoryNarrativeConfig;
  title: string;
  subtitle: string;
  headline: string;
  paragraph: string;
  personal: NarrativePersonalStrip;
  rationale: NarrativeRationaleRow[];
  /** Ситуативное summary «что это сделает с кожей/волосами» (зона × характер формулы). */
  effectSummary: string;
  promises: NarrativePromise[];
  activesSummary: string;
  actives: NarrativeActiveRow[];
  attention: NarrativeAttentionCard[];
  routine: NarrativeRoutine | null;
  unknownCount: number;
  /**
   * Сверка «заявлено vs фактически»: null, если заявленное назначение не
   * определено (тогда UI предлагает пользователю выбрать его вручную — гибрид).
   */
  claimCheck: ClaimCheck | null;
  /** Предупреждения о слишком высоких дозах реактивных активов (также уходят в attention). */
  doseWarnings: DoseWarning[];
}

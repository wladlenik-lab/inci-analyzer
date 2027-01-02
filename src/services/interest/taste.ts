/**
 * Как из памяти интересов получается порядок ленты. Обычная арифметика: вкус,
 * свежесть и немного случайности. Нейросетей нет, и каждое слагаемое можно
 * назвать человеку словами.
 */
import type { Trace, Traces } from './interestStore';

const DAY = 86_400;
/** Вкусы меняются: через три недели событие весит вдвое меньше. */
const TASTE_HALF_LIFE = 21 * DAY;
/** Показанное недавно отдыхает; за четыре дня усталость падает вдвое. */
const FATIGUE_HALF_LIFE = 4 * DAY;
/** Открытое уже изучили: возвращаем не раньше, чем через пару недель. */
const KNOWN_HALF_LIFE = 14 * DAY;

const decay = (age: number, halfLife: number): number => 0.5 ** (Math.max(0, age) / halfLife);

/** Отношение к одному показанному: от «скрыл» до «положил в уход». */
export function attitude(trace: Trace): number {
  if (trace.hidden) return -2.6;
  const engaged =
    Math.min(3, trace.opened) + 2 * Math.min(3, trace.liked) + 1.5 * (trace.read ?? 0);
  if (engaged > 0) return engaged;
  // Мимо одной карточки проходят случайно, мимо четырёх — уже нет.
  return -0.3 * Math.min(4, Math.max(0, trace.shown - 1));
}

export type Taste = Map<string, number>;

/** Откуда узнали об интересе: этим же словом объясняем совет человеку. */
export type Source = 'favorite' | 'seen' | 'liked' | 'search' | 'page' | 'article' | 'analysis';

/** Одно наблюдение: о чём оно, насколько сильное и когда было. */
export interface Signal {
  features: readonly string[];
  weight: number;
  at: number;
  source: Source;
}

/**
 * Признак (марка, актив, тема) → симпатия от −1 до 1 и откуда она взялась.
 * Нелюбовь к одной сыворотке — не нелюбовь ко всем: категорию минус почти не трогает.
 */
export function learn(
  signals: readonly Signal[],
  now: number,
): { taste: Taste; sources: Map<string, Source> } {
  const sums = new Map<string, number>();
  const bySource = new Map<string, Map<Source, number>>();
  for (const { features, weight, at, source } of signals) {
    const value = weight * decay(now - at, TASTE_HALF_LIFE);
    if (value === 0) continue;
    for (const feature of new Set(features)) {
      const part = value < 0 && feature.startsWith('c:') ? value * 0.2 : value;
      sums.set(feature, (sums.get(feature) ?? 0) + part);
      const parts = bySource.get(feature) ?? new Map<Source, number>();
      parts.set(source, (parts.get(source) ?? 0) + part);
      bySource.set(feature, parts);
    }
  }
  return {
    taste: new Map([...sums].map(([feature, sum]) => [feature, Math.tanh(sum / 4)])),
    sources: new Map(
      [...bySource].map(([feature, parts]) => [
        feature,
        [...parts].reduce((best, part) => (part[1] > best[1] ? part : best))[0],
      ]),
    ),
  };
}

/** `featuresOf` возвращает undefined, если такого средства или статьи больше нет. */
export const traceSignals = (
  traces: Traces,
  featuresOf: (id: string) => readonly string[] | undefined,
): Signal[] =>
  Object.entries(traces).map(([id, trace]) => ({
    features: featuresOf(id) ?? [],
    weight: attitude(trace),
    at: trace.at,
    source: trace.liked > 0 ? 'liked' : 'seen',
  }));

/**
 * Насколько признак говорит о вкусе. Компонент (a) и марка (b) — о многом, вид
 * статьи (k), обложка (v) и категория (c) есть у сотен карточек сразу.
 */
const TELLING: Record<string, number> = { a: 1, b: 0.8, c: 0.5, v: 0.4, k: 0.3 };

/** Симпатия к карточке: самый сильный признак ведёт, остальные поддерживают. */
export function affinity(features: readonly string[], taste: Taste): number {
  const values = features.flatMap((feature) => {
    const value = taste.get(feature);
    return value === undefined ? [] : value * (TELLING[feature[0]] ?? 1);
  });
  if (values.length === 0) return 0;
  const strongest = values.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a));
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return 0.6 * strongest + 0.4 * mean;
}

/** 1 — ещё не видел, ближе к 0 — только что показывали или уже открывал. */
export function freshness(trace: Trace | undefined, now: number): number {
  if (!trace) return 1;
  const fatigue =
    Math.min(1, 0.45 * trace.shown) * decay(now - (trace.shownAt ?? trace.at), FATIGUE_HALF_LIFE);
  const known = trace.opened > 0 ? 0.6 * decay(now - trace.at, KNOWN_HALF_LIFE) : 0;
  return Math.max(0, 1 - Math.max(fatigue, known));
}

/** Повторяемая «случайность» 0..1: одна подборка не прыгает, следующая другая. */
export function chance(seed: string, id: string): number {
  let hash = 0x811c9dc5;
  const text = `${seed}|${id}`;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  // Последнее перемешивание: соседние id отличаются одним знаком.
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 0x2c1b3c6d);
  hash ^= hash >>> 12;
  return (hash >>> 0) / 2 ** 32;
}

/**
 * Жадный отбор с потолками: не больше `caps[i]` карточек на одно значение i-й
 * группы (марка, категория). Если по потолкам не набралось, добираем остальными.
 */
export function pickVaried<T>(
  ranked: readonly T[],
  limit: number,
  groupsOf: (item: T) => readonly string[],
  caps: readonly number[],
): T[] {
  const used = new Map<string, number>();
  const picked: T[] = [];
  let rest = [...ranked];
  // Мест больше, чем разного: отпускаем ограничения с последнего, первое держится дольше всех.
  for (let strict = caps.length; strict >= 0 && picked.length < limit; strict--) {
    const skipped: T[] = [];
    for (const item of rest) {
      const groups = groupsOf(item);
      const full = groups.some(
        (group, i) => i < strict && (used.get(`${i}:${group}`) ?? 0) >= (caps[i] ?? limit),
      );
      if (full || picked.length >= limit) {
        skipped.push(item);
        continue;
      }
      groups.forEach((group, i) => used.set(`${i}:${group}`, (used.get(`${i}:${group}`) ?? 0) + 1));
      picked.push(item);
    }
    rest = skipped;
  }
  return picked;
}

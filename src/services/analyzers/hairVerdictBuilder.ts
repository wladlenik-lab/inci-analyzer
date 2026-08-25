import { ProductVerdict } from '../../types/productAnalysis';

export type HairVerdictText = string | null | undefined | false;

export interface HairVerdictCopy {
  category: string;
  oneLiner: string;
}

export interface HairVerdictScenario {
  when: boolean;
  category: string;
  oneLiner: string;
}

type HairVerdictScenarioChoice = HairVerdictCopy;

interface BuildHairVerdictInput {
  scenario: HairVerdictScenarioChoice;
  parts?: HairVerdictText[];
  fallbackDetailedExplanation: string;
  detailSuffix?: string;
  bestFor?: HairVerdictText[];
  avoidIf?: HairVerdictText[];
  defaultBestFor?: string[];
}

export interface HairVerdictListBuilder {
  add: (...items: HairVerdictText[]) => HairVerdictListBuilder;
  addWhen: (condition: unknown, ...items: HairVerdictText[]) => HairVerdictListBuilder;
  toArray: () => HairVerdictText[];
}

function compactUnique(items: HairVerdictText[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of items) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    result.push(trimmed);
  }

  return result;
}

export function createHairVerdictList(...initialItems: HairVerdictText[]): HairVerdictListBuilder {
  const items: HairVerdictText[] = [...initialItems];

  const builder: HairVerdictListBuilder = {
    add: (...nextItems) => {
      items.push(...nextItems);
      return builder;
    },
    addWhen: (condition, ...nextItems) => {
      if (condition) {
        items.push(...nextItems);
      }
      return builder;
    },
    toArray: () => [...items],
  };

  return builder;
}

export function createHairScenario(when: boolean, copy: HairVerdictCopy): HairVerdictScenario {
  return {
    when,
    category: copy.category,
    oneLiner: copy.oneLiner,
  };
}

export function pickHairVerdictCopy(
  condition: unknown,
  matching: HairVerdictCopy,
  fallback: HairVerdictCopy,
): HairVerdictCopy {
  return condition ? matching : fallback;
}

export function selectHairVerdictScenario(
  scenarios: HairVerdictScenario[],
  fallback: HairVerdictScenarioChoice,
): HairVerdictScenarioChoice {
  const match = scenarios.find((scenario) => scenario.when);
  return match ? { category: match.category, oneLiner: match.oneLiner } : fallback;
}

export function buildHairVerdict(input: BuildHairVerdictInput): ProductVerdict {
  const parts = compactUnique(input.parts ?? []);
  const bestFor = compactUnique(input.bestFor ?? []);
  const avoidIf = compactUnique(input.avoidIf ?? []);
  const detailedExplanationParts =
    parts.length > 0 ? parts : [input.fallbackDetailedExplanation.trim()];

  if (input.detailSuffix?.trim()) {
    detailedExplanationParts.push(input.detailSuffix.trim());
  }

  return {
    category: input.scenario.category,
    oneLiner: input.scenario.oneLiner,
    detailedExplanation: detailedExplanationParts.join(' ').trim(),
    bestFor:
      bestFor.length > 0 ? bestFor : compactUnique(input.defaultBestFor ?? ['Все типы волос']),
    avoidIf,
  };
}

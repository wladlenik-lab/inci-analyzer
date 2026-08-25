import { ProductVerdict } from '../../types/productAnalysis';

export type FaceVerdictText = string | null | undefined | false;

export interface FaceVerdictCopy {
  category: string;
  oneLiner: string;
}

interface BuildFaceVerdictInput {
  scenario: FaceVerdictCopy;
  parts?: FaceVerdictText[];
  fallbackDetailedExplanation: string;
  detailSuffix?: string;
  bestFor?: FaceVerdictText[];
  avoidIf?: FaceVerdictText[];
  defaultBestFor?: string[];
}

export interface FaceVerdictListBuilder {
  add: (...items: FaceVerdictText[]) => FaceVerdictListBuilder;
  addWhen: (condition: unknown, ...items: FaceVerdictText[]) => FaceVerdictListBuilder;
  toArray: () => FaceVerdictText[];
}

function compactUnique(items: FaceVerdictText[]): string[] {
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

export function createFaceVerdictList(...initialItems: FaceVerdictText[]): FaceVerdictListBuilder {
  const items: FaceVerdictText[] = [...initialItems];

  const builder: FaceVerdictListBuilder = {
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

export function buildFaceVerdict(input: BuildFaceVerdictInput): ProductVerdict {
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
      bestFor.length > 0 ? bestFor : compactUnique(input.defaultBestFor ?? ['Все типы кожи']),
    avoidIf,
  };
}

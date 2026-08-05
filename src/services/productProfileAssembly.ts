import type {
  ActiveCoverageSummary,
  ActiveEvidenceSignal,
  Ingredient,
  ProductProfile,
} from "../types";
import type { IngredientDBEntry } from "../data/ingredientsDatabase";
import { computeProductActions, getDominantAction } from "./productActions";
import { normalizeIngredientName as cleanName } from "../data/ingestRegistry";
import { useTranslation, Language } from "../i18n";

function compactUniqueLabels(items: Array<string | null | undefined>): string[] {
  return [...new Set(items.map((item) => item?.trim()).filter((item): item is string => !!item))];
}

function isProfilePlaceholder(label: string | undefined): boolean {
  if (!label) return true;
  return label.startsWith("cosmeticBag.") || label.startsWith("result.");
}

function sanitizeLabels(items: string[] | undefined): string[] {
  return compactUniqueLabels(items || []).filter((item) => !isProfilePlaceholder(item));
}

export function mergeSuitabilityLabels(
  base: string[] | undefined,
  evidence: string[] | undefined,
  fallbackLabel: string,
): string[] {
  const merged = compactUniqueLabels([
    ...sanitizeLabels(evidence),
    ...sanitizeLabels(base),
  ]);

  if (merged.length > 0) return merged.slice(0, 4);
  return [fallbackLabel];
}

function buildEvidenceAwareOneLiner(params: {
  fallbackOneLiner?: string;
  dominantActionLabel?: string;
  bestFor: string[];
  activeCoverage?: ActiveCoverageSummary;
  preferFallbackOneLiner?: boolean;
  translate: (key: string, options?: Record<string, unknown>) => string;
}): string {
  const {
    fallbackOneLiner,
    dominantActionLabel,
    bestFor,
    activeCoverage,
    preferFallbackOneLiner,
    translate,
  } = params;

  if (preferFallbackOneLiner && fallbackOneLiner && !isProfilePlaceholder(fallbackOneLiner)) {
    return fallbackOneLiner;
  }

  const primaryBestFor = bestFor[0];
  const coverageLabel = activeCoverage?.coverageLabel;
  const hasSupportedCoverage =
    coverageLabel === "strong" || coverageLabel === "moderate";
  const hasLimitedCoverage =
    coverageLabel === "limited" || coverageLabel === "minimal";

  // Ф2: шаблоны oneLiner живут в i18n (result.oneLiner*) с плейсхолдерами.
  if (dominantActionLabel && primaryBestFor && hasSupportedCoverage) {
    return translate("result.oneLinerStrong", {
      action: dominantActionLabel.toLowerCase(),
      scenario: primaryBestFor,
    });
  }

  if (dominantActionLabel && primaryBestFor && hasLimitedCoverage) {
    return translate("result.oneLinerSupportive", {
      action: dominantActionLabel.toLowerCase(),
      scenario: primaryBestFor,
    });
  }

  if (dominantActionLabel && hasSupportedCoverage) {
    return translate("result.oneLinerEvidence", {
      action: dominantActionLabel.toLowerCase(),
    });
  }

  if (dominantActionLabel && primaryBestFor) {
    return translate("result.oneLinerBet", {
      action: dominantActionLabel.toLowerCase(),
      scenario: primaryBestFor,
    });
  }

  if (fallbackOneLiner && !isProfilePlaceholder(fallbackOneLiner)) {
    return fallbackOneLiner;
  }

  return translate("result.oneLinerGeneric");
}

function getBestForFallbackFromAction(dominantActionLabel?: string): string {
  const label = dominantActionLabel?.toLowerCase() || "";

  if (label.includes("анти-эйдж")) return "Антивозрастной уход";
  if (label.includes("осветлен")) return "Тусклый тон и пост-акне";
  if (label.includes("жирности") || label.includes("акне")) return "Жирная кожа и воспаления";
  if (label.includes("увлажн")) return "Обезвоженная кожа";
  if (label.includes("барьер")) return "Ослабленный барьер";
  if (label.includes("успоко")) return "Чувствительная кожа";
  if (label.includes("солнцезащ")) return "Ежедневная фотозащита";
  if (label.includes("очищен")) return "Базовое очищение";
  if (label.includes("кондиционир")) return "Сухая и поврежденная длина";
  if (label.includes("укреплен")) return "Ослабленные волосы";
  if (label.includes("кожи головы")) return "Чувствительная кожа головы";

  return "Универсальный уход";
}

interface AssembleProductProfileInput {
  fallbackProfile: ProductProfile;
  ingredients: Ingredient[];
  dbMap: Map<string, IngredientDBEntry>;
  isHairProduct?: boolean;
  activeSignals?: ActiveEvidenceSignal[];
  activeCoverage?: ActiveCoverageSummary;
  suitability?: {
    bestFor: string[];
    avoidIf: string[];
  };
  preferFallbackOneLiner?: boolean;
  /** Язык пользователя — для oneLiner-шаблонов из i18n (Ф2). */
  language?: Language;
}

export function assembleProductProfile(
  input: AssembleProductProfileInput,
): ProductProfile {
  const {
    fallbackProfile,
    ingredients,
    dbMap,
    isHairProduct = false,
    activeSignals,
    activeCoverage,
    suitability,
    preferFallbackOneLiner = false,
    language,
  } = input;

  // eslint-disable-next-line react-hooks/rules-of-hooks -- useTranslation is a pure translator factory here, not a real React hook
  const { t } = useTranslation(language ?? "ru");

  const actions =
    activeSignals && activeSignals.length > 0
      ? computeProductActions(ingredients, dbMap, cleanName, isHairProduct, activeSignals)
      : fallbackProfile.actions.length > 0
        ? fallbackProfile.actions
        : computeProductActions(ingredients, dbMap, cleanName, isHairProduct);

  const dominantAction = getDominantAction(actions);
  const bestFor = mergeSuitabilityLabels(
    fallbackProfile.bestFor,
    suitability?.bestFor,
    getBestForFallbackFromAction(dominantAction?.labelRu),
  );
  const avoidIf = mergeSuitabilityLabels(
    fallbackProfile.avoidIf,
    suitability?.avoidIf,
    "Нет специфических противопоказаний",
  );

  return {
    ...fallbackProfile,
    actions,
    bestFor,
    avoidIf,
    oneLiner: buildEvidenceAwareOneLiner({
      fallbackOneLiner: fallbackProfile.oneLiner,
      dominantActionLabel: dominantAction?.labelRu,
      bestFor,
      activeCoverage,
      preferFallbackOneLiner,
      translate: t as (key: string, options?: Record<string, unknown>) => string,
    }),
  };
}

import { CosmeticBagItem, UserProfile, InlineRoutineAnalysis, RoutineConflict } from "../types";
import { analyzeRoutineInline } from "./localAnalysisService";
import { analyzeHairRoutine, HairRoutineAnalysis } from "./hairRoutineAnalysis";
import { resolveIngredientsByNames } from "./ingredientDbService";

export interface ProfileAwareAnalysis extends InlineRoutineAnalysis {
  profileWarnings: ProfileWarning[];
  concernCoverage: { concern: string; addressed: boolean; missing: string[] }[];
  skinTypeTips: string[];
  weeklySchedule: WeeklyDay[];
  hairRoutine?: HairRoutineAnalysis;
  seasonalNotes?: string[];
}

export interface ProfileWarning {
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string;
  product?: string;
}

export interface WeeklyDay {
  day: string;
  am: string[]; // product names
  pm: string[];
  notes: string;
}

const PREGNANCY_UNSAFE = [
  "retinol", "retinal", "retinaldehyde", "retinyl", "retinoic acid",
  "tretinoin", "adapalene", "tazarotene", "isotretinoin",
  "salicylic acid", "benzoyl peroxide", "hydroquinone",
];

const CONFLICT_PAIRS = [
  {
    a: /retinol|tretinoin|adapalene/i,
    b: /glycolic|salicylic|lactic|mandelic|aha|bha/i,
    reason: "cosmeticBag.conflictRetinolAcidReason",
    recommendation: "cosmeticBag.conflictRetinolAcidRec",
    severity: "warning" as const
  },
  {
    a: /ascorbic acid|vitamin c/i,
    b: /niacinamide/i,
    reason: "cosmeticBag.conflictVitCNiacinamideReason",
    recommendation: "cosmeticBag.conflictVitCNiacinamideRec",
    severity: "info" as const // Often okay but can cause flushing
  },
  {
    a: /peptide/i,
    b: /glycolic|salicylic|lactic|mandelic|aha|bha/i,
    reason: "cosmeticBag.conflictPeptideAcidReason",
    recommendation: "cosmeticBag.conflictPeptideAcidRec",
    severity: "warning" as const // Acids can denature peptides
  },
  {
    a: /copper peptide/i,
    b: /ascorbic acid|vitamin c/i,
    reason: "cosmeticBag.conflictCopperVitCReason",
    recommendation: "cosmeticBag.conflictCopperVitCRec",
    severity: "warning" as const
  },
  {
    a: /benzoyl peroxide/i,
    b: /retinol|tretinoin|adapalene/i,
    reason: "cosmeticBag.conflictBpoRetinolReason",
    recommendation: "cosmeticBag.conflictBpoRetinolRec",
    severity: "critical" as const
  }
];

const HIGH_CONCENTRATION_PATTERNS = [
  { pattern: /\b(\d{1,2})%?\s*ascorbic\b/i, threshold: 15, name: "Аскорбиновая кислота" },
  { pattern: /\b(\d{1,2})%?\s*glycolic\b/i, threshold: 10, name: "Гликолевая кислота" },
  { pattern: /\b(\d{1,2})%?\s*salicylic\b/i, threshold: 2, name: "Салициловая кислота" },
  { pattern: /\b(\d{1,2})%?\s*lactic\b/i, threshold: 10, name: "Молочная кислота" },
  { pattern: /\b(\d{1,2})%?\s*retinol\b/i, threshold: 1, name: "Ретинол" },
  { pattern: /\b(\d{1,2})%?\s*niacinamide\b/i, threshold: 10, name: "Ниацинамид" },
];

function extractConcentration(text: string, pattern: RegExp): number {
  const match = text.match(pattern);
  if (match && match[1]) {
    return parseInt(match[1], 10);
  }
  return 0;
}

function checkAllergies(items: CosmeticBagItem[], allergies: string[]): ProfileWarning[] {
  const warnings: ProfileWarning[] = [];
  const allergySet = new Set(allergies.map(a => a.toLowerCase()));
  for (const item of items) {
    for (const ing of item.ingredients) {
      const name = ing.name.toLowerCase();
      for (const allergy of allergySet) {
        if (name.includes(allergy)) {
          warnings.push({
            severity: "critical",
            title: `Аллерген обнаружен: ${ing.name}`,
            detail: `В "${item.name}" найден ингредиент "${ing.name}", на который у вас аллергия. Удалите продукт из рутины.`,
            product: item.name,
          });
        }
      }
    }
  }
  return warnings;
}

function checkPregnancy(items: CosmeticBagItem[], pregnancy: boolean): ProfileWarning[] {
  if (!pregnancy) return [];
  const warnings: ProfileWarning[] = [];
  for (const item of items) {
    const raw = [
      item.rawComposition || "",
      ...item.ingredients.map(ing => ing.name),
    ].join(" ").toLowerCase();
    for (const unsafe of PREGNANCY_UNSAFE) {
      if (raw.includes(unsafe)) {
        warnings.push({
          severity: "critical",
          title: `Небезопасно при беременности: ${unsafe}`,
          detail: `В "${item.name}" содержится ${unsafe}, который не рекомендуется во время беременности. Замените на безопасную альтернативу (например, азелаиновую кислоту или ниацинамид).`,
          product: item.name,
        });
        break; // one warning per product
      }
    }
  }
  return warnings;
}

function checkConcentrationSensitivity(items: CosmeticBagItem[], sensitivity: string): ProfileWarning[] {
  if (sensitivity !== "high" && sensitivity !== "medium") return [];
  const warnings: ProfileWarning[] = [];
  for (const item of items) {
    const raw = item.rawComposition || "";
    for (const check of HIGH_CONCENTRATION_PATTERNS) {
      const conc = extractConcentration(raw, check.pattern);
      if (conc === 0) continue;
      if (sensitivity === "high" && conc >= check.threshold) {
        warnings.push({
          severity: "warning",
          title: `Высокая концентрация ${check.name}`,
          detail: `В "${item.name}" ${check.name} ${conc}%. При высокой чувствительности кожи это может вызвать раздражение, покраснение и шелушение. Начните с более низкой концентрации (${Math.max(2, check.threshold - 5)}%) или чередуйте через день.`,
          product: item.name,
        });
      } else if (sensitivity === "medium" && conc > check.threshold + 5) {
        warnings.push({
          severity: "info",
          title: `Повышенная концентрация ${check.name}`,
          detail: `В "${item.name}" ${check.name} ${conc}%. При средней чувствительности следите за реакцией кожи. При появлении дискомфорта снизьте частоту использования.`,
          product: item.name,
        });
      }
    }
  }
  return warnings;
}

function checkSkinTypeFit(items: CosmeticBagItem[], skinType: string): { tips: string[]; conflicts: RoutineConflict[] } {
  const tips: string[] = [];
  const conflicts: RoutineConflict[] = [];

  const hasRichCream = items.some(i => i.productType === "cream" && i.ingredients.some(ing =>
    /shea|карите|масло|oil(?!\s*free)/i.test(ing.name)
  ));
  const hasLightGel = items.some(i => i.productType === "cream" && i.ingredients.some(ing =>
    /gel|гель|hyaluronic/i.test(ing.name)
  ));

  if (skinType === "oily") {
    if (hasRichCream && !hasLightGel) {
      tips.push("cosmeticBag.skinTipOilyRichCream");
    }
    const hasComedogenic = items.some(i =>
      i.ingredients.some(ing => /coconut oil|cocos nucifera|isopropyl myristate/i.test(ing.name))
    );
    if (hasComedogenic) {
      conflicts.push({
        severity: "warning",
        products: items.filter(i => i.ingredients.some(ing => /coconut oil|cocos nucifera|isopropyl myristate/i.test(ing.name))).map(i => i.name),
        reason: "cosmeticBag.conflictComedogenicOilyReason",
        recommendation: "cosmeticBag.conflictComedogenicOilyRec",
      });
    }
  }

  if (skinType === "dry") {
    if (!hasRichCream) {
      tips.push("cosmeticBag.skinTipDryNoCream");
    }
  }

  if (skinType === "sensitive") {
    const hasFragrance = items.some(i =>
      i.ingredients.some(ing => /fragrance|parfum|essential oil|эфирное/i.test(ing.name))
    );
    if (hasFragrance) {
      tips.push("cosmeticBag.skinTipSensitiveFragrance");
    }
  }

  return { tips, conflicts };
}

function checkConcernCoverage(items: CosmeticBagItem[], concerns: string[]): { concern: string; addressed: boolean; missing: string[] }[] {
  const coverage: { concern: string; addressed: boolean; missing: string[] }[] = [];
  const allIngredients = items.flatMap(i => i.ingredients.map(ing => ing.name.toLowerCase()));
  const hasProductType = (type: string) => items.some(i => i.productType === type);

  for (const concern of concerns) {
    const c = concern.toLowerCase();
    let addressed = false;
    const missing: string[] = [];

    if (c.includes("акне") || c.includes("acne")) {
      addressed = allIngredients.some(n => /salicylic|benzoyl|niacinamide|azelaic/i.test(n));
      if (!addressed) missing.push("салициловая кислота", "ниацинамид", "азелаиновая кислота");
    }
    if (c.includes("морщин") || c.includes("antiage") || c.includes("anti-age")) {
      addressed = allIngredients.some(n => /retinol|tretinoin|peptide|bakuchiol/i.test(n));
      if (!addressed) missing.push("ретинол", "пептиды", "бакучиол");
    }
    if (c.includes("пигментац") || c.includes("тон") || c.includes("brighten")) {
      addressed = allIngredients.some(n => /ascorbic|arbutin|tranexamic|azelaic|niacinamide/i.test(n));
      if (!addressed) missing.push("витамин C", "арбутин", "транексамовая кислота");
    }
    if (c.includes("увлажнен") || c.includes("hydrat")) {
      addressed = hasProductType("cream") || allIngredients.some(n => /hyaluronic|ceramide|panthenol/i.test(n));
      if (!addressed) missing.push("гиалуроновая кислота", "церамиды", "пантенол");
    }
    if (c.includes("поры") || c.includes("pore")) {
      addressed = allIngredients.some(n => /niacinamide|salicylic|retinol/i.test(n));
      if (!addressed) missing.push("ниацинамид", "BHA", "ретинол");
    }
    if (c.includes("чувствительн") || c.includes("sensitiv")) {
      addressed = allIngredients.some(n => /centella|madecassoside|panthenol|azulene|allantoin/i.test(n));
      if (!addressed) missing.push("центелла", "пантенол", "азулен");
    }

    coverage.push({ concern, addressed, missing });
  }

  return coverage;
}

function checkConflictPairs(items: CosmeticBagItem[]): RoutineConflict[] {
  const conflicts: RoutineConflict[] = [];
  
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const prodA = items[i];
      const prodB = items[j];
      
      // Use both raw composition and parsed ingredients for better accuracy
      const compositionA = (prodA.rawComposition || "").toLowerCase();
      const compositionB = (prodB.rawComposition || "").toLowerCase();
      const ingredientsA = prodA.ingredients.map(ing => ing.name.toLowerCase());
      const ingredientsB = prodB.ingredients.map(ing => ing.name.toLowerCase());

      for (const pair of CONFLICT_PAIRS) {
        const matchA = pair.a.test(compositionA) || ingredientsA.some(n => pair.a.test(n));
        const matchB = pair.b.test(compositionB) || ingredientsB.some(n => pair.b.test(n));
        
        const reverseMatchA = pair.b.test(compositionA) || ingredientsA.some(n => pair.b.test(n));
        const reverseMatchB = pair.a.test(compositionB) || ingredientsB.some(n => pair.a.test(n));

        if ((matchA && matchB) || (reverseMatchA && reverseMatchB)) {
          conflicts.push({
            severity: pair.severity,
            products: [prodA.name, prodB.name],
            reason: pair.reason,
            recommendation: pair.recommendation,
          });
        }
      }
    }
  }
  
  return conflicts;
}

function checkPHConflicts(items: CosmeticBagItem[]): RoutineConflict[] {
  const conflicts: RoutineConflict[] = [];
  const cleansers = items.filter(i => i.productType === 'cleanser');
  const acidActives = items.filter(i => 
    i.ingredients.some(ing => /glycolic|salicylic|lactic|mandelic|ascorbic acid/i.test(ing.name))
  );

  for (const cleanser of cleansers) {
    for (const acidProd of acidActives) {
      if (cleanser.timeOfDay === acidProd.timeOfDay || cleanser.timeOfDay === 'both' || acidProd.timeOfDay === 'both') {
        conflicts.push({
          severity: "info",
          products: [cleanser.name, acidProd.name],
          reason: "cosmeticBag.conflictPHReason",
          recommendation: "cosmeticBag.conflictPHRec",
        });
      }
    }
  }
  return conflicts;
}

function buildWeeklySchedule(items: CosmeticBagItem[], profile: UserProfile): WeeklyDay[] {
  const days = ["cosmeticBag.dayMon", "cosmeticBag.dayTue", "cosmeticBag.dayWed", "cosmeticBag.dayThu", "cosmeticBag.dayFri", "cosmeticBag.daySat", "cosmeticBag.daySun"];
  const amItems = items.filter(i => i.timeOfDay === "am" || i.timeOfDay === "both");
  const pmItems = items.filter(i => i.timeOfDay === "pm" || i.timeOfDay === "both");

  const hasRetinol = pmItems.some(i => i.ingredients.some(ing => /retinol|tretinoin|adapalene/i.test(ing.name)));
  const hasAcid = pmItems.some(i => i.ingredients.some(ing => /glycolic|salicylic|lactic|mandelic|aha|bha/i.test(ing.name)));
  const hasVitaminC = amItems.some(i => i.ingredients.some(ing => /ascorbic|vitamin c/i.test(ing.name)));
  const sensitivity = profile.sensitivity;

  return days.map((day, idx) => {
    const isRestDay = sensitivity === "high" && (idx === 2 || idx === 5); // Wed & Sat rest
    let am = amItems.map(i => i.name);
    let pm = pmItems.map(i => i.name);
    let notes = "";

    // 1. Alternating actives in the evening
    if (hasRetinol && hasAcid) {
      if (idx % 2 === 0) {
        pm = pmItems.filter(i => !i.ingredients.some(ing => /glycolic|salicylic|lactic|mandelic|aha|bha/i.test(ing.name))).map(i => i.name);
        notes = "cosmeticBag.weeklyNoteRetinolDay";
      } else {
        pm = pmItems.filter(i => !i.ingredients.some(ing => /retinol|tretinoin|adapalene/i.test(ing.name))).map(i => i.name);
        notes = "cosmeticBag.weeklyNoteAcidDay";
      }
    } else if (hasRetinol) {
      // Retinol sandwich or skip days for sensitive skin
      if (sensitivity === "high" && idx % 2 !== 0) {
        pm = pmItems.filter(i => !i.ingredients.some(ing => /retinol|tretinoin|adapalene/i.test(ing.name))).map(i => i.name);
        notes = "cosmeticBag.weeklyNoteRestDay";
      }
    }

    // 2. Vitamin C in the morning (Antioxidant boost)
    if (hasVitaminC && idx % 2 === 0) {
      notes = notes ? `${notes} + Vitamin C AM` : "cosmeticBag.weeklyNoteVitCDay";
    }

    // 3. Rest days for sensitive skin
    if (isRestDay) {
      pm = pmItems.filter(i => i.productType === "cleanser" || i.productType === "toner" || i.productType === "cream").map(i => i.name);
      notes = "cosmeticBag.weeklyNoteRestDay";
    }

    if (sensitivity === "high" && !notes) {
      notes = "cosmeticBag.weeklyNoteHighSensitivity";
    }

    return {
      day,
      am,
      pm,
      notes,
    };
  });
}

function getSeasonalNotes(): string[] {
  const month = new Date().getMonth(); // 0-11
  const notes: string[] = [];

  // Winter: 11, 0, 1
  if (month === 11 || month === 0 || month === 1) {
    notes.push("cosmeticBag.seasonalWinterDryness");
    notes.push("cosmeticBag.seasonalWinterBarrier");
  } 
  // Spring: 2, 3, 4
  else if (month >= 2 && month <= 4) {
    notes.push("cosmeticBag.seasonalSpringUv");
    notes.push("cosmeticBag.seasonalSpringTexture");
  }
  // Summer: 5, 6, 7
  else if (month >= 5 && month <= 7) {
    notes.push("cosmeticBag.seasonalSummerProtection");
    notes.push("cosmeticBag.seasonalSummerAntioxidants");
  }
  // Autumn: 8, 9, 10
  else {
    notes.push("cosmeticBag.seasonalAutumnRecovery");
    notes.push("cosmeticBag.seasonalAutumnActives");
  }

  return notes;
}

export async function analyzeRoutineWithProfile(
  items: CosmeticBagItem[],
  profile: UserProfile,
): Promise<ProfileAwareAnalysis> {
  const base = analyzeRoutineInline(items);
  const warnings: ProfileWarning[] = [];
  
  // Resolve ingredients for deep analysis
  const allNames = items.flatMap(i => i.ingredients.map(ing => ing.name));
  const dbMap = await resolveIngredientsByNames(allNames);

  // Allergy check
  if (profile.allergies && profile.allergies.length > 0) {
    warnings.push(...checkAllergies(items, profile.allergies));
  }

  // Pregnancy check
  if (profile.pregnancy) {
    warnings.push(...checkPregnancy(items, profile.pregnancy));
  }

  // Concentration + sensitivity
  warnings.push(...checkConcentrationSensitivity(items, profile.sensitivity));

  // Skin type fit
  const { tips, conflicts: skinConflicts } = checkSkinTypeFit(items, profile.skinType);

  // Concern coverage
  const concernCoverage = checkConcernCoverage(items, profile.concerns || []);
  for (const cc of concernCoverage) {
    if (!cc.addressed && cc.missing.length > 0) {
      tips.push(`cosmeticBag.concernMissingTip:${cc.concern}:${cc.missing.slice(0, 2).join(", ")}`);
    }
  }

  // Weekly schedule
  const weeklySchedule = buildWeeklySchedule(items, profile);

  // Seasonal context
  const seasonalNotes = getSeasonalNotes();

  // Hair Analysis
  const hairRoutine = analyzeHairRoutine(items, profile, dbMap);
  const extraConflicts = checkConflictPairs(items);
  const phConflicts = checkPHConflicts(items);
  const allConflicts = [...base.conflicts, ...skinConflicts, ...hairRoutine.conflicts, ...extraConflicts, ...phConflicts];

  // Recalculate health based on profile warnings
  let health = base.health;
  let healthLabel = base.healthLabel;

  const hasCriticalProfile = warnings.some(w => w.severity === "critical") || 
                            hairRoutine.conflicts.some(c => c.severity === 'critical');
  const hasWarningProfile = warnings.some(w => w.severity === "warning") ||
                           hairRoutine.conflicts.some(c => c.severity === 'warning');

  if (hasCriticalProfile) {
    health = "red";
    healthLabel = "cosmeticBag.profileWarningsTitle";
  } else if (hasWarningProfile && health === "green") {
    health = "yellow";
    healthLabel = "cosmeticBag.profileWarningsTitle";
  }

  return {
    ...base,
    health,
    healthLabel,
    conflicts: allConflicts,
    profileWarnings: warnings,
    concernCoverage,
    skinTypeTips: tips,
    weeklySchedule,
    hairRoutine,
    seasonalNotes,
  };
}

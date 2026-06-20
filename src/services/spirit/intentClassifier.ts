/**
 * Intent Classifier for Spirit AI Expert System.
 *
 * Uses keyword patterns + regex to classify user questions into intents.
 * Supports both Russian and English. Handles compound questions.
 */

export type IntentType =
  | 'INGREDIENT_INFO'
  | 'INGREDIENT_SAFETY'
  | 'INGREDIENT_CONCENTRATION'
  | 'INGREDIENT_COMPARE'
  | 'INGREDIENT_COMBINE'
  | 'USAGE_TIMING'
  | 'ROUTINE_ANALYSIS'
  | 'CATEGORY_SEARCH'
  | 'SEASONAL_ADVICE'
  | 'GENERAL_SKINCARE'
  | 'HELP';

export interface IntentResult {
  intent: IntentType;
  confidence: number; // 0-1
  secondaryIntent?: IntentType;
  isCompound: boolean;
}

// ─── Pattern definitions ───────────────────────────────────────────────────────
// Each intent has a set of regex patterns (both RU and EN) and a priority.
// Higher priority wins when multiple intents match.
interface IntentPattern {
  intent: IntentType;
  patterns: RegExp[];
  priority: number;
}

const INTENT_PATTERNS: IntentPattern[] = [
  // ── USAGE_TIMING (higher priority — specific question type) ──
  {
    intent: 'USAGE_TIMING',
    patterns: [
      /когда\s*(нанос|использ|примен)/i,
      /когда\s*лучше/i,
      /в\s*какое\s*врем/i,
      /утром\s*или\s*вечером/i,
      /when\s*(to\s*apply|should\s*i|use|best\s*time)/i,
      /morning\s*or\s*(evening|night)/i,
      /am\s*or\s*pm/i,
      /order\s*of\s*application/i,
      /порядок\s*нанес/i,
      /(состав|собра|постро|подбор|подобрат).{0,12}рутин/i,
      /рутин.{0,12}(состав|собра|постро|подобрат)/i,
      /build.{0,12}routine/i,
    ],
    priority: 85,
  },

  // ── INGREDIENT_COMBINE ──
  {
    intent: 'INGREDIENT_COMBINE',
    patterns: [
      /можно\s*(ли\s*)?(сочет|комбинир|смеш|использ.*вмест)/i,
      /совместим/i,
      /mix\s*(with|and|\w+\s+and)/i,
      /combine\s*(with|and|\w+\s+and)/i,
      /use\s*together/i,
      /use\s*with/i,
      /can\s*i\s*(use|combine|mix|apply)/i,
      /сочета/i,
      /комбиниру/i,
    ],
    priority: 82,
  },

  // ── INGREDIENT_CONCENTRATION (higher priority — more specific) ──
  {
    intent: 'INGREDIENT_CONCENTRATION',
    patterns: [
      /концентрац/i,
      /процент/i,
      /\b%\b/,
      /сколько\s*%/i,
      /working\s*conc/i,
      /effective\s*(conc|dose|amount)/i,
      /what\s*(%|percent|concentration)/i,
      /минимальн/i,
      /max.*safe/i,
      /дозировк/i,
    ],
    priority: 90,
  },

  // ── INGREDIENT_SAFETY ──
  {
    intent: 'INGREDIENT_SAFETY',
    patterns: [
      /безопас/i,
      /вреден/i,
      /вредн/i,
      /опасен/i,
      /опасн/i,
      /токсич/i,
      /при беремен/i,
      /беремен.*можн/i,
      /можно.*беремен/i,
      /safe\b/i,
      /harmful/i,
      /dangerous/i,
      /toxic/i,
      /pregnancy/i,
      /pregnant/i,
      /allerg/i,
      /аллерг/i,
      /раздраж/i,
      /irritat/i,
      /comedogen/i,
      /комедоген/i,
    ],
    priority: 80,
  },

  // ── INGREDIENT_COMPARE ──
  {
    intent: 'INGREDIENT_COMPARE',
    patterns: [
      /\bvs\b/i,
      /или\b/i,
      /\bversus\b/i,
      /сравн/i,
      /разниц/i,
      /лучше.*чем/i,
      /difference\s*between/i,
      /compare/i,
      /что\s*лучше/i,
      /what.s\s*better/i,
    ],
    priority: 75,
  },

  // ── ROUTINE_ANALYSIS ──
  {
    intent: 'ROUTINE_ANALYSIS',
    patterns: [
      /мо[ея]\s*(рутин|средств|косметичк|сумк)/i,
      /my\s*(routine|bag|products|shelf)/i,
      /анализ.*рутин/i,
      /analyze.*routine/i,
      /что\s*в\s*(моей|моем)/i,
      /what.s\s*in\s*my/i,
      /конфликт/i,
      /conflict/i,
      /совместим/i,
      /compatib/i,
    ],
    priority: 70,
  },

  // ── CATEGORY_SEARCH ──
  {
    intent: 'CATEGORY_SEARCH',
    patterns: [
      /найди/i,
      /покажи/i,
      /покаж\b/i,
      /список/i,
      /\blist\b/i,
      /\bshow\b.*\b(all|me)\b/i,
      /\bfind\b/i,
      /\bsearch\b/i,
      /антиоксидант/i,
      /antioxidant/i,
      /uv\s*filter/i,
      /ув\s*фильтр/i,
      /поиск/i,
    ],
    priority: 60,
  },

  // ── SEASONAL_ADVICE ──
  {
    intent: 'SEASONAL_ADVICE',
    patterns: [
      /сезон/i,
      /season/i,
      /зим/i,
      /winter/i,
      /лет/i,
      /summer/i,
      /весн/i,
      /spring/i,
      /осен/i,
      /autumn/i,
      /fall\b/i,
      /совет.*сезон/i,
      /seasonal\s*tip/i,
    ],
    priority: 55,
  },

  // ── GENERAL_SKINCARE ──
  {
    intent: 'GENERAL_SKINCARE',
    patterns: [
      /как\s*(защит|ухажив|правильн|избеж)/i,
      /how\s*to\s*(protect|care|avoid|use)/i,
      /совет.*(?:кож|лиц|spf|солнц)/i,
      /\bspf\b/i,
      /солнц/i,
      /\bsun\b/i,
      /увлажн/i,
      /moistur/i,
      /акне/i,
      /\bacne\b/i,
      /морщин/i,
      /wrinkl/i,
      /поры/i,
      /\bpores?\b/i,
      /способ/i,
      /метод/i,
    ],
    priority: 40,
  },

  // ── INGREDIENT_INFO (catch-all for ingredient questions) ──
  {
    intent: 'INGREDIENT_INFO',
    patterns: [
      /что\s*такое/i,
      /что\s*это/i,
      /расскажи.*(?:о|про)/i,
      /опиши/i,
      /что\s*делает/i,
      /для\s*чего/i,
      /зачем\s*нужен/i,
      /what\s*is\b/i,
      /tell\s*me\s*about/i,
      /describe/i,
      /what\s*does/i,
      /what.s\s*\w+\s*for/i,
      /explain/i,
    ],
    priority: 30,
  },

  // ── HELP (lowest priority) ──
  {
    intent: 'HELP',
    patterns: [
      /что\s*ты\s*(можешь|умеешь)/i,
      /помощь/i,
      /помоги/i,
      /what\s*can\s*you/i,
      /\bhelp\b/i,
      /how\s*do\s*you\s*work/i,
      /как\s*ты\s*работаешь/i,
    ],
    priority: 10,
  },
];

/**
 * Classify a user question into an intent.
 */
export function classifyIntent(question: string): IntentResult {
  const q = question.trim().toLowerCase();

  if (!q || q.length < 2) {
    return { intent: 'HELP', confidence: 1, isCompound: false };
  }

  // Score each intent
  const scores = new Map<IntentType, { score: number; priority: number }>();

  for (const { intent, patterns, priority } of INTENT_PATTERNS) {
    let matchCount = 0;
    for (const pattern of patterns) {
      if (pattern.test(q)) {
        matchCount++;
      }
    }
    if (matchCount > 0) {
      scores.set(intent, {
        score: matchCount,
        priority,
      });
    }
  }

  if (scores.size === 0) {
    // No intent matched — if question contains words that look like ingredient names,
    // default to INGREDIENT_INFO (user probably just typed an ingredient name)
    return { intent: 'INGREDIENT_INFO', confidence: 0.4, isCompound: false };
  }

  // Sort by priority * matchCount (weighted)
  const sorted = [...scores.entries()].sort(
    (a, b) => b[1].priority * b[1].score - a[1].priority * a[1].score,
  );

  const primary = sorted[0];
  const secondary = sorted.length > 1 ? sorted[1] : undefined;
  const isCompound = sorted.length > 1 && (secondary?.[1].priority ?? 0) >= 50;

  // Confidence based on how strongly the primary matched
  const maxPossibleScore = INTENT_PATTERNS.find(p => p.intent === primary[0])?.patterns.length ?? 1;
  const confidence = Math.min(1, (primary[1].score / Math.max(1, maxPossibleScore * 0.3)) * (primary[1].priority / 100));

  return {
    intent: primary[0],
    confidence: Math.round(confidence * 100) / 100,
    secondaryIntent: isCompound ? secondary?.[0] : undefined,
    isCompound,
  };
}

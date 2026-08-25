/**
 * Intent Classifier for Spirit AI Expert System.
 *
 * Uses keyword patterns + regex to classify user questions into intents.
 * Supports both Russian and English. Handles compound questions.
 *
 * Notes:
 * - JS `\b` is ASCII-only, so Cyrillic word boundaries are expressed with
 *   explicit character-class lookarounds where needed.
 * - Weak signals ("или" / "or" alone) are scored at low priority so they do
 *   not hijack ingredient questions into comparisons.
 */

export type IntentType =
  | 'INGREDIENT_INFO'
  | 'INGREDIENT_SAFETY'
  | 'INGREDIENT_CONCENTRATION'
  | 'INGREDIENT_COMPARE'
  | 'INGREDIENT_COMBINE'
  | 'HOW_TO_USAGE'
  | 'ROUTINE_BUILD'
  | 'USAGE_TIMING'
  | 'ROUTINE_ANALYSIS'
  | 'CATEGORY_SEARCH'
  | 'SEASONAL_ADVICE'
  | 'GENERAL_SKINCARE'
  | 'HELP';

export type QuestionFormat = 'brief' | 'yesNo' | 'detailed';

export interface IntentResult {
  intent: IntentType;
  confidence: number; // 0-1
  secondaryIntent?: IntentType;
  isCompound: boolean;
  /** How the question is phrased — drives response depth. */
  questionFormat: QuestionFormat;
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
  // ── INGREDIENT_CONCENTRATION (very specific — highest priority) ──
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
      /дозировк/i,
    ],
    priority: 90,
  },

  // ── HOW_TO_USAGE (introduction protocols, application technique) ──
  {
    intent: 'HOW_TO_USAGE',
    patterns: [
      /как\s*(правильно\s*)?(начать|ввести|вводить|начинать)\s/i,
      /как\s*(правильно\s*)?(пользоваться|применять|использовать|наносить)\s/i,
      /с\s*чего\s*начать/i,
      /чтобы\s*не\s*(сжечь|раздраж|сходил|обжег)/i,
      /без\s*(раздражени|ожог|шелушен|побочк)/i,
      /правильн(о|ый|ая)\s*(ввод|применен|использован)/i,
      /как\s*ввести\s/i,
      /how\s*(do\s*i|to|should\s*i)\s*(start|begin|introduce|use|apply)/i,
      /without\s*(burning|irritation|peeling)/i,
      /proper\s*way\s*to/i,
    ],
    priority: 88,
  },

  // ── ROUTINE_BUILD (assemble a routine for a goal/skin type) ──
  {
    intent: 'ROUTINE_BUILD',
    patterns: [
      /(подбери|подберите|подобрать|подбор)\s.{0,20}(уход|рутину|рутин|средств|план)/i,
      /(составь|составьте|составить|собери|соберите|собрать|построй|построить|создай)\s.{0,20}(уход|рутину|рутин|план)/i,
      /(уход|рутина|рутину|рутин)\s.{0,20}(для|под|на)\s/i,
      /(подбери|составь|собери|построй)\s*рутину/i,
      /построить\s*уход/i,
      /собери\s*мне/i,
      /какая\s*рутина/i,
      // bare nominative "рутина" ("анти-эйдж рутина", "моя идеальная рутина")
      /(^|[^а-яеёa-z])рутина([^а-яеёa-z]|$)/i,
      /build\s*(me\s*)?(a\s*)?routine/i,
      /routine\s*(for|to)\s/i,
      /create\s*(a\s*)?(routine|skincare\s*plan)/i,
      /put\s*together\s*(a\s*)?routine/i,
    ],
    priority: 87,
  },

  // ── USAGE_TIMING (when to apply / order of application) ──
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
      /в\s*каком\s*порядке/i,
    ],
    priority: 85,
  },

  // ── INGREDIENT_COMBINE ──
  {
    intent: 'INGREDIENT_COMBINE',
    patterns: [
      /можно\s*(ли\s*)?(сочет|комбинир|смеш|использ.{0,10}вмест)/i,
      /совместим/i,
      /mix\s*(with|and|\w+\s+and)/i,
      /combine\s*(with|and|\w+\s+and)/i,
      /use\s*together/i,
      /can\s*i\s*(use|combine|mix|apply)/i,
      /сочета/i,
      /комбиниру/i,
      /\w+\s*\+\s*\w+/,
    ],
    priority: 82,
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
      /беремен.{0,20}можн/i,
      /можно.{0,20}беремен/i,
      /safe\b/i,
      /harmful/i,
      /dangerous/i,
      /toxic/i,
      /pregnancy/i,
      /pregnant/i,
      /allerg/i,
      /аллерг/i,
      /comedogen/i,
      /комедоген/i,
    ],
    priority: 80,
  },

  // ── INGREDIENT_COMPARE (strong signals only; "или"/"or" scored weakly) ──
  {
    intent: 'INGREDIENT_COMPARE',
    patterns: [
      /\bvs\b/i,
      /\bversus\b/i,
      /сравн/i,
      /разниц/i,
      /отличи[ея]|отличаются|различие/i,
      /лучше.{0,15}чем/i,
      /что\s*лучше/i,
      /difference\s*between/i,
      /compare/i,
      /what.s\s*better/i,
      /чем\s*отличается/i,
      /в\s*чем\s*разница/i,
    ],
    priority: 78,
  },
  {
    intent: 'INGREDIENT_COMPARE',
    patterns: [/(^|\s)или(\s|$)/, /(^|\s)or(\s|$)/],
    priority: 35,
  },

  // ── ROUTINE_ANALYSIS (analyze MY products/bag) ──
  {
    intent: 'ROUTINE_ANALYSIS',
    patterns: [
      /мо[ея]\s*(рутин|средств|косметичк|сумк)/i,
      /my\s*(routine|bag|products|shelf)/i,
      /анализ.{0,15}рутин/i,
      /analyze.{0,15}routine/i,
      /что\s*в\s*(моей|моем)/i,
      /what.s\s*in\s*my/i,
      /конфликт.{0,15}(в|моей|моем)/i,
      /conflicts?\s*in\s*my/i,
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
      /\bshow\b.{0,10}\b(all|me)\b/i,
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
      /как\s*(защит|ухажив|избеж)/i,
      /how\s*to\s*(protect|care|avoid)/i,
      /совет.{0,15}(?:кож|лиц|spf|солнц)/i,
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
    ],
    priority: 40,
  },

  // ── INGREDIENT_INFO (catch-all for ingredient questions) ──
  {
    intent: 'INGREDIENT_INFO',
    patterns: [
      /что\s*такое/i,
      /что\s*это/i,
      /расскажи.{0,10}(?:о|про)/i,
      /опиши/i,
      /что\s*делает/i,
      /для\s*чего/i,
      /зачем\s*нуж/i,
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
 * Classify how the question is phrased: brief (1–3 words), yes/no, or detailed.
 * Used by the response builder to adapt answer depth.
 */
export function classifyQuestionFormat(question: string): QuestionFormat {
  const q = question.trim();
  if (!q) return 'detailed';

  // CRITICAL: Check for explicit "detailed" requests first (before yes/no or brief)
  // Patterns: "подробно про X", "расскажи подробно", "tell me in detail", etc.
  const detailedPatterns = [
    /подробн/i, // подробно, подробный, подробнее
    /расскажи.*подробн/i,
    /in\s+detail/i,
    /tell\s+me\s+(everything|all)/i,
    /полный\s*(разбор|анализ|ответ)/i,
  ];
  for (const p of detailedPatterns) {
    if (p.test(q)) return 'detailed';
  }

  // Yes/No patterns (both languages)
  const yesNoPatterns = [
    /^можно\s*ли/i,
    /^безопас(ен|на|но)\s*ли/i,
    /^вреден\s*ли/i,
    /^опасен\s*ли/i,
    /^подходит\s*ли/i,
    /^(is|are)\s+it\s+(safe|harmful|dangerous|ok|okay|compatible|suitable)/i,
    /^can\s+i\s+(use|apply|combine|mix)/i,
    /^should\s+i\s+(use|apply|avoid)/i,
    /^do\s+i\s+need/i,
    /\?$/,
  ];

  // Check yes/no — only when the question is short enough that the `?`
  // actually signals a yes/no question (not an open-ended one).
  const wordCount = q.split(/\s+/).length;
  if (wordCount <= 8) {
    for (const p of yesNoPatterns) {
      if (p.test(q)) return 'yesNo';
    }
  }

  // Brief: very short questions (1–3 words, or a bare ingredient name)
  // BUT not if it contains "подробно" or similar detailed request words
  if (wordCount <= 3) return 'brief';

  // Everything else is detailed
  return 'detailed';
}

/**
 * Classify a user question into an intent.
 */
export function classifyIntent(question: string): IntentResult {
  const q = question.trim().toLowerCase();

  if (!q || q.length < 2) {
    return { intent: 'HELP', confidence: 1, isCompound: false, questionFormat: 'detailed' };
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
      const prev = scores.get(intent);
      // Keep the highest-priority entry per intent (an intent may appear twice,
      // e.g. COMPARE strong + weak signals)
      if (!prev || priority > prev.priority) {
        scores.set(intent, { score: matchCount, priority });
      }
    }
  }

  if (scores.size === 0) {
    // No intent matched — if question contains words that look like ingredient names,
    // default to INGREDIENT_INFO (user probably just typed an ingredient name)
    return {
      intent: 'INGREDIENT_INFO',
      confidence: 0.4,
      isCompound: false,
      questionFormat: classifyQuestionFormat(question),
    };
  }

  // Sort by priority * matchCount (weighted)
  const sorted = [...scores.entries()].sort(
    (a, b) => b[1].priority * b[1].score - a[1].priority * a[1].score,
  );

  const primary = sorted[0];
  const secondary = sorted.length > 1 ? sorted[1] : undefined;
  // Compound answers only for strong secondary intents, and only for
  // ingredient-centric pairs — otherwise the bot "talks to itself".
  const secondaryPriority = secondary?.[1].priority ?? 0;
  const compoundPair =
    secondary &&
    (primary[0] === 'INGREDIENT_INFO' || secondary[0] === 'INGREDIENT_INFO') &&
    (primary[0] === 'INGREDIENT_COMBINE' ||
      secondary[0] === 'INGREDIENT_COMBINE' ||
      primary[0] === 'INGREDIENT_SAFETY' ||
      secondary[0] === 'INGREDIENT_SAFETY');
  const isCompound = sorted.length > 1 && secondaryPriority >= 70 && Boolean(compoundPair);

  // Confidence based on how strongly the primary matched
  const maxPossibleScore =
    INTENT_PATTERNS.find((p) => p.intent === primary[0])?.patterns.length ?? 1;
  const confidence = Math.min(
    1,
    (primary[1].score / Math.max(1, maxPossibleScore * 0.3)) * (primary[1].priority / 100),
  );

  return {
    intent: primary[0],
    confidence: Math.round(confidence * 100) / 100,
    secondaryIntent: isCompound ? secondary?.[0] : undefined,
    isCompound,
    questionFormat: classifyQuestionFormat(question),
  };
}

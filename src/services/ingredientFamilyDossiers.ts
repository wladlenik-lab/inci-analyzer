import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import type { ConcentrationThresholdVerdict } from '../types';
import * as signalFamilies from './ingredientSignalFamilies';

type IngredientSignalFamilyKey = NonNullable<
  ReturnType<typeof signalFamilies.getIngredientSignalFamilyKey>
>;

export interface FamilyInteractionRule {
  type: 'synergy' | 'conflict';
  with: string;
  reason: string;
  severity?: 'low' | 'medium' | 'high';
}

export interface FamilyKnowledgeOverlayEntry {
  descriptionRu?: string;
  workingConcentrations?: { min: number | null; max: number | null; typical: string };
  pregnancySafe?: boolean;
  comedogenic?: number;
  conflicts?: Array<{ with: string; reason: string; severity?: string }>;
  synergies?: Array<{ with: string; reason: string }>;
  bestFor?: string[];
  avoidIf?: string[];
  usageTiming?: string;
}

export interface IngredientFamilyDossier {
  familyKey: IngredientSignalFamilyKey;
  displayNameRu: string;
  primaryEffectRu: string;
  roleSummaryRu: string;
  proSummaryRu: string;
  evidenceNoteRu: string;
  bestForLabelsRu: string[];
  usageTimingRu: string;
  overlay: FamilyKnowledgeOverlayEntry;
  interactions: FamilyInteractionRule[];
  heroCopy: Partial<Record<ConcentrationThresholdVerdict, string>>;
}

const DOSSIERS: Record<IngredientSignalFamilyKey, IngredientFamilyDossier> = {
  bifida_ferment: {
    familyKey: 'bifida_ferment',
    displayNameRu: 'Bifida/postbiotic lysate',
    primaryEffectRu: 'поддержка барьера и переносимости',
    roleSummaryRu: 'барьер + переносимость + постбиотическая поддержка',
    proSummaryRu:
      'Bifida-лизаты обычно работают как постбиотическая поддержка барьера и переносимости: это не агрессивный яркий актив, а компонент, который делает формулу мягче, стабильнее и полезнее для реактивной кожи.',
    evidenceNoteRu:
      'Для bifida-лизатов эффект чаще оценивают по классу постбиотика, общему профилю формулы и месту в INCI, а не по одному универсальному рабочему порогу.',
    bestForLabelsRu: ['Ослабленный барьер', 'Чувствительная кожа', 'Обезвоженная кожа'],
    usageTimingRu: 'Утро и вечер. Особенно полезен в барьерном и успокаивающем уходе.',
    overlay: {
      descriptionRu:
        'Bifida Ferment Lysate относится к постбиотическим лизатам. Обычно его используют для поддержки барьера, снижения реактивности и более мягкой переносимости активного ухода.',
      workingConcentrations: {
        min: null,
        max: null,
        typical:
          'Рабочая значимость зависит от стандартизации лизата и общей сборки формулы, а не от универсального порога.',
      },
      pregnancySafe: true,
      comedogenic: 0,
      synergies: [
        {
          with: 'Niacinamide',
          reason: 'Комбинация помогает одновременно поддерживать барьер и снижать реактивность.',
        },
        {
          with: 'Ceramides',
          reason:
            'Постбиотический лизат и барьерные липиды дополняют друг друга в восстановительном уходе.',
        },
      ],
      conflicts: [],
      bestFor: ['sensitive', 'damaged barrier', 'dehydrated'],
      avoidIf: [],
      usageTiming: 'Утро и вечер. Хорошо вписывается в барьерный и поддерживающий уход.',
    },
    interactions: [
      {
        type: 'synergy',
        with: 'Niacinamide',
        reason: 'Комбинация помогает одновременно поддерживать барьер и снижать реактивность.',
      },
      {
        type: 'synergy',
        with: 'Ceramides',
        reason:
          'Постбиотический лизат и барьерные липиды усиливают восстановительный профиль формулы.',
      },
    ],
    heroCopy: {
      above_effective_threshold:
        'Для Bifida это уже сильный постбиотический сигнал: можно ждать заметную поддержку барьера и более мягкую переносимость ухода.',
      possible_working_range:
        'Для Bifida это выглядит как осмысленный поддерживающий диапазон: барьерный и успокаивающий вклад вероятен, хотя не обязательно будет ярко ощущаться как отдельный эффект.',
      below_likely_threshold:
        'Для Bifida такой уровень больше похож на фоновую поддержку формулы, а не на самостоятельный барьерный акцент.',
      insufficient_data:
        'Для Bifida даже без точного порога класс постбиотика остаётся осмысленным, но сила эффекта сильно зависит от стандартизации и общей архитектуры формулы.',
    },
  },
  galactomyces_ferment: {
    familyKey: 'galactomyces_ferment',
    displayNameRu: 'Galactomyces ferment',
    primaryEffectRu: 'осветление, гидратация и поддержка жирной кожи',
    roleSummaryRu: 'тон + гидратация + контроль жирности',
    proSummaryRu:
      'Galactomyces-ферменты чаще ценят за комплексный мягкий эффект: более ровный тон, лучшее ощущение гидратации и более аккуратный себум-профиль без агрессивного обезжиривания.',
    evidenceNoteRu:
      'Для Galactomyces результат сильно зависит от типа ферментации и степени стандартизации, поэтому семейный контекст здесь важнее универсального порога.',
    bestForLabelsRu: ['Тусклый тон и пост-акне', 'Жирная кожа и воспаления', 'Обезвоженная кожа'],
    usageTimingRu:
      'Утро и вечер. Особенно уместен в мягком уходе для тусклой, обезвоженной и комбинированной кожи.',
    overlay: {
      descriptionRu:
        'Galactomyces Ferment Filtrate обычно используют как мягкий ферментный актив для тона кожи, гидратации и более ровного себум-профиля.',
      workingConcentrations: {
        min: null,
        max: null,
        typical:
          'Широкий диапазон; значимость зависит от стандартизации фермента и доли в формуле.',
      },
      pregnancySafe: true,
      comedogenic: 0,
      synergies: [
        {
          with: 'Niacinamide',
          reason: 'Комбинация часто усиливает работу с тоном, порами и пост-акне.',
        },
        {
          with: 'Humectants',
          reason:
            'Ферментный слой и увлажняющая база улучшают ощущение наполненности кожи без перегруза.',
        },
      ],
      conflicts: [],
      bestFor: ['dullness', 'post-acne', 'oily'],
      avoidIf: [],
      usageTiming:
        'Утро и вечер. Хорошо подходит для мягкого ухода за тусклой и комбинированной кожей.',
    },
    interactions: [
      {
        type: 'synergy',
        with: 'Niacinamide',
        reason: 'Комбинация часто усиливает работу с тоном, порами и пост-акне.',
      },
      {
        type: 'synergy',
        with: 'Hyaluronic Acid',
        reason: 'Ферментный актив и увлажняющая база делают кожу более наполненной и ровной.',
      },
    ],
    heroCopy: {
      above_effective_threshold:
        'Для Galactomyces это уже рабочий ферментный сигнал: можно ждать более ровный тон, мягкую поддержку гидратации и более аккуратный себум-профиль.',
      possible_working_range:
        'Для Galactomyces эффект выглядит осмысленным, но мягким: чаще это улучшение общего качества кожи, а не резкий точечный результат.',
      below_likely_threshold:
        'Для Galactomyces это больше похоже на фоновую ферментную поддержку, чем на главный актив формулы.',
      insufficient_data:
        'Для Galactomyces без точного порога всё ещё есть семейный смысл, но реальная отдача зависит от стандартизации фермента и сборки формулы.',
    },
  },
  saccharomyces_ferment: {
    familyKey: 'saccharomyces_ferment',
    displayNameRu: 'Saccharomyces ferment',
    primaryEffectRu: 'поддержка гидратации и антиоксидантной устойчивости',
    roleSummaryRu: 'гидратация + антиоксидантная и барьерная поддержка',
    proSummaryRu:
      'Saccharomyces-ферменты обычно работают как поддерживающий, а не агрессивный актив: улучшают ощущение гидратации, добавляют антиоксидантный фон и делают формулу более комфортной.',
    evidenceNoteRu:
      'Для Saccharomyces-ферментов данные чаще семейные и технологически зависимые, поэтому их вклад корректнее трактовать как support-сигнал, а не как жёсткий процентный актив.',
    bestForLabelsRu: ['Обезвоженная кожа', 'Ослабленный барьер', 'Чувствительная кожа'],
    usageTimingRu:
      'Утро и вечер. Особенно полезен как поддерживающий компонент в мягком anti-age и барьерном уходе.',
    overlay: {
      descriptionRu:
        'Saccharomyces Ferment Filtrate чаще выступает как мягкий ферментный support-компонент для гидратации, антиоксидантного фона и комфорта кожи.',
      workingConcentrations: {
        min: null,
        max: null,
        typical:
          'Значимость зависит от типа ферментации и формулировки; универсального порога обычно нет.',
      },
      pregnancySafe: true,
      comedogenic: 0,
      synergies: [
        {
          with: 'Peptides',
          reason:
            'Ферментная поддержка может улучшать ощущение комфорта в anti-age формуле с сигнальными активами.',
        },
        {
          with: 'Hyaluronic Acid',
          reason:
            'Ферментный support и humectant-система дополняют друг друга в уходе за обезвоженной кожей.',
        },
      ],
      conflicts: [],
      bestFor: ['dehydrated', 'sensitive', 'damaged barrier'],
      avoidIf: [],
      usageTiming: 'Утро и вечер. Подходит как фоновый поддерживающий ферментный компонент.',
    },
    interactions: [
      {
        type: 'synergy',
        with: 'Peptides',
        reason: 'Ферментная поддержка делает anti-age формулу мягче и более комфортной для кожи.',
      },
      {
        type: 'synergy',
        with: 'Hyaluronic Acid',
        reason: 'Ферментный support и humectant-система вместе улучшают ощущение гидратации.',
      },
    ],
    heroCopy: {
      above_effective_threshold:
        'Для Saccharomyces это уже заметный поддерживающий сигнал: можно ждать вклад в комфорт кожи, увлажнение и общее качество формулы.',
      possible_working_range:
        'Для Saccharomyces эффект выглядит реалистичным, но мягким: это скорее поддержка гидратации и переносимости, чем яркий главный актив.',
      below_likely_threshold:
        'Для Saccharomyces такой уровень больше похож на фоновый support-сигнал.',
      insufficient_data:
        'Для Saccharomyces семейный смысл сохраняется даже без точного порога, но оценка остаётся осторожной и зависит от качества ферментации.',
    },
  },
  lactobacillus_ferment: {
    familyKey: 'lactobacillus_ferment',
    displayNameRu: 'Lactobacillus ferment',
    primaryEffectRu: 'успокоение и поддержка барьера',
    roleSummaryRu: 'переносимость + барьер + мягкая микробиомная поддержка',
    proSummaryRu:
      'Lactobacillus-ферменты чаще работают на переносимость и барьер: это хороший support-класс для реактивной, обезвоженной и перегруженной активами кожи.',
    evidenceNoteRu:
      'Для Lactobacillus-ферментов тип штамма и форма ферментации часто значат не меньше, чем формальный процент, поэтому low-dose трактовка здесь допустима.',
    bestForLabelsRu: ['Чувствительная кожа', 'Ослабленный барьер', 'Обезвоженная кожа'],
    usageTimingRu:
      'Утро и вечер. Особенно логичен рядом с барьерными и успокаивающими компонентами.',
    overlay: {
      descriptionRu:
        'Lactobacillus-ферменты относят к мягким постбиотическим компонентам, которые поддерживают барьер, уменьшают ощущение реактивности и улучшают переносимость ухода.',
      workingConcentrations: {
        min: null,
        max: null,
        typical:
          'Рабочий диапазон зависит от штамма и степени стандартизации; универсального порога обычно нет.',
      },
      pregnancySafe: true,
      comedogenic: 0,
      synergies: [
        {
          with: 'Ceramides',
          reason: 'Комбинация помогает одновременно поддерживать барьер и комфорт кожи.',
        },
        {
          with: 'Panthenol',
          reason:
            'Ферментная поддержка и успокаивающий humectant вместе улучшают переносимость ухода.',
        },
      ],
      conflicts: [],
      bestFor: ['sensitive', 'damaged barrier', 'dehydrated'],
      avoidIf: [],
      usageTiming: 'Утро и вечер. Хорошо сочетается с барьерным и успокаивающим уходом.',
    },
    interactions: [
      {
        type: 'synergy',
        with: 'Ceramides',
        reason: 'Комбинация помогает одновременно поддерживать барьер и комфорт кожи.',
      },
      {
        type: 'synergy',
        with: 'Panthenol',
        reason:
          'Ферментная поддержка и успокаивающий humectant вместе улучшают переносимость ухода.',
      },
    ],
    heroCopy: {
      above_effective_threshold:
        'Для Lactobacillus это уже хороший поддерживающий сигнал: можно ждать заметный вклад в комфорт кожи и барьерную устойчивость.',
      possible_working_range:
        'Для Lactobacillus это реалистичный support-диапазон: выраженность будет умеренной, но вклад в переносимость и барьер выглядит осмысленным.',
      below_likely_threshold:
        'Для Lactobacillus такой уровень больше похож на мягкую фоновую поддержку формулы.',
      insufficient_data:
        'Для Lactobacillus семейный смысл есть даже без жёсткого порога, но сила эффекта сильно зависит от качества фермента и его дозы в системе.',
    },
  },
  growth_factor_peptide: {
    familyKey: 'growth_factor_peptide',
    displayNameRu: 'Growth-factor peptide',
    primaryEffectRu: 'сигнальная регенерация и anti-age поддержка',
    roleSummaryRu: 'регенеративный low-dose сигнал',
    proSummaryRu:
      'sh-/rh-growth-factor-подобные пептиды относятся к сигнальным low-dose активам. Их нельзя оценивать по тем же правилам, что массовые humectant-компоненты: здесь важнее сам класс молекулы, формулировка и технологическая сборка.',
    evidenceNoteRu:
      'Для growth-factor-подобных пептидов база часто не содержит универсального minEffectivePct, поэтому корректнее говорить о low-dose биологически правдоподобном сигнале, а не о жёстком процентном выводе.',
    bestForLabelsRu: ['Антивозрастной уход', 'Упругость и мелкие морщины', 'Ослабленный барьер'],
    usageTimingRu:
      'Чаще вечер и нейтральный по pH уход. Лучше раскрываются в мягкой, неагрессивной формуле.',
    overlay: {
      descriptionRu:
        'Growth-factor-подобные sh-/rh-пептиды относят к сигнальным low-dose активам с anti-age и регенеративным профилем. Их вклад зависит от класса молекулы, системы доставки и общей формулировки.',
      workingConcentrations: {
        min: null,
        max: null,
        typical: 'Низкодозный сигнальный диапазон; универсального процента для всех молекул нет.',
      },
      pregnancySafe: true,
      comedogenic: 0,
      synergies: [
        {
          with: 'Peptides',
          reason:
            'Сигнальные пептиды могут усиливать anti-age каскад, если формула собрана мягко и стабильно.',
        },
        {
          with: 'Ceramides',
          reason:
            'Барьерная поддержка помогает регенеративным сигналам работать на более комфортной коже.',
        },
      ],
      conflicts: [
        {
          with: 'Strong acids',
          reason: 'Агрессивно кислая среда может снижать стабильность сигнальных пептидов.',
          severity: 'medium',
        },
      ],
      bestFor: ['aging', 'post-procedure', 'damaged barrier'],
      avoidIf: [],
      usageTiming:
        'Чаще вечер или нейтральный по pH уход. Лучше сочетать с барьерной поддержкой, чем с агрессивными кислотами.',
    },
    interactions: [
      {
        type: 'synergy',
        with: 'Peptides',
        reason: 'Сигнальные пептиды могут усиливать anti-age каскад в мягко собранной формуле.',
      },
      {
        type: 'synergy',
        with: 'Ceramides',
        reason:
          'Барьерная поддержка помогает регенеративным сигналам работать стабильнее и комфортнее.',
      },
      {
        type: 'conflict',
        with: 'Strong acids',
        reason: 'Агрессивно кислая среда может снижать стабильность сигнальных пептидов.',
        severity: 'medium',
      },
    ],
    heroCopy: {
      above_effective_threshold:
        'Для growth-factor-подобного пептида это уже сильный сигнал: можно ждать не просто декоративное присутствие, а реальную anti-age и регенеративную роль.',
      possible_working_range:
        'Для growth-factor-подобного пептида это выглядит как осмысленный low-dose диапазон, где сигнал может быть полезным даже без высокой массовой доли.',
      below_likely_threshold:
        'Для growth-factor-подобного пептида такой уровень больше похож на слабый сигнальный след, чем на опорный anti-age актив.',
      insufficient_data:
        'Для growth-factor-подобного пептида отсутствие точного порога не означает бессмысленность: это low-dose класс, но уверенность всё равно ограничена без лучшей технологической опоры.',
    },
  },
  copper_peptide: {
    familyKey: 'copper_peptide',
    displayNameRu: 'Copper peptide',
    primaryEffectRu: 'регенерация и anti-age сигнал',
    roleSummaryRu: 'сигнальный anti-age + восстановление',
    proSummaryRu:
      'Медные пептиды относятся к low-dose сигналам с anti-age и восстановительным профилем. Их чаще оценивают не по массе в формуле, а по принадлежности к классу и качеству технологической сборки.',
    evidenceNoteRu:
      'Даже если процент невысок или не указан, для медных пептидов сам класс молекулы уже важен; однако следовые уровни всё равно не стоит переоценивать.',
    bestForLabelsRu: ['Антивозрастной уход', 'Упругость и мелкие морщины', 'Ослабленный барьер'],
    usageTimingRu:
      'Чаще вечер. Лучше не ставить в одну агрессивно кислую или кислую-vitamin C среду.',
    overlay: {
      descriptionRu:
        'Copper peptides относят к low-dose сигнальным anti-age компонентам с акцентом на регенерацию, качество кожи и более мягкую поддержку восстановления.',
      workingConcentrations: { min: 0.05, max: 3, typical: '0.5-2%' },
      pregnancySafe: true,
      comedogenic: 0,
      synergies: [
        {
          with: 'Niacinamide',
          reason: 'Комбинация даёт anti-age и барьерную поддержку без лишней агрессии.',
        },
      ],
      conflicts: [
        {
          with: 'Vitamin C',
          reason: 'Кислая витамин C-среда может мешать стабильности медного пептида.',
          severity: 'medium',
        },
        {
          with: 'Strong acids',
          reason: 'Сильнокислая среда может снижать стабильность пептидной системы.',
          severity: 'medium',
        },
      ],
      bestFor: ['aging', 'scars', 'damaged barrier'],
      avoidIf: [],
      usageTiming: 'Чаще вечер. Лучше не сочетать в одном нанесении с агрессивной кислой средой.',
    },
    interactions: [
      {
        type: 'synergy',
        with: 'Niacinamide',
        reason: 'Комбинация даёт anti-age и барьерную поддержку без лишней агрессии.',
      },
      {
        type: 'conflict',
        with: 'Vitamin C',
        reason: 'Кислая vitamin C-среда может мешать стабильности медного пептида.',
        severity: 'medium',
      },
      {
        type: 'conflict',
        with: 'Strong acids',
        reason: 'Сильнокислая среда может снижать стабильность пептидной системы.',
        severity: 'medium',
      },
    ],
    heroCopy: {
      above_effective_threshold:
        'Для медного пептида это уже серьёзный сигнал: можно ждать не декоративное присутствие, а реальную anti-age и восстановительную роль.',
      possible_working_range:
        'Для медного пептида это выглядит как осмысленный low-dose диапазон, где anti-age сигнал вполне может быть функциональным.',
      below_likely_threshold:
        'Для медного пептида такой уровень больше похож на вспомогательный сигнальный след, чем на опорный актив.',
      insufficient_data:
        'Для медного пептида отсутствие точного вывода по порогу не отменяет семейную значимость, но степень отдачи остаётся осторожной.',
    },
  },
  signal_peptide: {
    familyKey: 'signal_peptide',
    displayNameRu: 'Signal peptide',
    primaryEffectRu: 'антивозрастной сигнальный уход',
    roleSummaryRu: 'anti-age low-dose сигнал',
    proSummaryRu:
      'Сигнальные пептиды работают как low-dose класс: их не стоит оценивать по массовой доле так же, как humectant-ингредиенты. Для них важнее биологический класс, формулировка и наличие supportive-базы.',
    evidenceNoteRu:
      'Для многих сигнальных пептидов точный universal minEffectivePct в базе отсутствует, поэтому корректнее говорить о low-dose evidence-сигнале, а не о жёстком процентном пороге.',
    bestForLabelsRu: ['Антивозрастной уход', 'Упругость и мелкие морщины'],
    usageTimingRu:
      'Чаще вечер и нейтральный по pH уход. Особенно хороши в мягких anti-age формулах без агрессивной кислотной перегрузки.',
    overlay: {
      descriptionRu:
        'Сигнальные пептиды относятся к low-dose anti-age активам. Их вклад зависит не только от позиции в INCI, но и от класса пептида, системы доставки и качества всей формулы.',
      workingConcentrations: { min: 0.01, max: 10, typical: '1-5%' },
      pregnancySafe: true,
      comedogenic: 0,
      synergies: [
        {
          with: 'Niacinamide',
          reason: 'Комбинация часто даёт более цельный anti-age и барьерный профиль.',
        },
        {
          with: 'Ceramides',
          reason:
            'Барьерная поддержка помогает anti-age сигналам работать на более стабильной коже.',
        },
      ],
      conflicts: [
        {
          with: 'Strong acids (pH < 3.5)',
          reason: 'Сильнокислая среда может снижать стабильность части пептидных систем.',
          severity: 'medium',
        },
      ],
      bestFor: ['aging', 'wrinkles'],
      avoidIf: [],
      usageTiming: 'Чаще вечер и нейтральный по pH уход.',
    },
    interactions: [
      {
        type: 'synergy',
        with: 'Niacinamide',
        reason: 'Комбинация часто даёт более цельный anti-age и барьерный профиль.',
      },
      {
        type: 'synergy',
        with: 'Ceramides',
        reason: 'Барьерная поддержка помогает anti-age сигналам работать на более стабильной коже.',
      },
      {
        type: 'conflict',
        with: 'Strong acids',
        reason: 'Сильнокислая среда может снижать стабильность части пептидных систем.',
        severity: 'medium',
      },
    ],
    heroCopy: {
      above_effective_threshold:
        'Для сигнального пептида это уже сильный рабочий сигнал: anti-age роль выглядит функциональной, а не декоративной.',
      possible_working_range:
        'Для сигнального пептида это похоже на осмысленный low-dose диапазон, где anti-age эффект вполне может быть полезным.',
      below_likely_threshold:
        'Для сигнального пептида такой уровень больше похож на слабый след, чем на опорный anti-age актив.',
      insufficient_data:
        'Для сигнального пептида отсутствие точного порога не равно отсутствию смысла: это low-dose класс, но оценка по силе должна оставаться осторожной.',
    },
  },
  osmolyte: {
    familyKey: 'osmolyte',
    displayNameRu: 'Osmolyte (ectoin/trehalose/betaine/taurine)',
    primaryEffectRu: 'защита от стресса, успокоение и удержание влаги',
    roleSummaryRu: 'стресс-щит + успокоение + гидратация',
    proSummaryRu:
      'Осмолиты — молекулы, которые клетки накапливают для защиты от стресса. В косметике эктоин, трегалоза, бетаин и таурин работают как «щит»: стабилизируют мембраны и белки, снижают реактивность и удерживают воду без липидной нагрузки.',
    evidenceNoteRu:
      'Для осмолитов сила эффекта зависит от доли в формуле и типа кожи: наибольшая доказательность у эктоина (0.5–2%), у остальных — поддерживающий класс-эффект.',
    bestForLabelsRu: ['Чувствительная кожа', 'Обезвоженная кожа', 'Городской стресс/УФ'],
    usageTimingRu: 'Утро и вечер. Идеальны в паре с SPF и после кислот/ретиноидов.',
    overlay: {
      descriptionRu:
        'Осмолиты (эктоин, трегалоза, бетаин, таурин) защищают клетки от осмотического и окислительного стресса, успокаивают и усиливают удержание влаги.',
      workingConcentrations: {
        min: 0.3,
        max: 2,
        typical: '0.5–2% (эктоин), 1–5% (трегалоза/бетаин)',
      },
      pregnancySafe: true,
      comedogenic: 0,
      synergies: [
        {
          with: 'Hyaluronic Acid',
          reason: 'Осмолит тянет и удерживает воду, ГК наполняет — двойная гидратация.',
        },
        { with: 'Niacinamide', reason: 'Успокаивающая связка для реактивной и городской кожи.' },
      ],
      conflicts: [],
      bestFor: ['sensitive', 'dehydrated', 'urban stress'],
      avoidIf: [],
      usageTiming: 'Утро и вечер. Хорошо после кислот и ретиноидов как буфер.',
    },
    interactions: [
      {
        type: 'synergy',
        with: 'Hyaluronic Acid',
        reason: 'Осмолит удерживает воду, ГК наполняет — двойная гидратация.',
      },
      {
        type: 'synergy',
        with: 'Niacinamide',
        reason: 'Успокаивающая связка для реактивной и городской кожи.',
      },
    ],
    heroCopy: {
      above_effective_threshold:
        'Для осмолита это уже сильный стресс-щит: можно ждать заметное снижение реактивности и более стабильный барьер.',
      possible_working_range:
        'Для осмолита это осмысленный поддерживающий диапазон: успокоение и удержание влаги вероятны, особенно на чувствительной коже.',
      below_likely_threshold:
        'Для осмолита такой уровень — фоновая защита формулы, а не самостоятельный стресс-щит.',
      insufficient_data:
        'Для осмолита класс-эффект остаётся осмысленным и без точного порога, но сила зависит от доли в формуле.',
    },
  },
};

function normalizeName(name: string): string {
  return name.trim().toLowerCase();
}

function normalizeInteractionTarget(target: string): string {
  return normalizeName(target)
    .replace(/\(.*?\)/g, '')
    .replace(/\s+/g, ' ');
}

function interactionMatches(
  ruleTarget: string,
  ingredientName: string,
  dbEntry?: IngredientDBEntry,
): boolean {
  const normalizedRule = normalizeInteractionTarget(ruleTarget);
  const normalizedName = normalizeName(ingredientName);
  const familyKey = signalFamilies.getIngredientSignalFamilyKey(dbEntry?.name || ingredientName);

  if (normalizedRule === 'peptides') {
    return (
      familyKey === 'signal_peptide' ||
      familyKey === 'copper_peptide' ||
      familyKey === 'growth_factor_peptide'
    );
  }
  if (
    normalizedRule === 'strong acids' ||
    normalizedRule === 'strong acids pH < 3.5' ||
    normalizedRule === 'strong acids p h < 3.5'
  ) {
    return ['glycolic acid', 'lactic acid', 'salicylic acid', 'mandelic acid', 'citric acid'].some(
      (marker) => normalizedName.includes(marker),
    );
  }
  if (normalizedRule === 'humectants' || normalizedRule === 'hyaluronic acid') {
    return (
      normalizedName.includes('hyaluronic') ||
      normalizedName.includes('sodium hyaluronate') ||
      normalizedName.includes('glycerin')
    );
  }
  if (normalizedRule === 'ceramides') {
    return normalizedName.includes('ceramide');
  }
  if (normalizedRule === 'vitamin c') {
    return normalizedName.includes('ascorb') || normalizedName.includes('vitamin c');
  }

  return normalizedName.includes(normalizedRule) || normalizedRule.includes(normalizedName);
}

export function getIngredientFamilyDossier(
  name: string,
  dbEntry?: IngredientDBEntry,
): IngredientFamilyDossier | undefined {
  const familyKey = signalFamilies.getIngredientSignalFamilyKey(dbEntry?.name || name);
  return familyKey ? DOSSIERS[familyKey] : undefined;
}

export function getFamilyKnowledgeOverlayEntry(
  name: string,
  dbEntry?: IngredientDBEntry,
): FamilyKnowledgeOverlayEntry | undefined {
  return getIngredientFamilyDossier(name, dbEntry)?.overlay;
}

export function getFamilyEffectLabel(
  name: string,
  dbEntry?: IngredientDBEntry,
): string | undefined {
  return getIngredientFamilyDossier(name, dbEntry)?.primaryEffectRu;
}

export function getFamilyRoleSummary(
  name: string,
  dbEntry?: IngredientDBEntry,
): string | undefined {
  return getIngredientFamilyDossier(name, dbEntry)?.roleSummaryRu;
}

export function getFamilyProSummary(name: string, dbEntry?: IngredientDBEntry): string | undefined {
  return getIngredientFamilyDossier(name, dbEntry)?.proSummaryRu;
}

export function getFamilyEvidenceNote(
  name: string,
  dbEntry?: IngredientDBEntry,
): string | undefined {
  return getIngredientFamilyDossier(name, dbEntry)?.evidenceNoteRu;
}

export function getFamilyHeroCopy(
  name: string,
  verdict: ConcentrationThresholdVerdict,
  dbEntry?: IngredientDBEntry,
): string | undefined {
  return getIngredientFamilyDossier(name, dbEntry)?.heroCopy[verdict];
}

export function getFamilyBestForLabels(name: string, dbEntry?: IngredientDBEntry): string[] {
  return getIngredientFamilyDossier(name, dbEntry)?.bestForLabelsRu || [];
}

export function findFamilyInteractionReason(
  leftName: string,
  rightName: string,
  type: 'synergy' | 'conflict',
  leftDb?: IngredientDBEntry,
  rightDb?: IngredientDBEntry,
): { reason?: string; severity?: 'low' | 'medium' | 'high' } | null {
  const dossier = getIngredientFamilyDossier(leftName, leftDb);
  if (!dossier) return null;

  const hit = dossier.interactions.find(
    (rule) => rule.type === type && interactionMatches(rule.with, rightName, rightDb),
  );
  if (!hit) return null;

  return {
    reason: hit.reason,
    severity: hit.severity,
  };
}

import { ActiveRequirementMode, CosmeticGoal, ProductType } from '../types';

export interface WizardStep {
  type: ProductType;
  note: string;
  actives?: string[];
  activeMode?: ActiveRequirementMode;
}

export interface WizardPlan {
  goal: CosmeticGoal;
  label: string;
  description: string;
  am: WizardStep[];
  pm: WizardStep[];
}

export const GOAL_PLANS: Record<CosmeticGoal, WizardPlan> = {
  antiaging: {
    goal: 'antiaging',
    label: 'Антивозрастной уход',
    description: 'Защита от фотостарения, стимуляция коллагена, разглаживание морщин.',
    am: [
      { type: 'cleanser', note: 'Мягкое очищение без щёлочи' },
      { type: 'toner', note: 'Увлажняющий тонер' },
      {
        type: 'serum',
        note: 'Витамин C или антиоксидантная сыворотка',
        actives: ['ascorbic acid', 'vitamin c'],
      },
      { type: 'cream', note: 'Увлажняющий крем с пептидами' },
      { type: 'spf', note: 'SPF 30–50 — must have каждый день' },
    ],
    pm: [
      { type: 'cleanser', note: 'Двойное очищение: гидрофильное масло + пенка' },
      { type: 'toner', note: 'Увлажняющий тонер' },
      {
        type: 'serum',
        note: 'Ретинол или ретиноид — начните с 0.3%',
        actives: ['retinol', 'tretinoin'],
      },
      { type: 'eye_cream', note: 'Крем для глаз с ретинолом или пептидами' },
      { type: 'cream', note: 'Питательный крем с церамидами' },
    ],
  },
  hydration: {
    goal: 'hydration',
    label: 'Увлажнение и восстановление барьера',
    description: 'Насыщение кожи влагой, укрепление защитного барьера, снятие стянутости.',
    am: [
      { type: 'cleanser', note: 'Очищающее молочко или гель' },
      { type: 'toner', note: 'Тонер с гиалуроновой кислотой' },
      {
        type: 'serum',
        note: 'Сыворотка с гиалуроновой кислотой и B5',
        actives: ['hyaluronic acid', 'panthenol'],
        activeMode: 'allOf',
      },
      { type: 'cream', note: 'Крем с церамидами' },
      { type: 'spf', note: 'SPF 30+' },
    ],
    pm: [
      { type: 'cleanser', note: 'Мягкое очищение' },
      { type: 'essence', note: 'Увлажняющая эссенция' },
      { type: 'serum', note: 'Сыворотка с ниацинамидом 5% + церамиды', actives: ['niacinamide'] },
      { type: 'cream', note: 'Богатый крем с маслами и церамидами' },
    ],
  },
  acne: {
    goal: 'acne',
    label: 'Против акне и воспалений',
    description: 'Контроль себума, снижение воспалений, профилактика пост-акне.',
    am: [
      { type: 'cleanser', note: 'Гель с салициловой кислотой 0.5–2%', actives: ['salicylic acid'] },
      { type: 'toner', note: 'Тонер с ниацинамидом или чайным деревом' },
      { type: 'serum', note: 'Ниацинамид 5–10%', actives: ['niacinamide'] },
      { type: 'cream', note: 'Лёгкий гель-крем, некомедогенный' },
      { type: 'spf', note: 'SPF 30+, желательно без масел' },
    ],
    pm: [
      { type: 'cleanser', note: 'Очищение с BHA/AHA 2–3 раза в неделю' },
      { type: 'toner', note: 'Успокаивающий тонер' },
      {
        type: 'serum',
        note: 'Азелаиновая кислота 10–20% или адапален',
        actives: ['azelaic acid', 'adapalene'],
      },
      { type: 'cream', note: 'Лёгкий увлажняющий крем' },
    ],
  },
  brightening: {
    goal: 'brightening',
    label: 'Осветление и сияние',
    description: 'Борьба с тусклостью, выравнивание тона, профилактика пигментации.',
    am: [
      { type: 'cleanser', note: 'Очищение с энзимами или AHA' },
      { type: 'toner', note: 'Тонер с витамином C' },
      { type: 'serum', note: 'Витамин C 10–20%', actives: ['ascorbic acid', 'vitamin c'] },
      { type: 'cream', note: 'Увлажняющий крем' },
      { type: 'spf', note: 'SPF 50 — обязательно для профилактики пигментации' },
    ],
    pm: [
      { type: 'cleanser', note: 'Мягкое очищение' },
      { type: 'toner', note: 'Тонер с азелаиновой кислотой или PHA' },
      {
        type: 'serum',
        note: 'Ниацинамид 5% + арбутин или транексамовая кислота',
        actives: ['niacinamide', 'arbutin', 'tranexamic acid'],
      },
      { type: 'cream', note: 'Увлажняющий крем' },
    ],
  },
  pore_minimizing: {
    goal: 'pore_minimizing',
    label: 'Сужение пор и матирование',
    description: 'Контроль себума, выравнивание рельефа, сужение расширенных пор.',
    am: [
      { type: 'cleanser', note: 'Гель с салициловой кислотой' },
      { type: 'toner', note: 'Тонер с ниацинамидом' },
      {
        type: 'serum',
        note: 'Ниацинамид 10% + цинк',
        actives: ['niacinamide', 'zinc'],
        activeMode: 'allOf',
      },
      { type: 'cream', note: 'Матирующий крем' },
      { type: 'spf', note: 'SPF 30+' },
    ],
    pm: [
      { type: 'cleanser', note: 'Глубокое очищение' },
      { type: 'toner', note: 'Тонер с BHA 2%', actives: ['salicylic acid'] },
      { type: 'serum', note: 'Ретинол — лучшее средство для пор', actives: ['retinol'] },
      { type: 'cream', note: 'Лёгкий увлажняющий кель' },
    ],
  },
  barrier_repair: {
    goal: 'barrier_repair',
    label: 'Восстановление барьера',
    description:
      'Для чувствительной и повреждённой кожи: снятие раздражения, восстановление липидного слоя.',
    am: [
      { type: 'cleanser', note: 'Очень мягкое очищение, без SLS' },
      { type: 'toner', note: 'Тонер с пантенолом' },
      {
        type: 'serum',
        note: 'Сыворотка с церамидами и холестеролом',
        actives: ['ceramide', 'cholesterol'],
        activeMode: 'allOf',
      },
      { type: 'cream', note: 'Восстанавливающий крем' },
      { type: 'spf', note: 'Физический SPF с оксидом цинка' },
    ],
    pm: [
      { type: 'cleanser', note: 'Мицеллярная вода + мягкая пенка' },
      { type: 'essence', note: 'Эссенция с ферментами' },
      { type: 'ampoule', note: 'Ампула с пантенолом или мадекассоидом' },
      { type: 'cream', note: 'Плотный крем с церамидами' },
    ],
  },
  even_tone: {
    goal: 'even_tone',
    label: 'Выравнивание тона',
    description: 'Борьба с пятнами пост-акне, гиперпигментацией, покраснениями.',
    am: [
      { type: 'cleanser', note: 'Очищение' },
      { type: 'toner', note: 'Тонер с витамином C' },
      {
        type: 'serum',
        note: 'Витамин C или азелаиновая кислота',
        actives: ['ascorbic acid', 'azelaic acid'],
      },
      { type: 'cream', note: 'Увлажняющий крем' },
      { type: 'spf', note: 'SPF 50 — без него пигментация не уйдёт' },
    ],
    pm: [
      { type: 'cleanser', note: 'Очищение' },
      { type: 'toner', note: 'Тонер с PHA или азелаиновой кислотой' },
      {
        type: 'serum',
        note: 'Транексамовая кислота 2–5% или арбутин',
        actives: ['tranexamic acid', 'arbutin'],
      },
      { type: 'cream', note: 'Увлажняющий крем' },
    ],
  },
  soothing: {
    goal: 'soothing',
    label: 'Успокоение чувствительной кожи',
    description: 'Снятие покраснений, зуда, реактивности. Минимум активов, максимум комфорта.',
    am: [
      { type: 'cleanser', note: 'Очищающее молочко' },
      { type: 'toner', note: 'Тонер с аллантоином или азуленом' },
      {
        type: 'serum',
        note: 'Сыворотка с мадекассоидом или центеллой',
        actives: ['madecassoside', 'centella'],
      },
      { type: 'cream', note: 'Гипоаллергенный крем' },
      { type: 'spf', note: 'Минеральный SPF' },
    ],
    pm: [
      { type: 'cleanser', note: 'Мягкое очищение' },
      { type: 'essence', note: 'Успокаивающая эссенция' },
      { type: 'serum', note: 'Пантенол 5% или азулен', actives: ['panthenol'] },
      { type: 'cream', note: 'Восстанавливающий крем с церамидами' },
    ],
  },
  firming: {
    goal: 'firming',
    label: 'Упругость и лифтинг',
    description: 'Укрепление овала, повышение плотности кожи, борьба с ptosis.',
    am: [
      { type: 'cleanser', note: 'Очищение' },
      { type: 'toner', note: 'Тонер с пептидами' },
      {
        type: 'serum',
        note: 'Сыворотка с пептидами и антиоксидантами',
        actives: ['peptide', 'vitamin c'],
      },
      { type: 'cream', note: 'Увлажняющий крем' },
      { type: 'spf', note: 'SPF 30+' },
    ],
    pm: [
      { type: 'cleanser', note: 'Очищение' },
      { type: 'toner', note: 'Тонер' },
      { type: 'serum', note: 'Ретинол или ретиноид + пептиды', actives: ['retinol', 'peptide'] },
      { type: 'eye_cream', note: 'Крем для глаз с пептидами' },
      { type: 'cream', note: 'Насыщенный крем с маслами' },
    ],
  },
};

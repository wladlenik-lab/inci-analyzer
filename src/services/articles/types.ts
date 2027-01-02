import type { MatchCategoryId } from '../match/productsCompile';

/** О чем статья: о средстве, компоненте, заблуждении, приеме или истории. */
export const ARTICLE_KINDS = ['product', 'ingredient', 'myth', 'howto', 'story'] as const;
export type ArticleKind = (typeof ARTICLE_KINDS)[number];

/** Рисунки обложек помимо категорий средств. */
export const COVER_SCENES = [
  'leaf',
  'molecule',
  'drop',
  'sun',
  'lab',
  'mirror',
  'grain',
  'sea',
  'honey',
  'moon',
  'shield',
  'flower',
] as const;
export type CoverScene = (typeof COVER_SCENES)[number];
export type CoverId = MatchCategoryId | CoverScene;

/** Строка списка: её хватает, чтобы показать карточку и решить, кому она интересна. */
export interface ArticleMeta {
  id: string;
  kind: ArticleKind;
  title: string;
  lead: string;
  cover: CoverId;
  /** Средство каталога, о котором статья. */
  product?: string;
  /** Марка средства: соседние карточки не должны быть об одной. */
  brand?: string;
  /** Название средства: по нему ищут. */
  name?: string;
  /** Компоненты (INCI), о которых речь: по ним узнаём интерес. */
  tags: string[];
  /** Минут чтения. */
  min: number;
  /** В каком файле лежит текст. Нет — текст пришёл вместе со статьёй. */
  part?: number;
  body?: string[];
}

export interface ProblemDef {
  id: string;
  category: 'face' | 'hair';
  icon: string;
}

export const PROBLEMS_LIST: ProblemDef[] = [
  { id: 'acne', category: 'face', icon: '👤' },
  { id: 'postacne', category: 'face', icon: '👤' },
  { id: 'pigmentation', category: 'face', icon: '👤' },
  { id: 'pores', category: 'face', icon: '👤' },
  { id: 'oiliness', category: 'face', icon: '👤' },
  { id: 'dryness', category: 'face', icon: '👤' },
  { id: 'aging', category: 'face', icon: '👤' },
  { id: 'dullness', category: 'face', icon: '👤' },
  { id: 'redness', category: 'face', icon: '👤' },
  { id: 'rosacea', category: 'face', icon: '👤' },
  { id: 'couperose', category: 'face', icon: '👤' },
  { id: 'blackheads', category: 'face', icon: '👤' },
  { id: 'atopic', category: 'face', icon: '👤' },
  { id: 'perioral', category: 'face', icon: '👤' },
  { id: 'dark_circles', category: 'face', icon: '👤' },
  { id: 'puffiness', category: 'face', icon: '👤' },
  { id: 'hair_loss', category: 'hair', icon: '💇' },
  { id: 'dandruff', category: 'hair', icon: '💇' },
  { id: 'oily_hair', category: 'hair', icon: '💇' },
  { id: 'dry_hair', category: 'hair', icon: '💇' },
  { id: 'split_ends', category: 'hair', icon: '💇' },
  { id: 'seborrheic', category: 'hair', icon: '💇' },
];

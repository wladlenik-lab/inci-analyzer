/** Спокойный темп чтения про себя: около 900 знаков в минуту. */
export const readingMinutes = (body: readonly string[]): number =>
  Math.max(1, Math.round(body.join(' ').length / 900));

/**
 * spfGuard.ts — SPF-страж движка «Косметичка-наставник».
 *
 * Чистая функция: принимает уже классифицированную косметичку (теги из
 * classifyBag) и ВХОДНОЙ UV-индекс. Сам weatherService не вызывается —
 * это делает UI-хук, движок остаётся детерминированным и тестируемым.
 *
 * Правила:
 * - uv === null                → сообщений нет (данных об UV нет);
 * - uv.value > 2, SPF нет      → critical (warning, если UV оценочный);
 * - uv.value > 2, SPF есть     → info-напоминание наносить ежедневно;
 * - uv.value ≤ 2               → info (низкий UV, SPF по желанию).
 */

import type { ActiveTag, PlanMessage, UvInput } from "./types";

export const I18N = "cosmeticBag.mentor";

/** Порог UV-индекса, выше которого SPF обязателен. */
export const SPF_UV_THRESHOLD = 2;

/**
 * Проверяет наличие SPF-средства относительно текущего UV-индекса.
 *
 * @param bagTags результат classifyBag: Map itemId → теги
 * @param uv UV-индекс ({ value, estimated }) или null, если данных нет
 * @returns список менторских сообщений (i18n-ключи + параметры)
 */
export function checkSpfGuard(
  bagTags: Map<string, ActiveTag[]>,
  uv: UvInput | null,
): PlanMessage[] {
  if (!uv || typeof uv.value !== "number" || !Number.isFinite(uv.value)) {
    return [];
  }

  const hasSpf = Array.from(bagTags.values()).some((tags) => tags.includes("spf"));

  if (uv.value <= SPF_UV_THRESHOLD) {
    return [{ key: `${I18N}.spfLowUv`, params: { uv: uv.value }, severity: "info" }];
  }

  if (!hasSpf) {
    return [
      {
        key: uv.estimated ? `${I18N}.spfMissingEstimated` : `${I18N}.spfMissingCritical`,
        params: { uv: uv.value },
        severity: uv.estimated ? "warning" : "critical",
      },
    ];
  }

  return [{ key: `${I18N}.spfDailyReminder`, params: { uv: uv.value }, severity: "info" }];
}

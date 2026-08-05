/**
 * Тесты spfGuard — SPF-страж движка «Косметичка-наставник».
 * UV приходит ВХОДНЫМ параметром; сам weatherService не вызывается.
 */

import { describe, it, expect } from "vitest";
import { checkSpfGuard, SPF_UV_THRESHOLD } from "./spfGuard";
import type { ActiveTag } from "./types";

function bagWithoutSpf(): Map<string, ActiveTag[]> {
  return new Map([
    ["vitc", ["vitamin_c"]],
    ["gel", ["cleanser"]],
  ]);
}

function bagWithSpf(): Map<string, ActiveTag[]> {
  const m = bagWithoutSpf();
  m.set("sun", ["spf", "moisturizer"]);
  return m;
}

describe("checkSpfGuard", () => {
  it("uv === null → сообщений нет", () => {
    expect(checkSpfGuard(bagWithoutSpf(), null)).toEqual([]);
  });

  it("uv.value не числовое → сообщений нет", () => {
    expect(checkSpfGuard(bagWithoutSpf(), { value: Number.NaN, estimated: false })).toEqual([]);
  });

  it("uv ≤ 2 → info (низкий UV)", () => {
    const msgs = checkSpfGuard(bagWithoutSpf(), { value: 2, estimated: false });
    expect(msgs).toHaveLength(1);
    expect(msgs[0].key).toBe("cosmeticBag.mentor.spfLowUv");
    expect(msgs[0].severity).toBe("info");
    expect(msgs[0].params?.uv).toBe(2);

    const zero = checkSpfGuard(bagWithoutSpf(), { value: 0, estimated: true });
    expect(zero[0].key).toBe("cosmeticBag.mentor.spfLowUv");
    expect(zero[0].severity).toBe("info");
  });

  it("uv > 2 и SPF нет → critical (точные данные)", () => {
    const msgs = checkSpfGuard(bagWithoutSpf(), { value: 5, estimated: false });
    expect(msgs).toHaveLength(1);
    expect(msgs[0].key).toBe("cosmeticBag.mentor.spfMissingCritical");
    expect(msgs[0].severity).toBe("critical");
    expect(msgs[0].params?.uv).toBe(5);
  });

  it("uv > 2 и SPF нет, UV оценочный → warning", () => {
    const msgs = checkSpfGuard(bagWithoutSpf(), { value: 6, estimated: true });
    expect(msgs).toHaveLength(1);
    expect(msgs[0].key).toBe("cosmeticBag.mentor.spfMissingEstimated");
    expect(msgs[0].severity).toBe("warning");
  });

  it("uv > 2 и SPF есть → info-напоминание", () => {
    const msgs = checkSpfGuard(bagWithSpf(), { value: 8, estimated: false });
    expect(msgs).toHaveLength(1);
    expect(msgs[0].key).toBe("cosmeticBag.mentor.spfDailyReminder");
    expect(msgs[0].severity).toBe("info");
  });

  it("порог равен 2", () => {
    expect(SPF_UV_THRESHOLD).toBe(2);
  });
});

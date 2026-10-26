import { describe, expect, it } from 'vitest';
import { classifySourceReach, describeReach } from './lib/sourceRot';

/**
 * Недельный гейт провенанса обязан различать «ссылка сгнила» и «страницу не
 * пускают машине»: первое делает утверждение о втором домене ложным, второе —
 * просто недоступным машинной сверке (дефект D-42, найден на strawberrynet:
 * Azure WAF отвечает 403 с челленджем, и проверка считала это rotой источника).
 */
describe('классификация недоступности источника', () => {
  it('403 с WAF-челленджем — «закрыто от бота», а не сгнившая ссылка', () => {
    const reach = classifySourceReach(403, '<title>Azure WAF</title>');
    expect(reach).toBe('blocked');
    expect(describeReach(reach, 403)).toContain('закрыта от машины');
  });

  it('200 с телом-челленджем тоже «закрыто»: веб-файрвол не всегда меняет код', () => {
    expect(classifySourceReach(200, '<p>Checking your browser before accessing</p>')).toBe('blocked');
    expect(classifySourceReach(200, 'Aqua, Glycerin, Panthenol')).toBe('verified');
  });

  it('404/410 — ссылка мертва, гейт краснеет', () => {
    expect(classifySourceReach(404, '')).toBe('dead');
    expect(classifySourceReach(410, '')).toBe('dead');
    expect(describeReach('dead', 404)).toContain('HTTP 404');
  });

  it('429/503 — временный отказ, а не потеря источника', () => {
    expect(classifySourceReach(429, '')).toBe('blocked');
    expect(classifySourceReach(503, '')).toBe('blocked');
  });

  it('нет ответа (сеть/таймаут) — отдельный диагноз, не «страница закрыта»', () => {
    expect(classifySourceReach(null, '')).toBe('network-error');
    expect(describeReach('network-error', null)).toContain('недоступна');
  });
});

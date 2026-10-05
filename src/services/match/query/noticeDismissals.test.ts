/**
 * noticeDismissals.test.ts — «не показывать снова» без всеобщего глушителя.
 *
 * Подпись пояснения обязана зависеть от НАБОРА снятых фильтров, а не от порядка
 * их перечисления: то же состояние — то же молчание, другое состояние — новое
 * пояснение. И всё это переживает перезагрузку вкладки, но не жизнь браузера.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hiddenNotices, hideNotice, noticeSignature } from './noticeDismissals';

const KEY = 'inci-match-notices-v1';

beforeEach(() => sessionStorage.clear());

describe('noticeSignature', () => {
  it('is stable for the same set of relaxed facets', () => {
    expect(noticeSignature('relaxed', ['category', 'origin'])).toBe(
      noticeSignature('relaxed', ['origin', 'category']),
    );
    expect(noticeSignature('relaxed', ['category'])).not.toBe(
      noticeSignature('relaxed', ['category', 'origin']),
    );
    expect(noticeSignature('relaxed', ['category', 'category'])).toBe(
      noticeSignature('relaxed', ['category']),
    );
  });

  it('survives junk in the parts list', () => {
    expect(noticeSignature('relaxed', ['  category  ', '', 'origin'])).toBe(
      noticeSignature('relaxed', ['category', 'origin']),
    );
  });
});

describe('hidden notices', () => {
  it('persist for the session and can accumulate', () => {
    expect(hiddenNotices()).toEqual([]);
    const a = noticeSignature('relaxed', ['category']);
    const b = noticeSignature('relaxed', ['budget']);
    hideNotice(a);
    expect(hiddenNotices()).toEqual([a]);
    hideNotice(b);
    expect(hiddenNotices()).toEqual([b, a]);
  });

  it('does not duplicate and stays bounded', () => {
    const a = noticeSignature('relaxed', ['category']);
    hideNotice(a);
    hideNotice(a);
    expect(hiddenNotices().filter((x) => x === a)).toHaveLength(1);
    for (let i = 0; i < 40; i++) hideNotice(noticeSignature('relaxed', [`f${i}`]));
    expect(hiddenNotices().length).toBeLessThanOrEqual(24);
  });

  it('fails open when storage is unavailable', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(() => hideNotice('relaxed:category')).not.toThrow();
    expect(hiddenNotices()).toEqual([]);
    spy.mockRestore();
  });

  it('ignores a corrupted payload', () => {
    sessionStorage.setItem(KEY, '{"not":"an array"}');
    expect(hiddenNotices()).toEqual([]);
    sessionStorage.setItem(KEY, '[[{"weird":1}],"ok"]');
    expect(hiddenNotices()).toEqual(['ok']);
  });
});

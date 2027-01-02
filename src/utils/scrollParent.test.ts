import { afterEach, describe, expect, it } from 'vitest';
import { scrollParent } from './scrollParent';

describe('scrollParent', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('находит ближайшую прокручиваемую рамку', () => {
    document.body.innerHTML =
      '<div style="overflow-y:auto"><div id="frame" style="overflow-y:scroll"><p><i id="leaf"></i></p></div></div>';
    expect(scrollParent(document.getElementById('leaf')!)?.id).toBe('frame');
  });

  it('без рамки корнем остаётся окно', () => {
    document.body.innerHTML = '<p><i id="leaf"></i></p>';
    expect(scrollParent(document.getElementById('leaf')!)).toBeNull();
  });
});

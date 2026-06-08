/**
 * Helpers Utility Tests
 */

import { describe, it, expect, vi } from 'vitest';
import {
  validateEmail,
  validatePassword,
  validateUrl,
  sanitizeString,
  sanitizeHtml,
  formatDate,
  formatFileSize,
  formatNumber,
  truncateText,
  capitalizeFirst,
  slugify,
  generateId,
  getInitials,
  getPluralForm,
  groupBy,
  sortBy,
  unique,
  chunk,
  pick,
  omit,
  debounce,
  throttle,
  delay,
  retry,
} from './helpers';

// ─── Validation ───

describe('validateEmail', () => {
  it('accepts valid emails', () => {
    expect(validateEmail('test@example.com')).toBe(true);
    expect(validateEmail('user.name+tag@example.co.uk')).toBe(true);
  });

  it('rejects invalid emails', () => {
    expect(validateEmail('')).toBe(false);
    expect(validateEmail('invalid')).toBe(false);
    expect(validateEmail('@example.com')).toBe(false);
    expect(validateEmail('test@')).toBe(false);
    expect(validateEmail(null as any)).toBe(false);
  });
});

describe('validatePassword', () => {
  it('accepts strong passwords', () => {
    const result = validatePassword('StrongPass123!');
    expect(result.isValid).toBe(true);
    expect(result.strength).toBe('strong');
  });

  it('rejects weak passwords', () => {
    const result = validatePassword('123');
    expect(result.isValid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
  });

  it('accepts medium passwords', () => {
    const result = validatePassword('Aaaaaa1!');
    expect(result.isValid).toBe(true);
    expect(result.strength).toBe('medium');
  });
});

describe('validateUrl', () => {
  it('accepts valid URLs', () => {
    expect(validateUrl('https://example.com')).toBe(true);
    expect(validateUrl('http://localhost:3000')).toBe(true);
  });

  it('rejects invalid URLs', () => {
    expect(validateUrl('')).toBe(false);
    expect(validateUrl('not-a-url')).toBe(false);
    expect(validateUrl('ftp://example.com')).toBe(false);
  });
});

// ─── Sanitization ───

describe('sanitizeString', () => {
  it('removes HTML tags', () => {
    expect(sanitizeString('<script>alert(1)</script>')).toBe('scriptalert(1)/script');
  });

  it('truncates to max length', () => {
    expect(sanitizeString('a'.repeat(2000), 10)).toHaveLength(10);
  });

  it('handles empty input', () => {
    expect(sanitizeString('')).toBe('');
    expect(sanitizeString(null as any)).toBe('');
  });
});

describe('sanitizeHtml', () => {
  it('removes dangerous tags', () => {
    expect(sanitizeHtml('<p>Safe</p><script>Bad</script>')).toBe('<p>Safe</p>');
  });

  it('allows safe tags', () => {
    expect(sanitizeHtml('<b>Bold</b> and <i>Italic</i>')).toBe('<b>Bold</b> and <i>Italic</i>');
  });
});

// ─── Formatting ───

describe('formatDate', () => {
  it('formats short date', () => {
    const result = formatDate('2024-01-15', 'short');
    expect(result).toContain('15');
  });

  it('formats long date', () => {
    const result = formatDate('2024-01-15', 'long');
    expect(result).toBeTruthy();
    expect(result.length).toBeGreaterThan(5);
  });

  it('handles Date object', () => {
    const result = formatDate(new Date('2024-01-15'), 'short');
    expect(result).toBeTruthy();
  });
});

describe('formatFileSize', () => {
  it('formats bytes', () => {
    expect(formatFileSize(0)).toBe('0 Bytes');
    expect(formatFileSize(1024)).toBe('1 KB');
    expect(formatFileSize(1024 * 1024)).toBe('1 MB');
    expect(formatFileSize(1024 * 1024 * 1024)).toBe('1 GB');
  });
});

describe('formatNumber', () => {
  it('formats with default options', () => {
    expect(formatNumber(1234.56)).toContain('1');
  });

  it('formats with custom options', () => {
    expect(formatNumber(0.85, { style: 'percent' })).toContain('%');
  });
});

// ─── String Utilities ───

describe('truncateText', () => {
  it('truncates long text', () => {
    expect(truncateText('Hello World', 5)).toBe('He...');
  });

  it('returns short text unchanged', () => {
    expect(truncateText('Hi', 10)).toBe('Hi');
  });

  it('handles empty input', () => {
    expect(truncateText('', 10)).toBe('');
  });
});

describe('capitalizeFirst', () => {
  it('capitalizes first letter', () => {
    expect(capitalizeFirst('hello')).toBe('Hello');
    expect(capitalizeFirst('HELLO')).toBe('Hello');
  });

  it('handles empty string', () => {
    expect(capitalizeFirst('')).toBe('');
  });
});

describe('slugify', () => {
  it('creates URL-friendly slugs', () => {
    expect(slugify('Hello World')).toBe('hello-world');
    expect(slugify('Test 123')).toBe('test-123');
    expect(slugify('Special @#$%')).toBe('special');
  });

  it('handles empty string', () => {
    expect(slugify('')).toBe('');
  });
});

describe('generateId', () => {
  it('generates IDs of correct length', () => {
    expect(generateId(8)).toHaveLength(8);
    expect(generateId(16)).toHaveLength(16);
  });

  it('generates unique IDs', () => {
    const id1 = generateId(8);
    const id2 = generateId(8);
    expect(id1).not.toBe(id2);
  });
});

describe('getInitials', () => {
  it('extracts initials from name', () => {
    expect(getInitials('John Doe')).toBe('JD');
    expect(getInitials('Alice')).toBe('A');
  });

  it('handles empty name', () => {
    expect(getInitials('')).toBe('');
  });

  it('respects maxInitials', () => {
    expect(getInitials('John Michael Doe', 1)).toBe('J');
  });
});

describe('getPluralForm', () => {
  it('handles Russian plural rules', () => {
    expect(getPluralForm(1, 'продукт', 'продукта', 'продуктов')).toBe('продукт');
    expect(getPluralForm(2, 'продукт', 'продукта', 'продуктов')).toBe('продукта');
    expect(getPluralForm(5, 'продукт', 'продукта', 'продуктов')).toBe('продуктов');
    expect(getPluralForm(11, 'продукт', 'продукта', 'продуктов')).toBe('продуктов');
    expect(getPluralForm(21, 'продукт', 'продукта', 'продуктов')).toBe('продукт');
  });
});

// ─── Array/Object Utilities ───

describe('groupBy', () => {
  it('groups array by key function', () => {
    const items = [
      { category: 'a', name: 'x' },
      { category: 'a', name: 'y' },
      { category: 'b', name: 'z' },
    ];
    const result = groupBy(items, (item) => item.category);
    expect(result.a).toHaveLength(2);
    expect(result.b).toHaveLength(1);
  });
});

describe('sortBy', () => {
  it('sorts by key ascending', () => {
    const items = [{ score: 3 }, { score: 1 }, { score: 2 }];
    const result = sortBy(items, 'score', 'asc');
    expect(result[0].score).toBe(1);
    expect(result[2].score).toBe(3);
  });

  it('sorts by key descending', () => {
    const items = [{ score: 3 }, { score: 1 }, { score: 2 }];
    const result = sortBy(items, 'score', 'desc');
    expect(result[0].score).toBe(3);
    expect(result[2].score).toBe(1);
  });
});

describe('unique', () => {
  it('removes duplicates', () => {
    expect(unique([1, 2, 2, 3, 3, 3])).toEqual([1, 2, 3]);
  });
});

describe('chunk', () => {
  it('splits array into chunks', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });
});

describe('pick', () => {
  it('picks specified keys', () => {
    const obj = { a: 1, b: 2, c: 3 };
    expect(pick(obj, ['a', 'c'])).toEqual({ a: 1, c: 3 });
  });
});

describe('omit', () => {
  it('omits specified keys', () => {
    const obj = { a: 1, b: 2, c: 3 };
    expect(omit(obj, ['b'])).toEqual({ a: 1, c: 3 });
  });
});

// ─── Async Utilities ───

describe('delay', () => {
  it('waits specified time', async () => {
    const start = Date.now();
    await delay(50);
    expect(Date.now() - start).toBeGreaterThanOrEqual(45);
  });
});

describe('retry', () => {
  it('retries on failure then succeeds', async () => {
    let attempts = 0;
    const fn = async () => {
      attempts++;
      if (attempts < 3) throw new Error('fail');
      return 'success';
    };
    const result = await retry(fn, 5, 10);
    expect(result).toBe('success');
    expect(attempts).toBe(3);
  });

  it('throws after max attempts', async () => {
    const fn = async () => { throw new Error('always fail'); };
    await expect(retry(fn, 2, 10)).rejects.toThrow('always fail');
  });
});

describe('debounce', () => {
  it('delays execution', async () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const debounced = debounce(fn, 100);
    debounced('a');
    debounced('b');
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(100);
    expect(fn).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });
});

describe('throttle', () => {
  it('limits execution rate', async () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const throttled = throttle(fn, 100);
    throttled('a');
    throttled('b');
    expect(fn).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(100);
    throttled('c');
    expect(fn).toHaveBeenCalledTimes(2);
    vi.useRealTimers();
  });
});

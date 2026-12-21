import { describe, expect, it } from 'vitest';
import {
  escapeHtml,
  isSocialCrawler,
  isValidShareId,
  renderOgHtml,
} from '../../supabase/functions/og-share/renderOg';

describe('og-share Edge Function renderer (9.4)', () => {
  it('validates share IDs strictly and rejects traversal / injection strings', () => {
    expect(isValidShareId('abc_123-XYZ')).toBe(true);
    expect(isValidShareId('ab')).toBe(false);
    expect(isValidShareId('../etc/passwd')).toBe(false);
    expect(isValidShareId('id"><script>alert(1)</script>')).toBe(false);
  });

  it('detects social preview crawlers vs standard browsers', () => {
    expect(isSocialCrawler('TelegramBot (like TwitterBot)')).toBe(true);
    expect(isSocialCrawler('WhatsApp/2.23.20.0 A')).toBe(true);
    expect(isSocialCrawler('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe(false);
  });

  it('renders escaped OpenGraph tags with real score & name and blocks XSS', () => {
    const html = renderOgHtml({
      appOrigin: 'https://inci-analyzer.app/',
      shareId: 'share-42',
      record: {
        share_id: 'share-42',
        product_name: 'CeraVe "<script>alert(1)</script>',
        product_type: 'cream',
        overall_score: 9,
        ingredient_count: 18,
      },
    });
    expect(html).not.toContain('<script>');
    expect(html).toContain(escapeHtml('CeraVe "<script>alert(1)</script>'));
    expect(html).toContain('9/10');
    expect(html).toContain('https://inci-analyzer.app/cream-icon-512.png');
    expect(html).toContain('https://inci-analyzer.app/analysis/share-42');
  });

  it('renders safe fallback metadata when shared record expired or missing', () => {
    const html = renderOgHtml({
      appOrigin: 'https://inci-analyzer.app',
      shareId: 'expired-id',
      record: null,
    });
    expect(html).toContain('INCI Analyzer — Разбор состава косметики');
    expect(html).toContain('https://inci-analyzer.app/analysis/expired-id');
  });
});

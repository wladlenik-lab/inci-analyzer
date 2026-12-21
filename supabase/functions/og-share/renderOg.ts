/**
 * Pure OpenGraph HTML renderer & crawler detector for `og-share` Edge Function.
 * Kept runtime-agnostic so Vitest can verify HTML escaping and routing directly.
 */

export interface SharedOgRecord {
  share_id: string;
  product_name: string | null;
  product_type: string | null;
  overall_score: number | null;
  ingredient_count: number | null;
}

const CRAWLER_RE =
  /TelegramBot|WhatsApp|Twitterbot|facebookexternalhit|Facebot|vkShare|LinkedInBot|Slackbot|Discordbot|Viber|SkypeUriPreview|Pinterest|Applebot|Google-InspectionTool/i;

const SHARE_ID_RE = /^[a-zA-Z0-9_-]{3,128}$/;

export function isValidShareId(id: string | null | undefined): id is string {
  return typeof id === 'string' && SHARE_ID_RE.test(id);
}

export function isSocialCrawler(userAgent: string | null | undefined): boolean {
  return typeof userAgent === 'string' && CRAWLER_RE.test(userAgent);
}

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function renderOgHtml(params: {
  appOrigin: string;
  shareId: string;
  record: SharedOgRecord | null;
}): string {
  const origin = params.appOrigin.replace(/\/+$/, '');
  const canonicalUrl = `${origin}/analysis/${encodeURIComponent(params.shareId)}`;
  const imageUrl = `${origin}/cream-icon-512.png`;

  const rec = params.record;
  const rawName = rec?.product_name?.trim() || 'INCI Analysis';
  const scorePart =
    typeof rec?.overall_score === 'number' && Number.isFinite(rec.overall_score)
      ? ` — ${rec.overall_score}/10`
      : '';
  const countPart =
    typeof rec?.ingredient_count === 'number' && rec.ingredient_count > 0
      ? ` (${rec.ingredient_count} компонентов INCI)`
      : '';

  const title = rec
    ? `INCI Analyzer: ${rawName}${scorePart}`
    : 'INCI Analyzer — Разбор состава косметики';
  const description = rec
    ? `Разбор состава ${rawName}${countPart}: оценка ${rec.overall_score ?? '—'}/10 по базе EU CosIng и ограничениям безопасности.`
    : 'Проверьте состав косметики по списку INCI: активы, дозы, аллергены и ограничения ЕС.';

  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);
  const safeUrl = escapeHtml(canonicalUrl);
  const safeImg = escapeHtml(imageUrl);

  return `<!doctype html>
<html lang="ru">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeTitle}</title>
    <meta name="description" content="${safeDesc}" />
    <link rel="canonical" href="${safeUrl}" />
    <meta property="og:type" content="article" />
    <meta property="og:site_name" content="INCI Analyzer" />
    <meta property="og:title" content="${safeTitle}" />
    <meta property="og:description" content="${safeDesc}" />
    <meta property="og:url" content="${safeUrl}" />
    <meta property="og:image" content="${safeImg}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${safeTitle}" />
    <meta name="twitter:description" content="${safeDesc}" />
    <meta name="twitter:image" content="${safeImg}" />
  </head>
  <body>
    <p><a href="${safeUrl}">${safeTitle}</a></p>
  </body>
</html>`;
}

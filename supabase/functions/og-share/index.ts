// @ts-nocheck
// Supabase Edge Function: Server-side OpenGraph prerender for `/analysis/:id`
// Deploy: supabase functions deploy og-share --no-verify-jwt
//
// Hosting proxy rule (Vercel/Cloudflare): route `/analysis/:id` for social
// crawlers (or all requests) to `${SUPABASE_URL}/functions/v1/og-share?id=:id`.
// Human browsers receive a clean 302 redirect to `${PUBLIC_APP_URL}/analysis/:id`;
// Telegram/WhatsApp/X crawlers receive escaped OG meta tags with real score & name.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  isSocialCrawler,
  isValidShareId,
  renderOgHtml,
  type SharedOgRecord,
} from './renderOg.ts';

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};

Deno.serve(async (req) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response('Method Not Allowed', { status: 405, headers: SECURITY_HEADERS });
  }

  const url = new URL(req.url);
  const pathMatch = url.pathname.match(/\/analysis\/([^/?#]+)$/);
  const shareId = url.searchParams.get('id') ?? pathMatch?.[1] ?? '';

  const appOrigin = (Deno.env.get('PUBLIC_APP_URL') ?? 'https://inci-analyzer.app').replace(
    /\/+$/,
    '',
  );

  if (!isValidShareId(shareId)) {
    return Response.redirect(`${appOrigin}/`, 302);
  }

  // Human browsers go straight to the SPA route (unless ?preview=1 explicitly requested)
  const ua = req.headers.get('user-agent');
  const forcePreview = url.searchParams.get('preview') === '1';
  if (!forcePreview && !isSocialCrawler(ua)) {
    return Response.redirect(`${appOrigin}/analysis/${encodeURIComponent(shareId)}`, 302);
  }

  let record: SharedOgRecord | null = null;
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');

  if (supabaseUrl && supabaseAnonKey) {
    try {
      const supabase = createClient(supabaseUrl, supabaseAnonKey, {
        auth: { persistSession: false },
      });
      const { data, error } = await supabase.rpc('get_shared_analysis', {
        p_share_id: shareId,
      });
      if (!error && Array.isArray(data) && data.length > 0) {
        record = data[0] as SharedOgRecord;
      } else if (!error && data && !Array.isArray(data)) {
        record = data as SharedOgRecord;
      }
    } catch (err) {
      console.error('og-share lookup failed:', err);
    }
  }

  const html = renderOgHtml({ appOrigin, shareId, record });
  return new Response(html, {
    status: 200,
    headers: {
      ...SECURITY_HEADERS,
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=600',
    },
  });
});

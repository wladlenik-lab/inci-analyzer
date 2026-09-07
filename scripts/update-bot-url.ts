import * as dotenv from 'dotenv';

dotenv.config();

/**
 * Point the Telegram bot's menu button at a new URL.
 *
 * Usage:
 *   npx tsx scripts/update-bot-url.ts                          # uses PUBLIC_APP_URL from .env
 *   npx tsx scripts/update-bot-url.ts https://abc.loca.lt      # explicit URL
 *
 * What it does (idempotent, Bot API):
 *   1. setChatMenuButton  — persistent "Открыть" web_app button → Mini App
 *   2. getWebhookInfo     — prints current webhook state for verification
 */

const botToken = process.env.TELEGRAM_BOT_TOKEN;
const newUrl = (process.argv[2] || process.env.PUBLIC_APP_URL || '').replace(/\/+$/, '');

if (!botToken) {
  console.error('❌ Missing TELEGRAM_BOT_TOKEN in .env');
  process.exit(1);
}
if (!newUrl) {
  console.error('❌ Pass a URL as argument or set PUBLIC_APP_URL in .env');
  console.error('   Usage: npx tsx scripts/update-bot-url.ts <url>');
  process.exit(1);
}

const API = `https://api.telegram.org/bot${botToken}`;

async function callApi(method: string, body: unknown) {
  const res = await fetch(`${API}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json() as Promise<{ ok: boolean; result?: any; description?: string }>;
}

async function main() {
  console.log(`\n🔧 Updating bot menu button → ${newUrl}\n`);

  const me = await callApi('getMe', {});
  if (!me.ok) {
    console.error('❌ getMe failed — is TELEGRAM_BOT_TOKEN valid?');
    process.exit(1);
  }
  console.log(`   ✓ Bot: @${me.result?.username}`);

  const menuOk = await callApi('setChatMenuButton', {
    menu_button: {
      type: 'web_app',
      text: 'Открыть',
      web_app: { url: `${newUrl}/` },
    },
  });
  if (menuOk.ok) {
    console.log(`   ✓ setChatMenuButton: web_app → ${newUrl}/`);
  } else {
    console.error(`   ✗ setChatMenuButton: ${menuOk.description}`);
  }

  const info = await callApi('getWebhookInfo', {});
  if (info.ok) {
    console.log(
      `   ℹ Webhook: ${info.result?.url || '(none)'} · pending=${info.result?.pending_update_count ?? 0}` +
        (info.result?.last_error_message ? ` · last_error="${info.result.last_error_message}"` : ''),
    );
  }

  console.log('\n✅ Done.\n');
}

main().catch((err) => {
  console.error('Unexpected error:', err);
  process.exit(1);
});

import * as dotenv from 'dotenv';

dotenv.config();

/**
 * One-time Telegram bot configuration for the INCI Analyzer Mini App.
 *
 * Usage:
 *   npx tsx scripts/setup-telegram-bot.ts
 *   npx tsx scripts/setup-telegram-bot.ts --skip-webhook
 *
 * What it does (all via the Bot API, idempotent):
 *   1. setMyCommands      — /start, /app, /premium, /link, /help
 *   2. setChatMenuButton  — persistent "Открыть" button (web_app -> Mini App)
 *   3. setMyDescription / setMyShortDescription — bot profile copy
 *   4. setWebhook         — point Telegram at the telegram-webhook Edge Function
 *                           with secret_token = TELEGRAM_WEBHOOK_SECRET
 *
 * Required env (see .env.example):
 *   TELEGRAM_BOT_TOKEN      — from @BotFather
 *   PUBLIC_APP_URL          — Mini App URL (default https://inci-analyzer.app)
 * For step 4 additionally:
 *   VITE_SUPABASE_URL (or SUPABASE_URL) and TELEGRAM_WEBHOOK_SECRET
 */

const botToken = process.env.TELEGRAM_BOT_TOKEN;
const publicAppUrl = (process.env.PUBLIC_APP_URL || 'https://inci-analyzer.app').replace(/\/+$/, '');
const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
const skipWebhook = process.argv.includes('--skip-webhook');

if (!botToken) {
  console.error('❌ Missing TELEGRAM_BOT_TOKEN in .env');
  process.exit(1);
}

const API = `https://api.telegram.org/bot${botToken}`;

async function callBot(method: string, body: unknown): Promise<{ ok: boolean; result?: any; description?: string }> {
  try {
    const res = await fetch(`${API}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as { ok: boolean; result?: any; description?: string };
    if (!json.ok) {
      console.error(`   ✗ ${method}: ${json.description ?? 'unknown error'}`);
    }
    return json;
  } catch (err: any) {
    console.error(`   ✗ ${method}: ${err?.message ?? err}`);
    return { ok: false, description: err?.message ?? 'network error' };
  }
}

async function main() {
  console.log(`\n🔧 Configuring Telegram bot for Mini App: ${publicAppUrl}\n`);

  // 0) Sanity check the token and read the bot username.
  const me = await callBot('getMe', {});
  if (!me.ok) {
    console.error('❌ getMe failed — is TELEGRAM_BOT_TOKEN valid?');
    process.exit(1);
  }
  console.log(`   ✓ Bot: @${me.result?.username} (${me.result?.first_name})`);

  // 1) Command list (shown in the Telegram "/" menu).
  const commands = [
    { command: 'start', description: 'Меню и запуск приложения' },
    { command: 'app', description: 'Открыть INCI Analyzer' },
    { command: 'premium', description: 'Купить Premium' },
    { command: 'link', description: 'Скопировать ссылку на сайт' },
    { command: 'help', description: 'Как пользоваться' },
  ];
  if ((await callBot('setMyCommands', { commands })).ok) {
    console.log(`   ✓ setMyCommands: ${commands.map((c) => '/' + c.command).join(', ')}`);
  }

  // 2) Persistent menu button next to the input field -> opens the Mini App.
  const menuOk = await callBot('setChatMenuButton', {
    menu_button: {
      type: 'web_app',
      text: 'Открыть',
      web_app: { url: `${publicAppUrl}/` },
    },
  });
  if (menuOk.ok) console.log('   ✓ setChatMenuButton: web_app "Открыть"');

  // 3) Bot profile copy.
  if (
    (
      await callBot('setMyDescription', {
        description:
          'INCI Analyzer — разбор составов косметики по базе EU CosIng, подбор средств «Мэтч» и проверка совместимости косметички. Premium — поддержка проекта и ранний доступ к новым функциям.',
      })
    ).ok
  ) {
    console.log('   ✓ setMyDescription');
  }
  if (
    (
      await callBot('setMyShortDescription', {
        short_description: 'Анализ состава косметики в Telegram',
      })
    ).ok
  ) {
    console.log('   ✓ setMyShortDescription');
  }

  // 4) Webhook -> telegram-webhook Edge Function (with secret token).
  if (skipWebhook) {
    console.log('   • setWebhook skipped (--skip-webhook)');
  } else if (!supabaseUrl || !webhookSecret) {
    console.warn(
      '   ⚠ setWebhook skipped: need VITE_SUPABASE_URL (or SUPABASE_URL) and TELEGRAM_WEBHOOK_SECRET',
    );
  } else {
    const hookUrl = `${supabaseUrl.replace(/\/+$/, '')}/functions/v1/telegram-webhook`;
    const hook = await callBot('setWebhook', {
      url: hookUrl,
      secret_token: webhookSecret,
      allowed_updates: ['message', 'callback_query', 'pre_checkout_query'],
      drop_pending_updates: true,
    });
    if (hook.ok) console.log(`   ✓ setWebhook: ${hookUrl}`);
  }

  // 5) Report the current webhook state for verification.
  const info = await callBot('getWebhookInfo', {});
  if (info.ok) {
    console.log(
      `   ℹ Webhook: ${info.result?.url || '(none)'} · pending=${info.result?.pending_update_count ?? 0}` +
        (info.result?.last_error_message ? ` · last_error="${info.result.last_error_message}"` : ''),
    );
  }

  console.log('\n✅ Bot configuration complete.\n');
}

main().catch((err) => {
  console.error('Unexpected error:', err);
  process.exit(1);
});

import * as dotenv from 'dotenv';
// @ts-expect-error — localtunnel has no bundled types
import localtunnel from 'localtunnel';
import { execFileSync } from 'child_process';
import * as path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

/**
 * Start a local tunnel for Telegram Mini App testing.
 *
 * Usage:
 *   npm run localhost          # starts tunnel + Vite dev server + updates bot
 *
 * What it does:
 *   1. Starts localtunnel on port 5173 (HTTPS URL → localhost:5173)
 *   2. Updates the Telegram bot menu button to point at the tunnel URL
 *   3. Keeps running until you press Ctrl+C
 *
 * Note: localtunnel URLs change on restart. The bot is auto-updated each time.
 */

const PORT = Number(process.env.PORT) || 5173;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');

async function main() {
  console.log('\n🚀 Starting local tunnel for Telegram Mini App testing...\n');
  console.log(`   Port: ${PORT}`);
  console.log(`   Make sure Vite dev server is running: npm run dev\n`);

  try {
    const tunnel = await localtunnel({ port: PORT });

    console.log(`   ✓ Tunnel active: ${tunnel.url}`);
    console.log(`   ✓ Local:         http://localhost:${PORT}\n`);

    // Update the Telegram bot menu button to point at the tunnel URL
    console.log('   Updating Telegram bot configuration...');
    try {
      const scriptPath = path.join(projectRoot, 'scripts', 'update-bot-url.ts');
      execFileSync('npx', ['tsx', scriptPath, tunnel.url], {
        cwd: projectRoot,
        stdio: 'inherit',
        env: { ...process.env },
      });
    } catch (err) {
      console.warn('   ⚠ Could not update bot config (non-fatal):', (err as Error).message);
      console.warn(`   Run manually: npx tsx scripts/update-bot-url.ts ${tunnel.url}`);
    }

    console.log('\n──────────────────────────────────────────────────');
    console.log(`   📱 Telegram Mini App URL: ${tunnel.url}`);
    console.log(`   🌐 Direct browser URL:    http://localhost:${PORT}`);
    console.log('──────────────────────────────────────────────────');
    console.log('\n   Press Ctrl+C to stop the tunnel.\n');

    // Handle tunnel close
    tunnel.on('close', () => {
      console.log('\n   Tunnel closed.');
      process.exit(0);
    });

    tunnel.on('error', (err: Error) => {
      console.error('\n   Tunnel error:', err.message);
      process.exit(1);
    });

    // Keep process alive
    const keepAlive = setInterval(() => {}, 60000);

    process.on('SIGINT', () => {
      clearInterval(keepAlive);
      tunnel.close();
      console.log('\n   Tunnel stopped.\n');
      process.exit(0);
    });

    process.on('SIGTERM', () => {
      clearInterval(keepAlive);
      tunnel.close();
      process.exit(0);
    });
  } catch (err) {
    console.error('❌ Failed to start tunnel:', (err as Error).message);
    console.error('\n   Troubleshooting:');
    console.error('   1. Make sure port ${PORT} is not in use');
    console.error('   2. Run: npm install --save-dev localtunnel');
    console.error('   3. Try again');
    process.exit(1);
  }
}

main();

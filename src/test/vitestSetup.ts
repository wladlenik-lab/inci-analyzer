import { ensureLocaleLoaded } from '../i18n';

// Preload the lazy EN locale dictionary once per Vitest worker so all
// synchronous translation and parity tests see both RU and EN immediately.
await ensureLocaleLoaded('en');

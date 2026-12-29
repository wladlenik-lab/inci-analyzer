import { defineConfig } from 'vitest/config';

// Node 25+ объявляет собственный глобальный localStorage (без файла он undefined)
// и перекрывает тот, что даёт jsdom: 114 тестов падали на «reading 'clear'».
const nodeMajor = Number(process.versions.node.split('.')[0]);

export default defineConfig({
  test: {
    globals: true,
    execArgv: nodeMajor >= 25 ? ['--no-experimental-webstorage'] : [],
    environment: 'jsdom',
    setupFiles: ['src/test/vitestSetup.ts'],
    // Модуль разбора грузит и декодирует весь COSING-индекс (36 000 записей) в
    // каждый воркер, поэтому тяжёлые тесты на реальных формулах в изоляции
    // укладываются в 2 секунды, а в полном прогоне на 199 файлов при дележке CPU
    // переводились за 5 — дефолтный таймаут ловил именно это, а не ошибку
    // (проверено: narrativeProfileIndependence — 36 тестов за 1,56 с в одиночку).
    // Ни одна проверка не ослаблена: изменён только часовой лимит.
    testTimeout: 20000,
    hookTimeout: 20000,
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'scripts/**/*.test.ts'],
    coverage: {
      reporter: ['text', 'html'],
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      exclude: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'src/i18n.ts'],
    },
  },
});

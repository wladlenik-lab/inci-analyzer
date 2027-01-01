import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'scripts'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // t()/tt() из useTranslation возвращают сам ключ / фолбэк (truthy), поэтому
      // идиома `t(k) || fallback` — мёртвая: пропущенный ключ рендерится как «a.b.c».
      // Используйте tt(key, fallback) из useTranslation (страховка поверх i18n-key-coverage.test.ts).
      'no-restricted-syntax': [
        'error',
        {
          selector: "LogicalExpression[operator='||'][left.callee.name='t']",
          message:
            't() возвращает сам ключ при промахе, поэтому `t(k) || fallback` никогда не срабатывает. Используйте tt(k, fallback) из useTranslation.',
        },
        {
          // Сборщик переписывает синтаксис, но не дописывает методы: в Telegram на
          // старых Android и iOS 15 их нет, и экран падает.
          selector:
            'CallExpression[callee.property.name=/^(toReversed|toSorted|toSpliced|findLast|findLastIndex)$/]',
          message: 'Этого метода нет в старых WebView. Скопируйте массив: [...list].reverse().',
        },
      ],
    },
  },
  {
    // Тесты/моки легитимно используют `any` для заглушек типов и фиксаций —
    // ослабляем правило только там; продакшн-код по-прежнему получает warning на `any`.
    files: ['**/*.test.{ts,tsx}', 'src/test/**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
);

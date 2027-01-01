import '@testing-library/jest-dom/vitest';
import { configure } from '@testing-library/react';
import { ensureLocaleLoaded } from '../i18n';

// Preload the lazy EN locale dictionary once per Vitest worker so all
// synchronous translation and parity tests see both RU and EN immediately.
await ensureLocaleLoaded('en');

// Базу ингредиентов в браузере разбирает фоновый поток, а в тестах — основной: на
// медленной машине он замирает дольше секунды, и ожидание по умолчанию (1 с) истекало
// раньше, чем экран успевал нарисоваться. Сами проверки те же, изменён только срок.
configure({ asyncUtilTimeout: 5000 });

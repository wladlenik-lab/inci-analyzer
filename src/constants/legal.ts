export { CURRENT_PRIVACY_VERSION } from './legalVersion';

export const PRIVACY_POLICY = `ПОЛИТИКА КОНФИДЕНЦИАЛЬНОСТИ
ПРИЛОЖЕНИЯ INCI ANALYZER

Версия: 2.2
Дата обновления: 21 декабря 2026

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

РЕЗЮМЕ КЛЮЧЕВЫХ ПУНКТОВ

• По умолчанию все данные о составах, анализах и истории хранятся ТОЛЬКО на вашем устройстве
• Аккаунт и облачная синхронизация — опциональны и включаются только после входа
• Мы не продаём данные, не показываем рекламу и не используем сторонние аналитические SDK
• Все разборы составов, подбор средств и проверка рутин выполняются локально на устройстве без внешних AI-сервисов
• Геолокация запрашивается только с вашего разрешения для погоды/UV-индекса; координаты на нашем сервере не сохраняются
• Вы можете выгрузить свои данные и удалить аккаунт прямо из приложения («Профиль» → «Удалить аккаунт»)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. ОБЩИЕ ПОЛОЖЕНИЯ

1.1. Настоящая Политика описывает, какие данные обрабатываются в приложении INCI Analyzer (далее — «Приложение»), где они хранятся, для каких целей используются и кому передаются.
1.2. Приложение работает как Progressive Web App (PWA) в браузере и внутри Telegram Mini App.
1.3. Использование Приложения означает согласие с текущей редакцией Политики и Пользовательского соглашения. Согласия фиксируются при первом запуске (онбординг) в виде явных отметок (чекбоксов) вместе с версией и датой принятия.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

2. ДАННЫЕ, КОТОРЫЕ ОБРАБАТЫВАЮТСЯ

2.1. Без регистрации (гостевой режим). Приложение полностью работает без аккаунта. В этом случае все данные хранятся только локально на вашем устройстве:
  • введённые тексты составов (INCI) и результаты их анализа — в локальной базе браузера (IndexedDB);
  • история анализов — только локально, на сервер не передаётся;
  • настройки персонализации: тип кожи/волос, чувствительность, проблемы кожи/волос, аллергии, беременность, строгий режим, язык, тема оформления — в localStorage устройства;
  • «Косметичка», карточки рутин, вишлист «Мэтча» и сравнения средств — локально;
  • память рекомендаций: какие средства, марки, компоненты и статьи вы искали, открывали, скрыли или отметили, а также сохранённые статьи — только локально, и после входа в аккаунт тоже (обезличенный счётчик просмотров карточек описан в п. 2.2);
  • факт принятия юридических условий (версия и дата);
  • кэш последней погоды/UV-индекса для офлайн-работы;
  • локальный агрегат нераспознанных ингредиентов и поисковых запросов.

2.2. При создании аккаунта (опционально):
  • вход выполняется через Supabase Auth: e-mail и пароль (внутри Telegram Mini App — также вход через Telegram);
  • учётные данные (хеш пароля, сессии, refresh-токены) хранятся и обрабатываются сервисом Supabase Auth; мы не храним пароли в открытом виде.

2.3. На сервере (Supabase) хранятся только данные, необходимые для синхронизации, шаринга, оплаты и стабильности работы:
  • профиль пользователя (таблица user_profiles): настройки персонализации (тип кожи/волос, чувствительность, проблемы, аллергии, беременность, строгий режим, язык, тема), признак подписки, служебные идентификаторы (e-mail / telegram_id);
  • «Косметичка» и карточки рутин (колонки cosmetic_bag и routine_cards в user_profiles): названия средств, их типы, расписание и тексты составов (rawComposition) — передаются на сервер для синхронизации между устройствами, чтобы полный локальный разбор пересчитывался на другом устройстве;
  • метаданные шаринга анализов (таблица shared_analysis): название продукта, итоговая оценка, количество ингредиентов и ссылка со сроком действия — БЕЗ полного текста состава;
  • записи об оплатах (таблица payments): тариф, сумма в Telegram Stars, идентификатор платежа Telegram. Данные банковских карт не обрабатываются вовсе — платежи проходят внутри Telegram;
  • технические журналы сбоев (таблица error_logs): при необработанных ошибках клиента могут отправляться текст ошибки, стек вызовов, версия приложения и тип экрана (с жёстким лимитом на сессию, без паролей и истории анализов) для исправления багов;
  • обезличенные очереди пополнения баз и отклика каталога (ingredient_verification_queue, product_verification_queue, product_engagement): технические агрегаты без привязки к персональной истории анализов. Отправляются на сервер ТОЛЬКО после входа в аккаунт; у гостей остаются локально.

2.4. Особые категории данных (беременность, аллергии, сведения о состоянии кожи) вводятся вами добровольно и используются исключительно для корректировки результатов анализа. Они хранятся локально, а при входе в аккаунт синхронизируются в вашем профиле на сервере. Вы можете изменить или удалить их в любой момент в настройках профиля.

2.5. Мы НЕ собираем и НЕ передаём на сервер:
  • полную историю ваших анализов из IndexedDB;
  • координаты геолокации (см. п. 3.3);
  • рекламные идентификаторы и данные для продажи третьим лицам.
В Приложении отсутствуют реклама и сторонние аналитические SDK.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

3. ВНЕШНИЕ СЕРВИСЫ И ТРАНСГРАНИЧНАЯ ПЕРЕДАЧА (В Т.Ч. 152-ФЗ)

3.1. Supabase (аутентификация, облачная синхронизация и технические журналы ошибок).
  • Передача по HTTPS/TLS; серверный кластер Supabase расположен на территории Европейского союза.
  • Для пользователей из Российской Федерации: создание аккаунта и использование облачной синхронизации подразумевает добровольную трансграничную передачу данных профиля и «Косметички» на серверы в ЕС в соответствии со ст. 12 Федерального закона № 152-ФЗ «О персональных данных». Если вы не хотите передавать данные за пределы устройства, вы можете полноценно пользоваться Приложением в гостевом режиме без регистрации.

3.2. Open Beauty Facts (данные каталога «Мэтч»).
  • Справочные карточки продуктов и изображения каталога «Мэтч» опираются на открытую базу Open Beauty Facts (лицензия ODbL / CC BY-SA), часть снимков взята с официальных сайтов марок. Ваши персональные данные туда не передаются.

3.3. Open-Meteo (погода и UV-индекс для рекомендаций по уходу).
  • Координаты устройства передаются в Open-Meteo ТОЛЬКО если вы разрешили геолокацию в браузере/устройстве.
  • При запрете геолокации используется сезонная оценка без координат.
  • Координаты не сохраняются на нашем сервере; на устройстве кэшируется только результат (погода/UV) для офлайн-работы.

3.4. Telegram (оплата подписки Stars и вход через Telegram Mini App).
  • Оплата Premium выполняется внутренней валютой Telegram (Stars); платёжные данные обрабатывает Telegram, мы получаем только факт успешной покупки и её идентификатор.

3.5. Локальные базы и PWA.
  • Базы ингредиентов (EU COSING и курируемые справочники) и алгоритмы анализа работают локально на устройстве; запросы не отправляются во внешние AI-сервисы.
  • Service Worker (PWA) кеширует ресурсы Приложения для офлайн-работы.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

4. COOKIES И ЛОКАЛЬНОЕ ХРАНИЛИЩЕ

4.1. Приложение использует сессионные токены Supabase Auth, а также localStorage и IndexedDB для офлайн-работы, настроек, вишлиста и истории.
4.2. Вы можете очистить локальные данные через «Очистить кэш» в профиле или настройки браузера.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

5. ЗАКОННЫЕ ОСНОВАНИЯ И СРОКИ ХРАНЕНИЯ

5.1. Основания обработки: исполнение Пользовательского соглашения, ваше явное согласие (онбординг, геолокация, добровольные поля профиля), законный интерес (безопасность и исправление сбоев), юридические обязательства (учёт платежей).
5.2. Локальные данные хранятся на устройстве до очистки вами. Серверные данные профиля хранятся до удаления аккаунта; метаданные шаринга — до истечения срока действия ссылки или удаления аккаунта; технические журналы ошибок периодически очищаются; платёжные записи после удаления аккаунта обезличиваются.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

6. ПРАВА ПОЛЬЗОВАТЕЛЕЙ И УДАЛЕНИЕ ДАННЫХ

6.1. Вы вправе запросить доступ, исправление, выгрузку в машиночитаемом JSON-формате и удаление данных, а также отозвать согласие.
6.2. В разделе «Профиль» доступны:
  • «Скачать копию данных» (в окне удаления аккаунта) — выгрузка локального состояния, полной истории из IndexedDB, вишлиста, профиля, ссылок шаринга и записей об оплатах в JSON;
  • «Удалить аккаунт» — необратимое удаление профиля, shared_analysis и учётной записи Supabase Auth через защищённую серверную функцию delete-user (с обезличиванием записей payments).
6.3. Приложение не предназначено для детей младше 13 лет (16 лет в ЕС).
6.4. Контакты по вопросам персональных данных: wladlenik@gmail.com (ответ в течение 30 дней).`;

export const TERMS_OF_SERVICE = `ПОЛЬЗОВАТЕЛЬСКОЕ СОГЛАШЕНИЕ
ПРИЛОЖЕНИЯ INCI ANALYZER

Версия: 2.1
Дата обновления: 21 декабря 2026

КЛЮЧЕВЫЕ УСЛОВИЯ:
• Анализ носит исключительно справочный характер и НЕ является медицинской рекомендацией.
• Все разборы составов и подбор средств выполняются алгоритмически по встроенным базам на устройстве.
• Оплата Premium выполняется через Telegram Stars (99 ★/месяц или 990 ★/год), без автопродления.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. ОБЩИЕ ПОЛОЖЕНИЯ И СЕРВИС

1.1. INCI Analyzer — программное обеспечение (PWA / Telegram Mini App) для справочного разбора INCI-составов косметики, ведения «Косметички», подбора средств («Мэтч») и сравнения составов.
1.2. Используя Приложение, вы подтверждаете, что достигли возраста 13 лет (16 лет в ЕС) и принимаете настоящее Соглашение и Политику конфиденциальности.
1.3. Базовый алгоритмический разбор, локальная история, сравнение, «Косметичка», «Мэтч» и офлайн-режим доступны бесплатно.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

2. МЕДИЦИНСКИЙ ДИСКЛЕЙМЕР (ВАЖНО)

2.1. INCI Analyzer НЕ является медицинским устройством, дерматологическим инструментом, средством диагностики или лечения и НЕ заменяет консультацию врача-дерматолога.
2.2. Вся информация носит исключительно ознакомительный характер. Индивидуальная реакция кожи и волос зависит от факторов, которые алгоритм по списку INCI определить не может (точные концентрации, pH готовой формулы, состояние кожного барьера, сопутствующий уход).
2.3. При дерматологических заболеваниях, аллергических реакциях, беременности и грудном вскармливании обязательно консультируйтесь с врачом до применения новых средств.
2.4. Пользователь принимает полную ответственность за решения о покупке и применении косметических средств.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

3. ТОЧНОСТЬ ДАННЫХ И ИСТОЧНИКИ

3.1. Справочные данные опираются на открытые регуляторные и научные источники (EU CosIng, Open Beauty Facts и курируемые заметки). Производители могут менять формулы без уведомления — всегда сверяйте актуальный состав на упаковке.
3.2. Приложение предоставляется «как есть» (AS IS) без гарантий абсолютной полноты баз или отсутствия ошибок.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

4. PREMIUM И ОПЛАТА (TELEGRAM STARS)

4.1. Уровень Premium (99 ★/месяц или 990 ★/год) предназначен для поддержки развития проекта и раннего доступа к новым расширенным функциям по мере их выхода согласно актуальному описанию на экране «Подписки».
4.2. Оплата проходит разовым платежом внутри Telegram без автопродления; данные банковских карт Разработчику не передаются. Возвраты регулируются правилами платформы Telegram.
4.3. Изменение условий или стоимости тарифа не затрагивает уже оплаченный период.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

5. ОГРАНИЧЕНИЯ И ОТВЕТСТВЕННОСТЬ

5.1. Запрещается автоматический сбор данных (scraping), коммерческое переиспользование баз Приложения без разрешения и попытки обхода механизмов безопасности.
5.2. В максимальной степени, допустимой применимым законом, Разработчик не несёт ответственности за последствия применения косметических средств, сбои внешних сервисов (Supabase, Telegram, Open-Meteo) или потерю локальных данных на устройстве. Совокупная ответственность ограничена суммой, уплаченной Пользователем за последние 12 месяцев.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

6. КОНТАКТЫ

По всем вопросам и обращениям: wladlenik@gmail.com (срок ответа — до 30 рабочих дней).`;

export const PRIVACY_POLICY_EN = `PRIVACY POLICY
INCI ANALYZER

Version: 2.2
Last updated: December 21, 2026

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

KEY SUMMARY

• By default, your ingredient lists, analyses, and history stay ONLY on your device
• Creating an account and cloud sync are optional and enabled only after sign-in
• We do not sell personal data, show ads, or embed third-party analytics SDKs
• Ingredient analysis, product matching, and routine checks run locally on your device without external AI services
• Geolocation is requested only with your permission for weather/UV advice; coordinates are never saved on our server
• You can export your data and permanently delete your account inside the app (Profile → Delete account)

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. GENERAL

1.1. This Policy explains what data INCI Analyzer (“the App”) processes, where it is stored, and how you control it.
1.2. The App operates as a Progressive Web App (PWA) and Telegram Mini App.
1.3. By using the App you confirm acceptance of this Policy and the Terms of Service recorded during onboarding.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

2. DATA WE PROCESS

2.1. Guest mode (no account): all data remains strictly local on your device:
  • entered INCI lists and full analysis results — in browser IndexedDB;
  • analysis history — local only, never uploaded to the server;
  • personalization profile (skin/hair type, sensitivity, concerns, allergies, pregnancy flag, strict mode, language, theme) — in localStorage;
  • Cosmetic Bag, routine cards, Match wishlist, and comparisons — local only;
  • recommendation memory: which products and articles you opened, hid or liked, plus saved articles and your notes — local only, even after you sign in (the anonymous catalog view counter is described in 2.2);
  • weather/UV cache and local queues for unrecognized ingredients.

2.2. Optional account (Supabase Auth):
  • email + password or Telegram Mini App sign-in handled by Supabase Auth; we never store raw passwords.

2.3. Server-side data (Supabase, authenticated users only):
  • user profile (user_profiles): personalization settings, subscription status, service identifiers (email / telegram_id);
  • Cosmetic Bag & routine cards (cosmetic_bag and routine_cards columns): product names, types, schedules, and raw INCI strings (rawComposition) synced so your devices can recompute full analyses locally;
  • share metadata (shared_analysis): product name, overall score, ingredient count, and expiring link — WITHOUT the full INCI text;
  • payment records (payments): tier, Telegram Stars amount, Telegram payment ID (no bank card data is ever collected);
  • crash/error diagnostics (error_logs): unhandled client errors (message, stack/screen context, app version, strictly rate-limited per session, excluding passwords and analysis history);
  • anonymized catalog/knowledge queues (ingredient_verification_queue, product_verification_queue, product_engagement) sent only when signed in, with no link to your analysis history.

2.4. Sensitive self-reported fields (pregnancy, allergies, skin conditions) are optional and used solely to tailor analysis output. You can edit or clear them at any time in Profile.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

3. THIRD-PARTY SERVICES & CROSS-BORDER TRANSFER

3.1. Supabase (EU cluster): HTTPS/TLS-encrypted authentication, profile/bag sync, and error logs. For users subject to Russian Federal Law No. 152-FZ, creating an account constitutes voluntary consent to cross-border transfer to EU servers; use guest mode if you prefer keeping all data strictly on your device.
3.2. Open Beauty Facts (ODbL / CC BY-SA): open reference catalog powering Match product cards; no personal data is sent there.
3.3. Open-Meteo: receives coordinates ONLY if you grant location permission, solely to fetch current weather/UV; coordinates are never stored on our server.
3.4. Telegram: handles Telegram Stars payments and optional Mini App authentication.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

4. YOUR RIGHTS & DELETION

4.1. In Profile you can:
  • Download a copy of your data (in the Delete account dialog): a machine-readable JSON copy of your local state, full IndexedDB analyses, wishlist, cloud profile, shared links, and payment records;
  • Delete Account: permanently remove your user_profiles, shared_analysis, and Supabase Auth account via the delete-user Edge Function (payment records are anonymized).
4.2. The App is not intended for children under 13 (16 in the EU).
4.3. Privacy contact: wladlenik@gmail.com (response within 30 days).`;

export const TERMS_OF_SERVICE_EN = `TERMS OF SERVICE
INCI ANALYZER

Version: 2.1
Last updated: December 21, 2026

KEY TERMS:
• Analysis results are for informational purposes only and are NOT medical advice.
• Core ingredient analysis, matching, and routine checks run locally on your device.
• Premium payments use Telegram Stars (99 ★/month or 990 ★/year) as one-time payments with NO auto-renewal.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. SERVICE & ELIGIBILITY

1.1. INCI Analyzer provides informational cosmetic INCI analysis, Cosmetic Bag organization, Match catalog search, and formula comparison.
1.2. You confirm that you are at least 13 years old (16 in the EU) and agree to these Terms and the Privacy Policy.
1.3. Core analysis, local history, comparison, Cosmetic Bag, Match, and offline mode are free.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

2. MEDICAL DISCLAIMER (IMPORTANT)

2.1. INCI Analyzer is NOT a medical device or dermatological diagnostic tool and does NOT replace a dermatologist or healthcare professional.
2.2. Individual reactions vary depending on exact concentrations, finished formula pH, skin barrier condition, and concurrent treatments that cannot be inferred from an INCI list alone.
2.3. Always consult a qualified doctor before using new products if you have skin conditions, allergies, or are pregnant or breastfeeding. You assume full responsibility for cosmetic purchasing and usage decisions.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

3. DATA ACCURACY

3.1. Reference data is compiled from public regulatory and scientific registries (EU CosIng, Open Beauty Facts, and curated notes). Brands reformulate products without notice — always verify the ingredient list printed on your physical packaging.
3.2. The App is provided “AS IS” without warranties of completeness or error-free operation.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

4. PREMIUM & TELEGRAM STARS

4.1. Premium (99 ★/month or 990 ★/year) supports ongoing development and grants early access to upcoming extended features as listed on the Subscriptions screen at the time of purchase.
4.2. Payments are one-time Telegram Stars purchases with no automatic renewal. Refunds follow Telegram platform rules.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

5. ACCEPTABLE USE & LIABILITY

5.1. Automated scraping, unauthorized commercial redistribution of databases, and bypassing security controls are prohibited.
5.2. To the maximum extent permitted by law, the Developer is not liable for adverse cosmetic reactions, third-party outages, or loss of local device data. Aggregate liability is capped at the amount you paid in the preceding 12 months.

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

6. CONTACT

Questions & requests: wladlenik@gmail.com (response within 30 business days).`;

export function getLegalDocument(
  which: 'privacy' | 'terms',
  language: 'ru' | 'en' | string = 'ru',
): string {
  const isEn = language === 'en';
  if (which === 'privacy') return isEn ? PRIVACY_POLICY_EN : PRIVACY_POLICY;
  return isEn ? TERMS_OF_SERVICE_EN : TERMS_OF_SERVICE;
}

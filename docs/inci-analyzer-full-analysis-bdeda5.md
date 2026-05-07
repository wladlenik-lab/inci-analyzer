# INCI Analyzer — Полный анализ проекта для AI-агента

Полный технический анализ структуры проекта INCI Analyzer (анализатор косметических составов) для работы другого AI-агента.

---

## 1. Общее описание проекта

**INCI Analyzer** — это PWA (Progressive Web App) приложение для анализа составов косметических продуктов. Приложение позволяет:
- Сканировать составы с фото (OCR)
- Вводить INCI-списки вручную
- Получать AI-анализ ингредиентов через "Spirit AI"
- Управлять косметичкой и рутинами
- Отслеживать прогресс кожи
- Подписываться на Premium через Telegram

---

## 2. Архитектура проекта

### 2.1 Технологический стек

**Frontend (PWA):**
- React 19 + TypeScript
- Vite (сборка)
- TailwindCSS 4 + Lucide React (иконки)
- Zustand (state management)
- React Router DOM (навигация)
- motion (анимации)
- html5-qrcode (сканер штрих-кодов)
- PWA с service worker (vite-plugin-pwa)

**Backend:**
- FastAPI (Python 3.11)
- PostgreSQL 16 + asyncpg (async SQLAlchemy 2.0)
- Redis 7 (кэш, rate-limiting, сессии)
- RabbitMQ + Celery (фоновые задачи)
- ChromaDB (векторная БД ингредиентов)
- Alembic (миграции БД)

**AI/ML компоненты:**
- **Groq API** (cloud): llama-3.1-8b-instant — основная модель для пользовательских запросов
- **Ollama** (local): llama3.1 — локальная модель для Spirit AI, бесплатная
- **SentenceTransformers** (local): all-MiniLM-L6-v2 + paraphrase-multilingual-MiniLM-L12-v2 — эмбеддинги
- **Tesseract OCR** (local) — распознавание текста с фото

**DevOps:**
- Docker + Docker Compose
- Nginx (reverse proxy, SSL termination)
- Prometheus + Grafana (мониторинг)
- Certbot (Let's Encrypt SSL)
- Playwright (E2E тесты)

### 2.2 Структура директорий

```
inci-analyzer/
├── src/                    # Frontend PWA приложение
│   ├── components/         # React компоненты
│   ├── screens/           # Страницы/экраны приложения
│   ├── services/          # API клиенты, AI сервисы
│   ├── store/             # Zustand store
│   ├── hooks/             # Custom React hooks
│   ├── constants/         # Константы
│   └── types.ts           # TypeScript типы
├── backend/               # Python FastAPI backend
│   ├── api/               # API endpoints, middleware, services
│   │   ├── routes/        # Роутеры FastAPI
│   │   ├── models/        # Pydantic модели запросов/ответов
│   │   └── services/      # Бизнес-логика
│   ├── core/              # Конфигурация, DB, AI клиенты
│   ├── models/            # SQLAlchemy ORM модели
│   ├── parser/            # Парсер INCI составов
│   ├── scoring/           # Скоринг система
│   ├── ocr/               # OCR модуль
│   ├── vector_db/         # ChromaDB интеграция
│   ├── data_sources/      # Внешние источники данных
│   ├── autodiscovery/     # Автообнаружение ингредиентов
│   ├── tasks/             # Celery задачи
│   └── tests/             # Тесты backend
├── admin-frontend/        # React Admin Panel (отдельное приложение)
│   ├── src/components/    # Компоненты админки
│   ├── src/contexts/      # Auth context
│   └── src/services/      # API сервисы
├── docker/                # Docker конфигурации
│   ├── nginx/             # Nginx конфиги
│   ├── postgres/          # Инициализация БД
│   └── prometheus/        # Prometheus конфиг
├── e2e/                   # Playwright E2E тесты
├── chroma_db/             # Локальная векторная БД
└── docs/                  # Документация
```

---

## 3. Frontend (PWA)

### 3.1 Структура экранов

| Экран | Путь | Назначение |
|-------|------|------------|
| OnboardingScreen | /onboarding | Приветственный onboarding |
| HomeScreen | / | Главный экран с категориями |
| SubcategoryScreen | /subcategory | Подкатегории ухода |
| InputScreen | /input | Ввод состава (текст/фото/штрих-код) |
| ResultScreen | /result, /result/:id | Результаты анализа |
| HistoryScreen | /history | История анализов |
| ProfileScreen | /profile | Профиль пользователя |
| CosmeticBagScreen | /cosmeticbag | Косметичка пользователя |
| CosmeticBagResultScreen | /cosmeticbag-result | Анализ косметички |
| RoutineEditorScreen | /cosmeticbag/edit | Редактор рутин |
| ProgressScreen | /spirit | Spirit AI чат + прогресс |

### 3.2 Нижняя навигация (BottomTabs)

- `/` — Главная (HomeScreen)
- `/history` — История
- `/cosmeticbag` — Косметичка
- `/spirit` — Spirit AI
- `/profile` — Профиль

### 3.3 Ключевые сервисы фронтенда

**@/src/services/apiClient.ts** — HTTP клиент для API:
- Axios instance с baseURL
- Интерцепторы для JWT access token
- Автоматический refresh токена
- `refreshAccessToken()` — получение нового токена через refresh cookie
- `setAccessToken()` — установка токена в память

**@/src/services/spiritAIService.ts** — AI рекомендации:
- РЕАЛИЗУЕТ ТОЛЬКО fallback-логику (rule-based)
- Прямые AI-вызовы отключены (FIX #27)
- Реальные запросы идут через backend endpoint /api/v1/spirit/chat

**@/src/store/appStore.ts** — Zustand store:
- Состояние пользователя (auth)
- Профиль, косметичка
- История анализов
- Прогресс кожи
- Состояние onboarding

---

## 4. Backend (FastAPI)

### 4.1 Главный файл

**@/backend/main.py** — Точка входа FastAPI:
- Создание FastAPI приложения
- Lifespan context manager (startup/shutdown)
- Инициализация Redis, БД
- Seed-данные (ProductType, ScoringWeight)
- Подключение middleware (CORS, CSRF, RateLimit, Logging, SecurityHeaders)
- Регистрация всех роутеров
- Health check endpoints (/health, /health/ready)
- Prometheus metrics (/metrics) с basic auth

### 4.2 Роутеры API

| Роутер | Префикс | Файл | Назначение |
|--------|---------|------|------------|
| analyze | /api/v1/analyze | routes/analyze.py | Анализ составов, Spirit AI |
| catalog | /api/v1/catalog | routes/catalog.py | Каталог ингредиентов |
| auth | /api/v1/auth | routes/auth.py | Авторизация, JWT |
| users | /api/v1/users | routes/users.py | Пользователи |
| progress | /api/v1/progress | routes/progress.py | Прогресс кожи |
| cosmeticbag | /api/v1/cosmeticbag | routes/cosmeticbag.py | Косметичка |
| barcode | /api/v1/barcode | routes/barcode.py | Штрих-коды |
| spirit | /api/v1/spirit | routes/spirit.py | Spirit AI чат |
| payments | /api/v1/payments | routes/payments.py | Платежи Telegram |
| admin | /api/v1/admin | routes/admin.py | Admin API (ингредиенты) |
| admin-panel | /api/v1/admin-panel | routes/admin_panel.py | Admin Panel API |

### 4.3 AI модели и их роли

#### 4.3.1 Groq API (Cloud, Rate-limited)

**@/backend/core/groq_manager.py**:
- **Модель**: llama-3.1-8b-instant (настраивается в GROQ_MODEL)
- **Назначение**: Пользовательские AI-выводы, fallback для Spirit AI
- **Ротация ключей**: Поддержка нескольких GROQ_API_KEYS через запятую
- **Rate limiting**: 500 запросов на ключ (настраивается GROQ_REQUEST_LIMIT)
- **Счетчики**: Redis-backed (groq:usage:{index}, groq:current_key)

**Используется в**:
- Анализе составов (генерация отчётов)
- Spirit AI чате (fallback)
- Обогащение данных ингредиентов

#### 4.3.2 Ollama (Local, FREE)

**@/backend/core/ollama_client.py**:
- **Модель**: llama3.1 (настраивается OLLAMA_MODEL)
- **Назначение**: Spirit AI — основная модель для чата
- **Преимущества**: Полностью бесплатная, локальная, без rate limits
- **URL**: http://ollama:11434 (в Docker)

**Классы**:
- `OllamaClient` — низкоуровневый REST API клиент
- `OllamaManager` — высокоуровневый клиент для Spirit AI (chat endpoint)

**Используется в**:
- Spirit AI чате (primary backend)
- Фоновых задачах обогащения данных

#### 4.3.3 SentenceTransformers (Local, FREE)

**@/backend/vector_db/embedding_generator.py**:
- **Основная модель**: all-MiniLM-L6-v2 (80MB) — английский + INCI
- **Мультиязычная**: paraphrase-multilingual-MiniLM-L12-v2 (130MB) — русский
- **Назначение**: Векторные эмбеддинги для семантического поиска
- **Авто-переключение**: По языку текста (EMBEDDING_LANGUAGE_DETECTION=true)

**Используется в**:
- ChromaDB индексации
- Семантическом поиске ингредиентов
- Матчинге INCI названий

#### 4.3.4 Tesseract OCR (Local, FREE)

**@/backend/ocr/**:
- **Языки**: Английский + Русский (tesseract-ocr-rus)
- **Назначение**: Распознавание текста с фото составов
- **Альтернатива**: EasyOCR (настраивается OCR_APPROACH)

### 4.4 Модели данных (SQLAlchemy)

**@/backend/models/models.py** — Основные ORM модели:

```python
# Ингредиенты
Ingredient          # Таблица ингредиентов
IngredientAlias     # Альтернативные названия
IngredientFunction  # Функции ингредиента
IngredientSkinBenefit # Польза для типов кожи
IngredientInteraction # Взаимодействия ингредиентов

# Пользователи
User                # Пользователи
UserProfile         # Профиль (тип кожи, проблемы)
UserSession         # Сессии JWT

# Продукты и анализ
CosmeticProduct     # Продукты в косметичке
Analysis            # Анализы составов
AnalysisHistory     # История анализов

# Прогресс
ProgressEntry       # Записи прогресса кожи
ProgressPhoto       # Фото прогресса

# Справочники
ProductType         # Типы продуктов (Cleanser, Toner, etc.)
ScoringWeight       # Веса скоринга
```

### 4.5 Парсер INCI составов

**@/backend/parser/**:
- `inci_parser.py` — Главный парсер
- `inci_normalizer.py` — Нормализация названий
- `ingredient_splitter.py` — Разделение состава
- `concentration_extractor.py` — Извлечение концентраций
- `position_analyzer.py` — Анализ позиции ингредиента
- `text_cleaner.py` — Очистка текста

### 4.6 Скоринг система

**@/backend/scoring/**:
- `scoring_engine.py` — Главный движок скоринга
- `safety_scorer.py` — Оценка безопасности
- `efficacy_scorer.py` — Оценка эффективности
- `quality_scorer.py` — Оценка качества формулы
- `synergy_scorer.py` — Оценка синергии
- `personalization_scorer.py` — Персонализация
- `product_intent_scorer.py` — Соответствие типу продукта

### 4.7 Админ-панель backend

**@/backend/api/routes/admin_panel.py** — REST API для админки:

| Endpoint | Метод | Назначение |
|----------|-------|------------|
| /login | POST | Аутентификация (пароль + TOTP) |
| /stats | GET | Статистика системы |
| /users | GET | Список пользователей (пагинация, фильтры) |
| /users/{id} | GET | Детали пользователя |
| /users/{id}/premium | POST | Grant/revoke premium |
| /users/{id}/block | POST | Block/unblock пользователя |
| /audit-logs | GET | Логи действий админа |
| /health | GET | Health check |

**@/backend/admin/** — Модули админки:
- `auth.py` — JWT аутентификация для админов
- `audit.py` — Audit logging
- `dashboard.py` — Статистика
- `security.py` — IP whitelist middleware

---

## 5. Admin Panel (Frontend)

**@/admin-frontend/** — Отдельное React приложение для администраторов.

### 5.1 Структура

```
admin-frontend/src/
├── App.tsx              # Роутинг
├── main.tsx             # Точка входа
├── contexts/
│   └── AuthContext.tsx  # Auth state (JWT)
├── components/
│   ├── Layout.tsx       # Layout с навигацией
│   ├── Login.tsx        # Форма входа (пароль + TOTP)
│   ├── Dashboard.tsx    # Статистика
│   ├── UsersTable.tsx   # Таблица пользователей
│   ├── UserDetail.tsx   # Детали пользователя
│   └── AuditLog.tsx     # Логи аудита
├── services/
│   └── api.ts           # API клиент
└── types/
    └── index.ts         # TypeScript типы
```

### 5.2 Аутентификация админа

- Двухфакторная: пароль (bcrypt hash) + TOTP (Google Authenticator)
- JWT токен после входа
- IP whitelist для /admin-panel/*

### 5.3 Управление подпиской — РУЧНОЕ УПРАВЛЕНИЕ (КЛЮЧЕВАЯ ФИЧА)

**⚠️ ВАЖНО**: Это основной способ ручного управления Premium. Администратор может включить/отключить Premium ЛЮБОМУ пользователю вручную, без автоматических платежей.

#### Сценарий ручной оплаты

```
1. Пользователь пишет админу в Telegram/WhatsApp
2. Оплачивает вручную (перевод, крипта, наличные)
3. Амин заходит в Admin Panel
4. Находит пользователя по email
5. Нажимает "Grant Premium"
6. Выбирает срок (7/30/90/365 дней)
7. Указывает причину "Оплата через перевод"
8. Premium активируется мгновенно
```

#### API endpoint

```http
POST /api/v1/admin-panel/users/{user_id}/premium
Authorization: Bearer {admin_jwt}
{
  "action": "grant",
  "duration_days": 30,
  "reason": "Оплата через перевод"
}
```

#### UI выдачи Premium

**PremiumModal.tsx** (`@/admin-frontend/src/components/PremiumModal.tsx`):
- **Duration**: 7, 30, 90, 365 дней
- **Reason**: Текстовое поле для причины
- **Кнопка**: "Grant Premium" (желтая)

#### Что происходит при выдаче

```python
# 1. Обновление PostgreSQL
user.is_premium = True
user.premium_starts_at = now
user.premium_ends_at = now + timedelta(days=30)
user.premium_source = "admin"  # Источник = ручная выдача
user.premium_granted_by = admin_jti

# 2. Обновление Redis (мгновенно)
redis.set(f"user_tier:{user_id}", "premium")

# 3. Audit log
log_admin_action(
    action="premium_grant",
    target_user_id=user_id,
    reason="Оплата через перевод"
)
```

---

### 5.4 Безопасность — ТОЛЬКО ЛОКАЛЬНЫЙ ДОСТУП

**⚠️ КРИТИЧНО**: Admin Panel доступна только с localhost (127.0.0.1).

#### IP Whitelist

**`@/backend/admin/security.py`**:
```python
ALLOWED_NETWORKS = [
    ipaddress.ip_network("127.0.0.1/32"),
    ipaddress.ip_network("::1/128"),
]
# Любой запрос НЕ с localhost → 403 Forbidden
```

#### Двухфакторная аутентификация

```
Вход в Admin Panel:
1. Пароль (bcrypt hash)
2. TOTP код из Google Authenticator
3. JWT токен (2 часа)
```

#### Доступ к Admin Panel на VPS

**Метод 1: SSH Tunnel (рекомендуется)**
```bash
# На локальном компьютере:
ssh -L 5174:localhost:5174 ubuntu@YOUR_ORACLE_IP

# Открыть браузер → http://localhost:5174
```

**Метод 2: Прямой доступ на сервере**
```bash
ssh ubuntu@YOUR_ORACLE_IP
links2 http://localhost:5174
```

#### Нужно ли деплоить Admin Panel?

**Да**, деплоить нужно. Dockerfile.nginx собирает Admin Panel в образ:
- Порт 5174 доступен только на localhost сервера
- Через SSH tunnel можно получить доступ удаленно
- Безопасность: IP whitelist + 2FA

---

### 5.5 Audit Log — журнал действий

**`@/backend/admin/audit.py`**:
- Записывает ВСЕ действия админа
- premium_grant, premium_revoke, user_block, user_unblock
- Сохраняет причину (reason), IP, user agent
- Таблица в UI: `/audit`

---

### 5.6 Возможности Admin Panel

| Функция | Описание |
|---------|----------|
| **Dashboard** | Статистика: пользователи, анализы, система |
| **Users Table** | Список с фильтрами (Premium, Blocked, поиск) |
| **User Detail** | Карточка пользователя с полной информацией |
| **Grant Premium** | Ручная выдача на 7/30/90/365 дней |
| **Revoke Premium** | Отзыв Premium с указанием причины |
| **Block User** | Блокировка с причиной |
| **Unblock User** | Разблокировка |
| **Audit Log** | История всех действий админа |

---

## 6. Docker инфраструктура

### 6.1 Dockerfile

| Файл | Назначение |
|------|------------|
| Dockerfile.backend | Python FastAPI + Tesseract OCR |
| Dockerfile.frontend | Node.js продакшен сервер |
| Dockerfile.nginx | Мульти-стейдж: PWA + Admin Panel + Nginx |

### 6.2 Docker Compose

**docker-compose.yml** (Development):
- nginx (порт 80, 5174)
- backend (порт 8000 внутри)
- postgres:16-alpine
- redis:7-alpine
- rabbitmq:3.13-management
- celery worker
- prometheus + grafana (localhost only)
- certbot (профиль ssl)

**docker-compose.prod.yml** (Production overrides):
- Добавляет ollama сервис (локальная LLM)
- Ресурсные лимиты (memory, CPU)
- Логирование с ротацией
- Порт 443 для HTTPS
- ENVIRONMENT=production

### 6.3 Nginx конфигурация

**@/docker/nginx/nginx.conf**:
- Rate limiting zones (api:60r/m, ai:20r/m, auth:10r/m)
- Gzip compression
- Security headers
- Upload limit 15MB
- Proxy timeouts для OCR/AI

---

## 7. Базы данных

### 7.1 PostgreSQL

- **База**: inci_db (настраивается POSTGRES_DB)
- **Пользователь**: postgres (настраивается POSTGRES_USER)
- **Миграции**: Alembic (@/backend/alembic/)

**Инициализация**:
```bash
# При первом запуске БД инициализируется из:
@/docker/postgres/init.sql

# Применить миграции:
make migrate
# или:
docker compose exec backend python -m alembic upgrade head
```

### 7.2 Redis

**Ключи и назначение**:
- `login_attempts:{identifier}` — Подсчёт неудачных входов
- `user_tier:{user_id}` — Кэш premium статуса
- `groq:usage:{index}` — Счётчики Groq API
- `groq:current_key` — Текущий активный ключ
- `spirit:cache:*` — Кэш Spirit AI ответов

**Конфигурация**:
- Пароль: REDIS_PASSWORD (requirepass)
- Max memory: 256mb (dev), 512mb (prod)
- Eviction policy: allkeys-lru
- Persistence: AOF (appendonly yes)
- Снапшоты: каждые 60 сек при 1+ изменении

### 7.3 ChromaDB (Векторная база данных)

**Назначение**: Семантический поиск ингредиентов, матчинг INCI названий по сходству

**Конфигурация**:
```yaml
# Путь хранения
CHROMA_PATH=./chroma_db

# Docker volume
volumes:
  - chroma_data:/app/chroma_db

# Коллекция
name: "ingredients"
metadata: {"hnsw:space": "cosine"}  # Cosine similarity
```

**Структура данных**:
- **Documents**: INCI названия ингредиентов
- **Embeddings**: Векторные представления (384-768 dimensions)
- **Metadatas**: 
  - `ingredient_id` — ID в PostgreSQL
  - `functions` — Функции ингредиента
  - `safety_score` — Оценка безопасности
  - `aliases` — Альтернативные названия

**Клиент** (`@/backend/vector_db/chroma_client.py`):
```python
from backend.vector_db.chroma_client import get_chroma_client, get_ingredients_collection

client = get_chroma_client()  # PersistentClient
collection = get_ingredients_collection()  # Cosine space

# Поиск
results = collection.query(
    query_embeddings=[embedding],
    n_results=5,
    where={"safety_score": {"$gte": 7}}
)
```

**Эмбеддинги** (`@/backend/vector_db/embedding_generator.py`):
- **Модели**: SentenceTransformers (локальные, бесплатные)
- **Основная**: all-MiniLM-L6-v2 (80MB, 384 dim) — для INCI названий
- **Мультиязычная**: paraphrase-multilingual-MiniLM-L12-v2 (130MB, 384 dim) — для русского
- **Авто-определение языка**: Русский > 30% кириллицы → multilingual модель

**Индексация** (`@/backend/vector_db/index_ingredients.py`):
```bash
# Переиндексировать все ингредиенты
make chroma-reindex

# Ручной запуск
docker compose exec backend python -m backend.vector_db.index_ingredients
```

**Управление**:
```bash
make chroma-stats      # Статистика коллекции
make chroma-wipe       # Очистка (осторожно!)
```

---

## 8. Тестирование

### 8.1 E2E тесты (Playwright)

**@/e2e/**:
- `critical-path-1-analysis.spec.ts` — Анализ состава
- `critical-path-2-history.spec.ts` — История
- `critical-path-3-auth.spec.ts` — Авторизация

### 8.2 Backend тесты

**@/backend/tests/**:
- Юнит-тесты
- Интеграционные тесты
- Тесты API

---

## 9. Окружение (.env)

### 9.1 Обязательные переменные

```bash
# Безопасность (минимум 32 символа)
JWT_SECRET_KEY=
ENCRYPTION_KEY=
DATA_HASH_SALT=

# PostgreSQL
POSTGRES_PASSWORD=
DATABASE_URL=

# Redis
REDIS_PASSWORD=
REDIS_URL=

# RabbitMQ
RABBITMQ_PASSWORD=

# Groq API (один или несколько через запятую)
GROQ_API_KEYS=gsk_...,gsk_...

# Admin Panel
ADMIN_PANEL_PASSWORD_HASH=
ADMIN_PANEL_TOTP_SECRET=
ADMIN_API_KEY=

# Мониторинг
PROMETHEUS_PASSWORD=
GRAFANA_ADMIN_PASSWORD=
```

### 9.2 Опциональные переменные

```bash
# Telegram (для платежей)
TELEGRAM_BOT_TOKEN=
TELEGRAM_PAYMENT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=

# OCR (Windows)
TESSERACT_PATH=C:\Program Files\Tesseract-OCR\tesseract.exe

# Ollama (для production)
OLLAMA_URL=http://ollama:11434
OLLAMA_MODEL=llama3.1
```

---

## 10. Развёртывание на Oracle VPS

### 10.1 Требования к серверу

| Ресурс | Минимум | Рекомендуется |
|--------|---------|---------------|
| RAM | 8GB | 16GB |
| CPU | 4 cores | 8 cores |
| Disk | 50GB | 100GB |
| OS | Ubuntu 22.04/24.04 LTS | Ubuntu 24.04 LTS |

**Почему 8GB RAM**: Ollama + llama3.1 требует ~5GB RAM для работы. Остальное — для PostgreSQL, Redis, backend.

### 10.2 Настройка Oracle Cloud Infrastructure

**Шаг 1: Создать VCN (Virtual Cloud Network)**
```
1. Oracle Cloud Console → Networking → Virtual Cloud Networks
2. Create VCN
   - Name: inci-analyzer-vcn
   - CIDR: 10.0.0.0/16
   - Create public subnet: 10.0.0.0/24
```

**Шаг 2: Настроить Security List (файрвол)**
```
Navigation: Networking → Virtual Cloud Networks → inci-analyzer-vcn → Public Subnet → Security List

Ingress Rules (входящие):
┌────────────┬──────────┬───────────┬─────────────┬──────────────┐
│ Stateless  │ Source   │ IP Protocol│ Source Port │ Destination  │
├────────────┼──────────┼───────────┼─────────────┼──────────────┤
│ No         │ 0.0.0.0/0│ TCP       │ All         │ 22 (SSH)     │
│ No         │ 0.0.0.0/0│ TCP       │ All         │ 80 (HTTP)    │
│ No         │ 0.0.0.0/0│ TCP       │ All         │ 443 (HTTPS)  │
└────────────┴──────────┴───────────┴─────────────┴──────────────┘

Egress Rules (исходящие):
┌────────────┬──────────┬───────────┬─────────────┬──────────────┐
│ Stateless  │ Dest     │ IP Protocol│ Source Port │ Destination │
├────────────┼──────────┼───────────┼─────────────┼──────────────┤
│ No         │ 0.0.0.0/0│ TCP       │ All         │ All          │
│ No         │ 0.0.0.0/0│ UDP       │ All         │ All          │
└────────────┴──────────┴───────────┴─────────────┴──────────────┘
```

**Шаг 3: Настроить Internet Gateway**
```
Navigation: Networking → Internet Gateways
1. Create Internet Gateway
   - Name: inci-analyzer-igw
2. Route Table → Add Rule
   - Destination: 0.0.0.0/0
   - Target: Internet Gateway (inci-analyzer-igw)
```

**Шаг 4: Создать Compute Instance**
```
Navigation: Compute → Instances → Create Instance

Configuration:
- Name: inci-analyzer-server
- Image: Ubuntu 24.04 (Canonical)
- Shape: VM.Standard.A1.Flex (ARM) или VM.Standard.E4.Flex (x86)
- OCPU: 4
- Memory: 8GB
- Boot Volume: 100GB

Network:
- VCN: inci-analyzer-vcn
- Subnet: Public Subnet
- Assign public IP: Yes

SSH Keys:
- Generate new key pair или Upload public key
- Скачать приватный ключ (.key файл)
```

**Шаг 5: Настроить DNS (домен)**
```bash
# На вашем DNS провайдере создать A-запись:
Type: A
Name: @ (или yourdomain.com)
Value: YOUR_ORACLE_INSTANCE_PUBLIC_IP
TTL: 3600

# Дополнительно CNAME для www:
Type: CNAME
Name: www
Value: yourdomain.com
TTL: 3600
```

### 10.3 Подключение к серверу

```bash
# Установить права на ключ
chmod 600 ~/path/to/private-key.key

# Подключиться
ssh -i ~/path/to/private-key.key ubuntu@YOUR_ORACLE_IP

# Или если используете SSH config (~/.ssh/config):
# Host inci-analyzer
#     HostName YOUR_ORACLE_IP
#     User ubuntu
#     IdentityFile ~/.ssh/oracle-key.key
#
# ssh inci-analyzer
```

### 10.4 Пошаговое развёртывание

1. **Установить Docker и Docker Compose**
```bash
curl -fsSL https://get.docker.com -o get-docker.sh
sh get-docker.sh
sudo usermod -aG docker $USER
```

2. **Клонировать репозиторий**
```bash
git clone <repo-url>
cd inci-analyzer
```

3. **Создать .env файл**
```bash
cp .env.example .env
# Отредактировать все обязательные переменные
```

4. **Запустить production**
```bash
make prod-up
# или:
docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d
```

5. **Применить миграции**
```bash
make prod-migrate
```

6. **Настроить SSL**
```bash
make ssl-init DOMAIN=yourdomain.com
```

### 10.5 Бесплатная локальная AI-модель

Ollama запускается автоматически в production:
- Модель: llama3.1 (4.7GB)
- Полностью бесплатная
- Без rate limits
- Основная модель для Spirit AI
- Groq используется как fallback

---

## 11. CI/CD и GitHub

### 11.1 GitHub Actions

**@/.github/workflows/** (предполагаемое расположение):
- Тесты при PR
- Сборка Docker образов
- Деплой на VPS

### 11.2 GitHub Secrets

Необходимо добавить в GitHub Secrets:
- `SSH_PRIVATE_KEY` — Для деплоя
- `VPS_HOST`, `VPS_USER` — Данные сервера
- Все переменные из .env для production

---

## 12. Makefile команды

### 12.1 Основные

```bash
make up              # Запустить development
make down            # Остановить
make build           # Пересобрать
make logs s=backend  # Логи сервиса
make migrate         # Применить миграции
```

### 12.2 Production

```bash
make prod-up         # Запустить production
make prod-down       # Остановить production
make prod-migrate    # Миграции в production
make prod-logs       # Логи production
```

### 12.3 AI/Data

```bash
make chroma-reindex              # Переиндексировать ChromaDB
make data-enrich-llm             # Обогатить данные через LLM
make update-embeddings           # Обновить эмбеддинги
make telegram-webhook            # Настроить Telegram webhook
```

### 12.4 Тестирование

```bash
make test-e2e          # E2E тесты
make test-unit         # Юнит тесты
make test-coverage     # Покрытие кода
```

### 12.5 Безопасность

```bash
make admin-setup       # Настроить админа
make prometheus-auth   # Настроить Prometheus auth
```

---

## 13. Ключевые файлы для работы AI-агента

### 13.1 При добавлении новых экранов

- `@/src/App.tsx` — Добавить роут
- `@/src/screens/` — Создать экран
- `@/src/components/layout/BottomTabs.tsx` — Обновить табы (если нужно)

### 13.2 При изменении API

- `@/backend/api/routes/` — Добавить/изменить роутер
- `@/backend/api/models/` — Pydantic модели
- `@/src/services/apiClient.ts` — Обновить frontend API

### 13.3 При изменении AI-логики

- `@/backend/core/ollama_client.py` — Ollama клиент
- `@/backend/core/groq_manager.py` — Groq ротация
- `@/backend/api/routes/spirit.py` — Spirit AI endpoint
- `@/backend/api/routes/analyze.py` — Анализ составов

### 13.4 При изменении моделей данных

- `@/backend/models/models.py` — SQLAlchemy модели
- `@/backend/alembic/` — Миграции
- `@/src/types.ts` — TypeScript типы

### 13.5 При изменении админки

- `@/backend/api/routes/admin_panel.py` — Backend API
- `@/admin-frontend/src/components/` — Frontend компоненты
- `@/admin-frontend/src/App.tsx` — Роуты админки

---

## 14. Подписка и платежи

| Tesseract OCR | Локальная | Бесплатно | Распознавание фото |

**Важно**: В production на Oracle VPS основной AI — это **Ollama (llama3.1)**, которая полностью бесплатная и локальная.

---

## 16. Безопасность

### 16.1 Реализованные меры

- JWT с access/refresh токенами
- HttpOnly cookies для refresh
- Rate limiting (Redis-backed)
- CSRF protection
- Security headers (HSTS, CSP, etc.)
- Input validation (Pydantic)
- Password hashing (bcrypt)
- 2FA для админки (TOTP)
- IP whitelist для /admin-panel
- Audit logging всех действий админа
- SQL injection protection (SQLAlchemy)
- XSS protection (React escaping)

### 16.2 Переменные для безопасности

Все секреты должны быть ≥32 символов:
- JWT_SECRET_KEY
- ENCRYPTION_KEY
- DATA_HASH_SALT
- ADMIN_API_KEY

---

## 17. Мониторинг

### 17.1 Prometheus

- Endpoint: /metrics (basic auth)
- Порт: 9090 (localhost only)
- Собирает метрики FastAPI

### 17.2 Grafana

- URL: http://localhost:3001
- Дашборды для визуализации метрик

### 17.3 Health Checks

- /health — Базовый статус
- /health/ready — Проверка всех зависимостей (PostgreSQL, Redis, ChromaDB)

---

## 18. Работа с TestReact (Playwright E2E)

### 18.1 Запуск тестов

```bash
# Установить Playwright
npm install
npx playwright install

# Запустить E2E тесты
npm run test:e2e

# С открытием браузера
npm run test:e2e:ui
```

### 18.2 Структура E2E тестов

**@/e2e/critical-path-*.spec.ts**:
- Критические пути пользователя
- Анализ состава
- История
- Авторизация

### 18.3 Конфигурация

**@/playwright.config.ts**:
- Базовый URL: http://localhost:3000
- Два проекта: chromium (desktop), Mobile Chrome

---

## 19. Первичная загрузка данных (Seed)

### 19.1 Автоматический seed при старте backend

**`@/backend/main.py`** (lifespan) автоматически создаёт при первом запуске:

**Product Types** (11 типов продуктов):
```python
Cleanser       # face_care, rinse-off
Toner          # face_care
Serum          # face_care
Moisturizer    # face_care
Sunscreen      # face_care
Mask           # face_care, rinse-off
Exfoliant      # face_care, rinse-off
Shampoo        # hair_care, rinse-off
Conditioner    # hair_care, rinse-off
Hair Treatment # hair_care
Other          # body_care
```

**Scoring Weights** — веса скоринга для каждого типа продукта:
- `safety_weight` — важность безопасности
- `efficacy_weight` — важность эффективности
- `quality_weight` — важность качества формулы
- `synergy_weight` — множитель синергии

### 19.2 Индексация ингредиентов в ChromaDB

```bash
# Переиндексировать все ингредиенты из PostgreSQL в ChromaDB
make chroma-reindex

# Что делает:
# 1. Загружает все ингредиенты из PostgreSQL
# 2. Генерирует эмбеддинги через SentenceTransformers
# 3. Сохраняет в ChromaDB коллекцию "ingredients"

# Ручной запуск Python скрипта:
docker compose exec backend python -m backend.vector_db.index_ingredients
```

### 19.3 Импорт данных из внешних источников

**Скрипты в `@/backend/scripts/`**:

```bash
# Загрузить данные из COSING (EU cosmetic database)
make data-ingest-cosing
# Источник: Европейская база косметических ингредиентов

# Загрузить данные из EWG (Environmental Working Group)
make data-ingest-ewg
# Источник: Рейтинги безопасности EWG

# Загрузить данные из OBF (Other sources)
make data-ingest-obf

# Обогатить данные через LLM (Ollama)
make data-enrich-llm
# Добавляет описания, функции, benefits через AI

# Сгенерировать взаимодействия ингредиентов
make data-generate-interactions
# Создаёт synergy/conflict пары

# Полная загрузка всех источников
make data-ingest-all
```

### 19.4 Порядок первичной настройки нового сервера

```bash
# 1. Запустить инфраструктуру
make prod-up

# 2. Применить миграции БД
make prod-migrate

# 3. Дождаться автоматического seed (ProductTypes, ScoringWeights)
# Проверить в логах:
make prod-logs | grep "Seeded"

# 4. Индексировать ChromaDB (если есть данные ингредиентов)
make chroma-reindex

# 5. Проверить health
make health

# 6. Настроить SSL
make ssl-init DOMAIN=yourdomain.com
```

---

## 20. Чеклист для нового AI-агента

При работе с этим проектом:

- [ ] Изучить структуру директорий
- [ ] Проверить .env.example на все переменные
- [ ] Изучить существующие роутеры в backend/api/routes/
- [ ] Проверить модели данных в backend/models/models.py
- [ ] Убедиться что изменения покрыты тестами
- [ ] Проверить Docker compose конфигурацию
- [ ] Для новых AI-фич — использовать OllamaManager или GroqManager
- [ ] Для админки — обновить backend/admin/ и admin-frontend/
- [ ] При изменении БД — создать миграцию Alembic
- [ ] Обновить TypeScript типы в src/types.ts

---

## 22. Все сервисы и интеграции проекта

### 22.1 Сводная таблица всех сервисов

| Сервис | Статус | Тип | Назначение | API Key |
|--------|--------|-----|------------|---------|
| **PostgreSQL** | ✅ Работает | Database | Основная БД | Нет |
| **Redis** | ✅ Работает | Cache | Кэш, rate-limiting | Нет |
| **ChromaDB** | ✅ Работает | Vector DB | Семантический поиск | Нет |
| **RabbitMQ** | ✅ Работает | Broker | Celery очереди | Нет |
| **Ollama** | ✅ Docker | Local AI | Spirit AI (основная) | Нет |
| **Tesseract OCR** | ✅ Встроен | Local OCR | Распознавание фото | Нет |
| **SentenceTransformers** | ✅ Встроен | Local ML | Эмбеддинги | Нет |
| **EasyOCR** | ✅ Опционально | Local OCR | Альтернатива Tesseract | Нет |
| **OpenBeautyFacts** | ✅ Встроен | External API | База штрих-кодов | Нет |
| **Prometheus** | ✅ Встроен | Monitoring | Метрики | Нет |
| **Grafana** | ✅ Встроен | Monitoring | Визуализация | Нет |
| **Groq API** | ⚠️ Нужен ключ | Cloud AI | Spirit AI (fallback) | ✅ Да |
| **Telegram Bot** | ⚠️ Нужен ключ | External API | Платежи Premium | ✅ Да |
| **Telegram Payments** | ⚠️ Нужен ключ | External API | Обработка платежей | ✅ Да |
| **EWG Database** | ⚠️ Web scraping | External Data | Рейтинги безопасности | Нет |
| **INCIDecoder** | ⚠️ Web scraping | External Data | Описания ингредиентов | Нет |
| **CosIng EU** | ⚠️ CSV import | External Data | EU база ингредиентов | Нет |
| **PubMed** | ⚠️ API | External Data | Исследования | Опционально |
| **Paula's Choice** | ⚠️ Web scraping | External Data | Экспертные данные | Нет |
| **Let's Encrypt** | ⚠️ Нужен домен | External Service | SSL сертификаты | Нет |

### 22.2 Подробное описание каждого сервиса

#### ✅ Встроенные сервисы (не требуют настройки)

**PostgreSQL 16** — Основная база данных
- Docker: postgres:16-alpine
- Порт: 5432 (internal)
- Volume: postgres_data
- Настройка: Автоматическая через docker-compose

**Redis 7** — Кэш и сессии
- Docker: redis:7-alpine
- Порт: 6379 (internal)
- Использование: Rate limiting, кэш, сессии, Groq счётчики
- Настройка: Автоматическая с паролем

**ChromaDB** — Векторная база
- Локальная файловая система
- Коллекция: ingredients
- Модели: all-MiniLM-L6-v2, paraphrase-multilingual-MiniLM-L12-v2
- Настройка: Автоматическая

**RabbitMQ** — Message broker
- Docker: rabbitmq:3.13-management-alpine
- Порты: 5672 (broker), 15672 (UI, localhost only)
- Использование: Celery задачи
- Настройка: Автоматическая

**Ollama** — Локальная AI
- Docker: ollama/ollama:latest (только в production)
- Порт: 11434 (internal)
- Модель: llama3.1 (4.7GB)
- Требования: 5GB+ RAM, 4 CPU
- Настройка: Автоматическая (скачивает модель при первом запуске)

**Tesseract OCR** — Распознавание текста
- Встроен в backend Dockerfile
- Языки: Английский + Русский
- Настройка: OCR_APPROACH=tesseract (по умолчанию)

**SentenceTransformers** — Эмбеддинги
- Python библиотека
- Локальные модели (80MB + 130MB)
- Настройка: Автоматическая загрузка моделей

**OpenBeautyFacts** — База штрих-кодов
- External API: https://world.openbeautyfacts.org
- Использование: Поиск продуктов по barcode
- Кэш: 30 дней в PostgreSQL
- API Key: Не требуется

**Prometheus + Grafana** — Мониторинг
- Docker containers
- Порты: 9090, 3001 (localhost only)
- Настройка: Автоматическая с basic auth

#### ⚠️ Сервисы требующие API ключей

**Groq API** — Cloud AI fallback
- URL: https://console.groq.com/keys
- Модель: llama-3.1-8b-instant
- Rate limit: 30 req/min (free tier)
- Переменная: GROQ_API_KEYS (можно несколько через запятую)
- Статус: Опционально (рекомендуется для fallback)

**Telegram Bot** — Бот и платежи
- Получить: @BotFather в Telegram
- Токены:
  - TELEGRAM_BOT_TOKEN — для бота
  - TELEGRAM_PAYMENT_TOKEN — для платежей
  - TELEGRAM_WEBHOOK_SECRET — для безопасности
- Статус: Опционально (только для Premium подписок)

**Let's Encrypt** — SSL сертификаты
- Требует: Домен + DNS A-запись
- Команда: make ssl-init DOMAIN=yourdomain.com
- Статус: Обязательно для production

#### 🔄 Data Source Adapters

Эти адаптеры запускаются вручную для загрузки данных:

**EWG Adapter** — Рейтинги безопасности
- URL: https://www.ewg.org/skindeep/
- Метод: Web scraping
- Запуск: make data-ingest-ewg

**INCIDecoder Adapter** — Описания
- URL: https://incidecoder.com
- Метод: Web scraping
- Запуск: make data-ingest-incidecoder

**CosIng Adapter** — EU база
- URL: https://ec.europa.eu/growth/tools-databases/cosing/
- Метод: CSV import
- Запуск: make data-ingest-cosing

**PubMed Adapter** — Исследования
- URL: https://pubmed.ncbi.nlm.nih.gov
- Метод: NCBI API
- Запуск: Встроен в enrich_with_llm

**Paula's Choice Adapter** — Экспертные данные
- URL: https://www.paulaschoice.com
- Метод: Web scraping
- Запуск: Встроен в data-ingest-all

### 22.3 Data Source Manager

**Файл**: @/backend/data_sources/data_source_manager.py

Оркестратор внешних данных:
1. Проверка ChromaDB кэша
2. Параллельный запрос внешних API
3. Fallback к локальной БД
4. Кэширование результатов

```python
self.adapters = {
    "ewg": EWGAdapter(),
    "incidecoder": INCIDecoderAdapter(),
    "cosing": CosIngAdapter(),
    "pubmed": PubMedAdapter(),
    "paulas_choice": PaulasChoiceAdapter(),
}
```

### 22.4 Все API ключи и переменные

#### 🔴 Обязательные для production

| Переменная | Назначение | Мин. длина |
|------------|------------|------------|
| JWT_SECRET_KEY | Подпись JWT | 32 символа |
| ENCRYPTION_KEY | Шифрование PII | 32 символа |
| DATA_HASH_SALT | Хеширование | 32 символа |
| POSTGRES_PASSWORD | PostgreSQL | Любой |
| REDIS_PASSWORD | Redis | Любой |
| RABBITMQ_PASSWORD | RabbitMQ | Любой |
| PROMETHEUS_PASSWORD | Prometheus | Любой |
| GRAFANA_ADMIN_PASSWORD | Grafana | Любой |
| ADMIN_API_KEY | Admin API | Любой |
| ADMIN_PANEL_PASSWORD_HASH | Admin пароль | bcrypt hash |
| ADMIN_PANEL_TOTP_SECRET | Admin 2FA | Base32 |

#### 🟡 Опциональные (улучшают функциональность)

| Переменная | Сервис | Где получить |
|------------|--------|--------------|
| GROQ_API_KEYS | Groq AI | console.groq.com |
| TELEGRAM_BOT_TOKEN | Telegram | @BotFather |
| TELEGRAM_PAYMENT_TOKEN | Telegram Pay | @BotFather → Payments |
| TELEGRAM_WEBHOOK_SECRET | Telegram | Установить самому |
| TESSERACT_PATH | Tesseract (Win) | Установить Tesseract |

### 22.5 Порядок подключения для нового проекта

**Этап 1: Базовая инфраструктура**
```bash
# 1. Заполнить все обязательные переменные в .env
# 2. Запустить
cp .env.example .env
# редактировать .env
make prod-up
make prod-migrate
```

**Этап 2: AI сервисы**
```bash
# Ollama запустится автоматически
# Проверить:
curl http://localhost/api/v1/spirit/health

# Опционально добавить Groq:
# Добавить GROQ_API_KEYS в .env
make prod-restart s=backend
```

**Этап 3: Данные ингредиентов**
```bash
make data-ingest-cosing
make data-ingest-ewg
make chroma-reindex
make data-enrich-llm
```

**Этап 4: Платежи (опционально)**
```bash
# 1. Получить токены от @BotFather
# 2. Добавить в .env
# 3. Настроить webhook:
make telegram-webhook
```

**Этап 5: SSL и домен**
```bash
# Настроить DNS A-запись
make ssl-init DOMAIN=yourdomain.com
curl https://yourdomain.com/health
```

### 22.6 Troubleshooting сервисов

**Проверка всех сервисов:**
```bash
make health
```

**Ollama не работает:**
```bash
docker compose logs ollama -f
docker compose exec ollama curl http://localhost:11434/api/tags
```

**ChromaDB пустая:**
```bash
make chroma-reindex
make chroma-stats
```

**Groq не работает:**
```bash
# Проверить ключи
grep GROQ .env
# Проверить статус
curl http://localhost/api/v1/spirit/health | jq .groq
```

**Telegram webhook:**
```bash
make telegram-webhook-info
make telegram-webhook
```

---

## 23. Резюме для AI-агента

**INCI Analyzer** — комплексное PWA-приложение для анализа косметических составов.

### Архитектура
- **Frontend**: React 19 + Vite + TailwindCSS (PWA)
- **Backend**: FastAPI + PostgreSQL + Redis + ChromaDB
- **AI**: Ollama (primary, бесплатная) + Groq (fallback)
- **Admin**: React Admin Panel с 2FA
- **Deploy**: Docker Compose + Oracle VPS ready

### Ключевые особенности
1. **Бесплатная локальная AI**: Ollama llama3.1 на Oracle VPS (5GB RAM)
2. **17 интеграций**: От PostgreSQL до Telegram Payments
3. **Semantic search**: ChromaDB + SentenceTransformers
4. **Premium подписки**: Через Telegram или Admin Panel
5. **Полный мониторинг**: Prometheus + Grafana

### Абсолютные пути проекта
```
c:\Users\MSI-notebook\OneDrive\Рабочий стол\inci-analyzer-—-состав\
├── src/                    # Frontend
├── backend/                # FastAPI
├── admin-frontend/         # Admin Panel
├── docker/                 # Configs
├── e2e/                    # Playwright tests
└── chroma_db/              # Vector DB
```

### Быстрый старт для AI-агента
```bash
# 1. Изучить структуру
ls -la

# 2. Проверить переменные
cat .env.example

# 3. Запустить development
make up
make migrate

# 4. Проверить health
make health
```

---

*Документ создан для полного понимания проекта INCI Analyzer другим AI-агентом.*
*Все пути указаны абсолютно от корня файловой системы.*
*Последнее обновление: Май 2026*

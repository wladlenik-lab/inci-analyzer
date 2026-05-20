# INCI Analyzer

**PWA-приложение для анализа косметических составов.**

Работает полностью локально: сканируй состав, получай мгновенную оценку ингредиентов, собирай умную косметичку и отслеживай прогресс ухода. Никаких AI-подписок, никакой зависимости от облачных LLM.

---

## Архитектура (кратко)

| Слой | Технология | Роль |
|---|---|---|
| **Frontend** | Vite + React + Tailwind CSS | UI, локальный анализ, PWA |
| **База данных** | Supabase (PostgreSQL) | Пользователи, история, косметичка, прогресс |
| **Auth** | Supabase Auth | JWT, OAuth (Telegram, Email) |
| **Storage** | Supabase Storage | Фото составов |
| **Backend** | Python (FastAPI) — *минимальный* | Telegram webhooks, admin, прокси к Supabase |
| **Платежи** | Telegram Stars | Подписки Free / Pro / Premium |

**Что убрано и почему:**

- ❌ **Groq / Ollama / Gemini** — анализ составов перенесён на фронтенд (`localAnalysisService.ts`). Spirit-ассистент отвечает по правилам из локальной базы.
- ❌ **Tesseract OCR** — сканирование фото состава отключено. Ввод текста вручную или через буфер обмена.
- ❌ **ChromaDB / Embeddings** — векторный поиск не нужен при локальной базе ингредиентов.
- ❌ **Redis + RabbitMQ + Celery** — Supabase сам масштабируется, очереди не нужны.
- ❌ **Docker Compose** — разработка через `npm run dev` + Supabase CLI (или прямое облако).

---

## Быстрый старт

### 1. Клонирование и зависимости

```bash
git clone <repo>
cd inci-analyzer
npm install
```

### 2. Supabase

1. Создай проект на [supabase.com](https://supabase.com)
2. Скопируй `URL` и `anon key` из Settings → API
3. Создай таблицы (SQL Editor → New query):

```sql
-- Пользователи (связь с Supabase Auth)
create table public.profiles (
  id uuid references auth.users on delete primary key,
  display_name text,
  avatar_url text,
  skin_type text,
  concerns text[],
  language text default 'ru',
  theme text default 'system',
  haptics boolean default true,
  created_at timestamptz default now()
);

-- История анализов
create table public.history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  text text,
  category text,
  result jsonb,
  created_at timestamptz default now()
);

-- Косметичка
create table public.cosmetic_bag (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  name text,
  brand text,
  product_type text,
  time_of_day text,
  composition text,
  created_at timestamptz default now()
);

-- Прогресс ухода
create table public.progress (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  date date,
  morning jsonb,
  evening jsonb,
  notes text,
  created_at timestamptz default now()
);

-- Подписки
create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete cascade,
  tier text default 'free',
  expires_at timestamptz,
  created_at timestamptz default now()
);
```

4. Включи Row Level Security (RLS) и политики:

```sql
alter table public.profiles enable row level security;
alter table public.history enable row level security;
alter table public.cosmetic_bag enable row level security;
alter table public.progress enable row level security;
alter table public.subscriptions enable row level security;

create policy "Users can read own profile"
  on public.profiles for select using (auth.uid() = id);

create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);

create policy "Users can read own history"
  on public.history for select using (auth.uid() = user_id);

create policy "Users can insert own history"
  on public.history for insert with check (auth.uid() = user_id);

create policy "Users can read own bag"
  on public.cosmetic_bag for select using (auth.uid() = user_id);

create policy "Users can manage own bag"
  on public.cosmetic_bag for all using (auth.uid() = user_id);

create policy "Users can manage own progress"
  on public.progress for all using (auth.uid() = user_id);
```

### 3. Переменные окружения

```bash
cp .env.example .env
```

Заполни минимум:

```env
VITE_SUPABASE_URL=https://xxxx.supabase.co
VITE_SUPABASE_ANON_KEY=eyJ...

# Telegram Stars (опционально)
TELEGRAM_BOT_TOKEN=...
TELEGRAM_PAYMENT_TOKEN=...
TELEGRAM_WEBHOOK_SECRET=...
```

### 4. Запуск

```bash
npm run dev
```

Откроется на `http://localhost:5173`. Vite проксирует `/api` на `http://127.0.0.1:8000` (если backend запущен).

---

## Структура проекта

```
src/
  data/
    ingredientsDatabase.ts       # Локальная база 100+ ингредиентов
  screens/
    HomeScreen.tsx               # Главная — скан, категории, история
    InputScreen.tsx              # Ввод состава (ручной/буфер обмена)
    ResultScreen.tsx             # Результат анализа
    HistoryScreen.tsx            # История с фильтрами
    CosmeticBagScreen.tsx        # Умная косметичка (AM/PM)
    CosmeticBagResultScreen.tsx  # Анализ косметички
    ProfileScreen.tsx            # Профиль + подписки
    ProgressScreen.tsx           # Spirit чат + прогресс ухода
  services/
    apiClient.ts                 # HTTP-клиент: auth, history, cosmeticBag, progress, spirit
    localAnalysisService.ts      # Локальный анализ (без AI)
    offlineQueue.ts              # Очередь запросов при офлайн
  store/
    appStore.ts                  # Zustand: экраны, профиль, подписка, косметичка
  types.ts                       # Все TypeScript-типы
  index.css                      # CSS-переменные, тёмная тема
```

---

## Подписки

| Тариф | Анализов/мес | Косметичка | Spirit чат | Цена |
|---|---|---|---|---|
| **Free** | 10 | Да | Локальный | Бесплатно |
| **Pro** | Безлимит | Да | Локальный | 50 ⭐ / мес |
| **Premium** | Безлимит | Да + AI-советы | Приоритет | 100 ⭐ / мес |

Оплата через **Telegram Stars** — встроенная валюта Telegram. Не требует подключения банковских карт.

---

## Backend (Python FastAPI)

> **Backend больше не нужен для основного функционала.** Весь анализ и база данных работают на фронтенде и в Supabase.
>
> **Python-backend оставлен только для:**
> - Telegram webhook (приём платежей Stars)
> - Admin-функций (если нужны)
> - Дополнительной валидации / проксирования

Запуск (опционально):

```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

**Что удалено из backend:**
- `backend/llm/` — Groq, Ollama провайдеры
- `backend/ocr/` — Tesseract OCR
- `backend/vector_db/` — ChromaDB
- `backend/tasks/` — Celery задачи
- `backend/tessdata/` — языковые модели Tesseract

**Что оставлено:**
- `backend/api/routes/auth.py` — авторизация (можно мигрировать на Supabase Auth)
- `backend/api/routes/cosmetic_bag.py` — CRUD косметички
- `backend/api/routes/progress.py` — прогресс ухода
- `backend/api/routes/payments.py` — Telegram Stars webhook
- `backend/api/routes/spirit.py` — чат-эндпоинт (fallback на локальные ответы)
- `backend/api/routes/users.py` — управление пользователями

---

## Деплой

### Frontend (PWA)

Любой статический хостинг:

```bash
npm run build
# Загрузи содержимое dist/ на Netlify / Vercel / Cloudflare Pages / Telegram WebApp
```

### Supabase

Проект уже в облаке. Дополнительный деплой не требуется.

### Backend (опционально)

Если нужен Telegram webhook, задеплой на любой VPS / Railway / Render:

```bash
cd backend
pip install -r requirements.txt
# Установи переменные окружения из .env
uvicorn main:app --host 0.0.0.0 --port 8000
```

Или используй **Supabase Edge Functions** для webhook'ов и избавься от Python-backend полностью.

---

## Локальная разработка без Supabase (офлайн-режим)

В `appStore.ts` данные хранятся в `localStorage`. Если Supabase недоступен, приложение работает в офлайн-режиме:
- Анализ состава — локально
- История — в localStorage
- Косметичка — в localStorage
- Прогресс — в localStorage

При появлении сети данные синхронизируются через `offlineQueue.ts`.

---

## Технологический стек

- **Vite** — сборка
- **React 19** + **TypeScript** — UI
- **Tailwind CSS 4** — стили, CSS-переменные, тёмная тема
- **Zustand** — глобальное состояние
- **Supabase JS Client** — БД, Auth, Storage
- **Lucide React** — иконки
- **react-router-dom** — навигация
- **i18next** — локализация (ru/en)

---

## Лицензия

MIT

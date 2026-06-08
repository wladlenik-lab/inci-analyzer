# 📋 Руководство администратора Supabase — INCI Analyzer

## 🌐 Доступ к Dashboard

**URL:** https://supabase.com/dashboard/project/fhsnixrwztocrqugzjcx

**Проект:** inci-analyzer  
**Регион:** eu-north-1 (Стокгольм)  
**Статус:** ACTIVE_HEALTHY

---

## 📊 Структура базы данных

### Таблицы

| Таблица | Строк | RLS | Описание |
|---------|-------|-----|----------|
| **ingredients** | 551 | ✅ | Ингредиенты Tier 1 для лица и волос |
| **user_profiles** | 0 | ✅ | Профили пользователей с hair-полями (`curl_type` 2a–4c, см. миграцию ниже) |
| **admin_audit_log** | 0 | ✅ | Аудит всех изменений |

### Views (Представления)

| View | Описание |
|------|----------|
| `ingredient_stats_by_category` | Статистика по категориям |
| `tier1_quality_check` | Проверка качества Tier 1 данных |
| `user_profile_completeness` | Заполненность профилей |
| `mv_admin_dashboard_stats` | Кэшированная статистика дашборда |

---

## 🔐 Безопасность (RLS)

### Политики Ingredients

| Политика | Действие | Доступ |
|----------|----------|--------|
| `Anyone can view ingredients` | SELECT | Все |
| `Anonymous read tier 1` | SELECT | Анонимы (только tier 1) |
| `Only admin can modify ingredients` | INSERT/UPDATE/DELETE | Только admin |

### Политики User Profiles

| Политика | Действие | Доступ |
|----------|----------|--------|
| `Users view own profile` | SELECT | Свой профиль |
| `Users update own profile` | UPDATE | Свой профиль |

### Политики Admin Audit Log

| Политика | Действие | Доступ |
|----------|----------|--------|
| `Admin read audit log` | SELECT | Только admin |
| `Users can view own audit entries` | SELECT | Свои записи |

---

## 📈 Admin Functions (RPC)

### get_dashboard_stats()
Возвращает полную статистику для дашборда:
```json
{
  "total_ingredients": 551,
  "tier1_count": 551,
  "verified_count": 551,
  "hair_ingredients": 376,
  "face_ingredients": 175,
  "total_users": 0,
  "complete_profiles": 0,
  "recent_changes": 0
}
```

### get_ingredient_quality_report()
Отчёт о качестве данных по категориям:
```sql
SELECT * FROM get_ingredient_quality_report();
```

### get_recent_activity(days)
Активность за последние N дней:
```sql
SELECT get_recent_activity(7);
```

### refresh_admin_stats()
Обновить кэшированную статистику:
```sql
SELECT refresh_admin_stats();
```

### is_admin()
Проверка admin-прав:
```sql
SELECT is_admin(); -- true/false
```

---

## 🗂️ Storage Buckets (для создания)

Создать вручную в Dashboard:

### 1. `product-photos`
- **Публичный:** Нет
- **RLS:** Включён
- **Назначение:** Фото ингредиентов/продуктов
- **Ограничения:** 5MB, только images

### 2. `avatars`
- **Публичный:** Да
- **RLS:** Включён
- **Назначение:** Аватары пользователей
- **Ограничения:** 1MB, только images

---

## 🛠️ Готовые SQL для управления

### 📊 Быстрая статистика
```sql
-- Общая статистика
SELECT 
  (SELECT COUNT(*) FROM ingredients) as total_ingredients,
  (SELECT COUNT(*) FROM ingredients WHERE tier = 1) as tier1,
  (SELECT COUNT(*) FROM user_profiles) as users,
  (SELECT COUNT(*) FROM admin_audit_log WHERE performed_at > now() - interval '7 days') as changes_7d;

-- По источникам
SELECT source, COUNT(*) 
FROM ingredients 
GROUP BY source;
```

### 🔍 Поиск ингредиентов
```sql
-- Поиск по названию
SELECT name, category, rating, tier
FROM ingredients
WHERE name ILIKE '%niacinamide%'
ORDER BY tier, name;

-- Поиск по функциям
SELECT name, functions
FROM ingredients
WHERE functions && ARRAY['acne_treatment', 'brightening'];

-- Ингредиенты без hair-данных
SELECT name, category
FROM ingredients
WHERE tier = 1
  AND (hair_functions IS NULL OR array_length(hair_functions, 1) = 0);
```

### ✅ Проверка качества
```sql
-- Tier 1 с неполными данными
SELECT 
  name,
  functions IS NULL as missing_functions,
  skin_type_fit IS NULL as missing_skin_fit,
  description IS NULL as missing_description
FROM ingredients
WHERE tier = 1
  AND (functions IS NULL OR skin_type_fit IS NULL OR description IS NULL);

-- Проверка через view
SELECT * FROM tier1_quality_check
WHERE is_complete = false;
```

### 📋 Аудит изменений
```sql
-- Последние изменения
SELECT 
  performed_at,
  table_name,
  action,
  performed_by
FROM admin_audit_log
ORDER BY performed_at DESC
LIMIT 20;

-- Изменения по таблице
SELECT 
  action,
  COUNT(*) 
FROM admin_audit_log
WHERE performed_at > now() - interval '7 days'
GROUP BY action;
```

---

## 🔄 Регулярные задачи

### Еженедельно
- [ ] Проверить **Logs** → API → Нет ли ошибок 4xx/5xx
- [ ] Проверить **Performance** → Database → Нет ли медленных запросов
- [ ] Обновить кэш: `SELECT refresh_admin_stats();`

### Ежемесячно
- [ ] Проверить качество данных: `SELECT * FROM get_ingredient_quality_report();`
- [ ] Проверить неиспользуемые индексы в **Advisors**
- [ ] Review **Audit Log** на подозрительную активность

### При необходимости
- [ ] Очистить старый audit log (> 90 дней)
- [ ] Добавить новые ингредиенты через **Table Editor**
- [ ] Обновить RLS политики при новых требованиях

---

## 🚨 Типичные проблемы и решения

### Проблема: Пользователи не видят ингредиенты
**Решение:** Проверить RLS политики:
```sql
SELECT * FROM pg_policies WHERE tablename = 'ingredients';
```

### Проблема: Медленные запросы
**Решение:** Проверить Advisors → Performance, удалить неиспользуемые индексы

### Проблема: Нужно добавить 100+ ингредиентов
**Решение:** 
1. Подготовить JSON файл
2. Использовать импорт в **Table Editor**
3. Или использовать `bulkImport` через API

---

## 📝 Создание Admin-пользователя

Чтобы дать пользователю admin-права:

```sql
-- В Supabase Dashboard → SQL Editor
UPDATE auth.users
SET raw_user_meta_data = jsonb_set(
  COALESCE(raw_user_meta_data, '{}'),
  '{role}',
  '"admin"'
)
WHERE email = 'admin@example.com';
```

Или через **Authentication → Users** → Выбрать пользователя → Edit → Raw Metadata:
```json
{
  "role": "admin"
}
```

---

## 🗄️ Бэкап и восстановление

### Экспорт данных (через Dashboard)
1. **Database → Table Editor** → ingredients
2. Выбрать нужные строки (или все)
3. **Export** → CSV или JSON

### Экспорт через SQL:
```sql
-- Полный бэкап ingredients
SELECT row_to_json(i) 
FROM ingredients i;

-- Бэкап со структурой
COPY (SELECT * FROM ingredients) TO '/tmp/ingredients_backup.csv' WITH CSV HEADER;
```

### Supabase CLI (для локального бэкапа):
```bash
# Установить Supabase CLI
npx supabase login
npx supabase link --project-ref fhsnixrwztocrqugzjcx
npx supabase db dump > backup.sql
```

---

## 📞 Контакты и поддержка

- **Supabase Status:** https://status.supabase.com
- **Documentation:** https://supabase.com/docs
- **Support:** через Dashboard → Help

---

## H3: колонка `curl_type` в `user_profiles`

Если синхронизация профиля падает на поле `curl_type`, выполните в SQL Editor:

```sql
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS curl_type text;
```

Допустимые значения: `2a`, `2b`, `2c`, `3a`, `3b`, `3c`, `4a`, `4b`, `4c`.

---

## ✅ Чек-лист настройки завершён

- [x] **Таблицы:** ingredients, user_profiles, admin_audit_log
- [x] **RLS:** Включён на всех таблицах
- [x] **Политики:** Admin/пользователь разделение
- [x] **Индексы:** На всех ключевых полях
- [x] **Views:** Статистика и проверки качества
- [x] **Functions:** Admin RPC функции
- [x] **Триггеры:** Авто-обновление updated_at + аудит
- [x] **Storage Policies:** Готовы для buckets
- [x] **Кэш:** Materialized view для дашборда

---

**Готово к работе!** 🎉

Все необходимые инструменты для управления приложением настроены в Supabase Dashboard.

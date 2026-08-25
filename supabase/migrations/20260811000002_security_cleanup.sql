-- =============================================================================
-- INCI Analyzer — Migration 002: SECURITY & CLEANUP
-- =============================================================================
-- Версия: 2.0 (August 2026)
-- Применяется ПОСЛЕ 001_consolidated_schema.sql
-- =============================================================================
-- Что делает (по итогам аудита 11.08.2026):
--   C1: DROP legacy-таблиц, включая shared_analyses (дыра: анонимная запись
--       из интернета + хранение полных составов)
--   C3: CREATE error_logs — insert-only журнал крашей ErrorBoundary (PROD)
--   H3: BEFORE INSERT триггер принудительного сброса привилегий
--       (вектор эскалации: INSERT профиля с is_admin = true)
-- =============================================================================

-- =============================================================================
-- ЭТАП 1: УДАЛЕНИЕ LEGACY-ТАБЛИЦ
-- =============================================================================
-- shared_analyses: RLS разрешал анонимный INSERT (живая проба: 400 NOT NULL,
--   а не 401/403) → любой мог дампить произвольные данные с полными составами.
-- user_routines, user_analyses, admin_audit_log: не используются кодом
--   (косметичка и рутины живут в user_profiles.cosmetic_bag / routine_cards).
-- ВАЖНО: product_ratings НЕ трогаем — она формализуется в миграции 003.
-- =============================================================================
DROP TABLE IF EXISTS public.shared_analyses CASCADE;
DROP TABLE IF EXISTS public.user_routines CASCADE;
DROP TABLE IF EXISTS public.user_analyses CASCADE;
DROP TABLE IF EXISTS public.admin_audit_log CASCADE;
DROP TABLE IF EXISTS public.progress_entries CASCADE; -- на случай, если пережила 001

-- =============================================================================
-- ЭТАП 2: ERROR_LOGS (insert-only журнал крашей, ~0.5 KB на запись)
-- =============================================================================
-- Пишет ErrorBoundary из App.tsx в PROD (fire-and-forget).
-- Аноним может писать (краш мог произойти до/без логина), НО не читать:
-- нет SELECT/UPDATE/DELETE политик → чтение только через service_role.
-- Очистка записей старше 30 дней — pg_cron в миграции 003.
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.error_logs (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id         UUID REFERENCES auth.users(id) ON DELETE SET NULL
                  DEFAULT auth.uid(),
  message         TEXT NOT NULL,
  stack           TEXT,
  component_stack TEXT,
  url             TEXT,
  user_agent      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_error_logs_created_at ON public.error_logs (created_at);

ALTER TABLE public.error_logs ENABLE ROW LEVEL SECURITY;

-- Только INSERT. Умышленно НЕТ политик SELECT/UPDATE/DELETE.
DROP POLICY IF EXISTS "error_logs_insert_any" ON public.error_logs;
CREATE POLICY "error_logs_insert_any"
  ON public.error_logs FOR INSERT TO anon, authenticated
  WITH CHECK (true);

-- =============================================================================
-- ЭТАП 3: ЗАЩИТА ОТ ЭСКАЛАЦИИ ПРИВИЛЕГИЙ ЧЕРЕЗ INSERT
-- =============================================================================
-- 001-миграция блокирует только UPDATE (триггер block_privilege_escalation).
-- INSERT-политика user_profiles проверяет лишь auth.uid() = user_id, поэтому
-- новый пользователь мог вставить себе is_admin = true / is_premium = true.
-- Триггер ниже принудительно сбрасывает привилегии для клиентских ролей.
-- Не срабатывает для service_role / table owner (они не 'authenticated'),
-- поэтому handle_new_user() (SECURITY DEFINER) и админ-операции работают как прежде.
-- =============================================================================
CREATE OR REPLACE FUNCTION public.force_safe_privileges()
RETURNS TRIGGER AS $$
BEGIN
  NEW.is_admin := false;
  NEW.is_premium := false;
  NEW.subscription_tier := 'free';
  NEW.subscription_expiry := NULL;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS force_safe_privileges_insert ON public.user_profiles;
CREATE TRIGGER force_safe_privileges_insert
  BEFORE INSERT ON public.user_profiles
  FOR EACH ROW
  WHEN (pg_catalog.current_user() = 'authenticated'::name
        OR pg_catalog.current_user() LIKE 'authenticator%')
  EXECUTE FUNCTION public.force_safe_privileges();

-- =============================================================================
-- ЭТАП 4: ФИНАЛЬНАЯ ПРОВЕРКА
-- =============================================================================
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public'
      AND table_name IN ('shared_analyses','user_routines','user_analyses','admin_audit_log','progress_entries')
  ) THEN
    RAISE EXCEPTION 'Legacy tables still exist after migration 002';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'error_logs'
  ) THEN
    RAISE EXCEPTION 'error_logs table was not created';
  END IF;

  RAISE NOTICE '✅ Migration 002 applied: legacy tables dropped, error_logs created, INSERT privilege guard active';
END $$;

-- =============================================================================
-- ПОСТ-ПРИМЕНЕНИЕ: проверить RLS-пробой с anon-ключом:
--   INSERT в shared_analyses → ошибка (таблицы нет)
--   INSERT в error_logs      → 201 (разрешено by design)
--   SELECT из error_logs     → 403/пусто (нет политики чтения)
--   INSERT user_profiles c is_admin=true от authenticated → is_admin сбросится в false
-- =============================================================================

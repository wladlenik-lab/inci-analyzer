-- =============================================================================
-- INCI Analyzer — Migration 016: error_logs — ПРЕДЕЛ РАЗМЕРА И ЗАЩИТА ОТ ЗАСОРА
-- =============================================================================
-- Версия: 1.0 (15.10.2026)
-- Применяется ПОСЛЕ 20261015000000_admin_error_logs_and_stats.sql
-- =============================================================================
-- Зачем (пробег безопасности 15.10.2026, живые запросы к продакшн-проекту):
--   Политика "error_logs_insert_any" разрешает INSERT роли anon — это намеренно:
--   падение гостя тоже должно быть видно владельцу. Но предела ни на размер, ни
--   на частоту не было. Проверено и принято базой:
--     • одна строка с 50 000 символов в каждом из пяти полей → HTTP 201;
--     • 30 строк подряд анонимом → HTTP 201 ×30.
--   Итог: любой желающий без аккаунта мог раздуть таблицу и закрыть своими
--   строками обзор настоящих падений в новой вкладке «Ошибки» (админ читает
--   последние группы). Утечки данных нет (SELECT-политики по-прежнему нет),
--   привилегий это не даёт — это целостность и доступность.
--
--   CHECK держит предел для ЛЮБОГО источника (не только этого клиента);
--   src/lib/errorReport.ts усекает легитимный стек до отправки, чтобы настоящее
--   падение с длинным трейсом было усечённым, а не отклонённым базой.
-- =============================================================================

-- ─── 1. Чистим переростки, иначе ADD CONSTRAINT упадёт на существующих данных
DELETE FROM public.error_logs
 WHERE octet_length(message) > 2000
    OR octet_length(stack) > 4000
    OR octet_length(component_stack) > 2000
    OR octet_length(url) > 500
    OR octet_length(user_agent) > 300;

-- ─── 2. Пределы полей (числа совпадают с ERROR_FIELD_LIMITS в src/lib/errorReport.ts)
ALTER TABLE public.error_logs DROP CONSTRAINT IF EXISTS error_logs_message_not_empty;
ALTER TABLE public.error_logs ADD CONSTRAINT error_logs_message_not_empty
  CHECK (message IS NOT NULL AND length(btrim(message)) > 0);

ALTER TABLE public.error_logs DROP CONSTRAINT IF EXISTS error_logs_message_len;
ALTER TABLE public.error_logs ADD CONSTRAINT error_logs_message_len
  CHECK (octet_length(message) <= 2000);

ALTER TABLE public.error_logs DROP CONSTRAINT IF EXISTS error_logs_stack_len;
ALTER TABLE public.error_logs ADD CONSTRAINT error_logs_stack_len
  CHECK (stack IS NULL OR octet_length(stack) <= 4000);

ALTER TABLE public.error_logs DROP CONSTRAINT IF EXISTS error_logs_component_stack_len;
ALTER TABLE public.error_logs ADD CONSTRAINT error_logs_component_stack_len
  CHECK (component_stack IS NULL OR octet_length(component_stack) <= 2000);

ALTER TABLE public.error_logs DROP CONSTRAINT IF EXISTS error_logs_url_len;
ALTER TABLE public.error_logs ADD CONSTRAINT error_logs_url_len
  CHECK (url IS NULL OR octet_length(url) <= 500);

ALTER TABLE public.error_logs DROP CONSTRAINT IF EXISTS error_logs_user_agent_len;
ALTER TABLE public.error_logs ADD CONSTRAINT error_logs_user_agent_len
  CHECK (user_agent IS NULL OR octet_length(user_agent) <= 300);

-- ─── 3. Индекс под группировку в админке (RPC считает LEFT(message, 200))
-- Выражение в индексе обязано быть в двойных скобках: без них Postgres даёт
-- синтаксическую ошибку и миграция падает целиком.
CREATE INDEX IF NOT EXISTS idx_error_logs_message_fp
  ON public.error_logs ((LEFT(message, 200)), created_at DESC);

-- ─── 4. Право INSERT остаётся и у anon, но теперь с рамкой. Отдельно
--         убеждаемся, что чтения журнала снаружи нет ни у кого, кроме админа:
--         SELECT-политики на таблице быть не должно (чтение — только через
--         admin_list_error_logs, миграция 015).
DROP POLICY IF EXISTS "error_logs_select_any" ON public.error_logs;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_policies
     WHERE schemaname = 'public' AND tablename = 'error_logs'
       AND cmd IN ('SELECT', 'UPDATE', 'DELETE')
  ) THEN
    RAISE EXCEPTION 'error_logs must stay INSERT-only for clients (found a SELECT/UPDATE/DELETE policy)';
  END IF;
END $$;

-- =============================================================================
-- ПРОВЕРКА ПОСЛЕ ПРИМЕНЕНИЯ
-- =============================================================================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'error_logs_message_len'
  ) THEN
    RAISE EXCEPTION 'error_logs size constraints were not created';
  END IF;
  RAISE NOTICE '✅ Migration 016 applied: error_logs is size-bounded and stays INSERT-only';
END $$;

-- Анонимная строка на 50 000 символов после миграции обязана получить 413/22007
-- (invalid column size / check violation), а 30 коротких строк по-прежнему
-- записываются: лимит на размер, а не запрет журнала.

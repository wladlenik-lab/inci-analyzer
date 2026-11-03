import React from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';

interface RequireAuthProps {
  children: React.ReactNode;
  adminOnly?: boolean;
}

/**
 * Пуск под защиту маршрута.
 *
 * Прежняя версия решала по `isAuthenticated` сразу, при первом рендере. При
 * прямом заходе по ссылке или обновлении страницы (в том числе на /admin)
 * сессия Supabase к этому моменту ещё НЕ восстановлена — zustand возвращает
 * false, и человек улетал на /login, хотя был вошёл. E2E-путь 7 обходил это
 * pushState-навигацией внутри SPA и помечал поведение как продуктовый баг;
 * здесь баг закрыт: пока попытка восстановления не завершена (`authChecked`),
 * маршрут показывает ожидание, а не редирект.
 */
export function RequireAuth({ children, adminOnly = false }: RequireAuthProps) {
  const { isAuthenticated, account, authChecked, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const location = useLocation();

  if (!authChecked || (adminOnly && isAuthenticated && !account)) {
    return (
      <div className="bg-background flex flex-1 items-center justify-center">
        <div className="text-primary animate-pulse font-medium">{t('auth.checkingSession')}</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (adminOnly && !account?.isAdmin) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

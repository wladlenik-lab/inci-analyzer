import React, { useEffect, useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAppStore } from '../../store';
import { useShallow } from 'zustand/react/shallow';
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
 *
 * FE-03: ожидание account для adminOnly ограничено по времени — если загрузка
 * профиля упала и account так и не появился, экран не крутит спиннер вечно.
 */
export function RequireAuth({ children, adminOnly = false }: RequireAuthProps) {
  const { isAuthenticated, account, authChecked, profile } = useAppStore(
    useShallow((s) => ({
      isAuthenticated: s.isAuthenticated,
      account: s.account,
      authChecked: s.authChecked,
      profile: s.profile,
    })),
  );
  const { t } = useTranslation(profile.language);
  const location = useLocation();

  const waitingForAccount = adminOnly && isAuthenticated && !account;
  const [waitExpired, setWaitExpired] = useState(false);
  useEffect(() => {
    if (!waitingForAccount) {
      setWaitExpired(false);
      return;
    }
    const timer = setTimeout(() => setWaitExpired(true), 10000);
    return () => clearTimeout(timer);
  }, [waitingForAccount]);

  if (!authChecked || (waitingForAccount && !waitExpired)) {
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

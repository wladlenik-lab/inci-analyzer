import { useOnlineStatus } from "../../hooks";

/**
 * Thin top banner shown while the browser is offline (and a brief
 * confirmation when connectivity is restored).
 *
 * Respects iOS safe areas so it doesn't slide under the notch.
 */
export function OfflineBanner() {
  const { isOnline, wasOffline } = useOnlineStatus();

  if (isOnline && !wasOffline) return null;

  const isReconnected = isOnline && wasOffline;

  return (
    <div
      role="status"
      aria-live="polite"
      className={[
        "fixed top-0 inset-x-0 z-[100] text-center text-xs font-medium",
        "px-3 pb-1.5 transition-colors duration-300",
        isReconnected ? "bg-emerald-600 text-white" : "bg-amber-600 text-white",
      ].join(" ")}
      style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 6px)" }}
    >
      {isReconnected
        ? "Соединение восстановлено — синхронизация…"
        : "Нет сети — приложение работает в офлайн-режиме"}
    </div>
  );
}

import React from 'react';
import { useAppStore } from '../../store';
import { useShallow } from 'zustand/react/shallow';
import { Toast } from './Toast';

export function ToastContainer() {
  const { toasts, removeToast } = useAppStore(
    useShallow((s) => ({ toasts: s.toasts, removeToast: s.removeToast })),
  );

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-[calc(var(--tabbar-h)+14px)] z-[100] flex flex-col items-center gap-2 lg:inset-x-auto lg:right-6 lg:bottom-6 lg:w-full lg:max-w-md lg:items-end">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto w-full max-w-md">
          <Toast
            message={t.message}
            isVisible={true}
            onClose={() => removeToast(t.id)}
            duration={t.duration}
            type={t.type}
            action={t.action}
          />
        </div>
      ))}
    </div>
  );
}

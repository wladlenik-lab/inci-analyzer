import React from 'react';
import { useAppStore } from '../../store';
import { useShallow } from 'zustand/react/shallow';
import { Toast } from './Toast';

export function ToastContainer() {
  const { toasts, removeToast } = useAppStore(
    useShallow((s) => ({ toasts: s.toasts, removeToast: s.removeToast })),
  );

  return (
    <div className="pointer-events-none fixed right-4 bottom-24 left-4 z-[100] flex flex-col items-center gap-2">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto w-full">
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

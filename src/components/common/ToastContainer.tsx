import React from 'react';
import { useAppStore } from '../../store/appStore';
import { Toast } from './Toast';

export function ToastContainer() {
  const { toasts, removeToast } = useAppStore();

  return (
    <div className="fixed bottom-24 left-4 right-4 z-[100] pointer-events-none flex flex-col gap-2 items-center">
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
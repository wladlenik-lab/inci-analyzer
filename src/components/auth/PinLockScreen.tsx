import { useState } from "react";
import { normalizePin, hashPin } from "./pin";

interface PinLockScreenProps {
  pinHash: string;
  onUnlocked: () => void;
}

export function PinLockScreen({ pinHash, onUnlocked }: PinLockScreenProps) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  const onChangePin = (value: string) => {
    setError("");
    setPin(normalizePin(value));
  };

  const onSubmit = async () => {
    if (pin.length !== 4) {
      setError("Введите 4 цифры");
      return;
    }

    const pinDigest = await hashPin(pin);
    if (pinDigest === pinHash) {
      onUnlocked();
      return;
    }

    setError("Неверный PIN-код");
    setPin("");
  };

  return (
    <div className="fixed inset-0 z-80 bg-background/95 backdrop-blur-sm flex items-center justify-center px-6">
      <div className="w-full max-w-sm bg-surface border border-border-main rounded-2xl p-5 shadow-lg">
        <h2 className="font-serif font-bold text-[24px] text-text-primary text-center mb-1">
          Защита приложения
        </h2>
        <p className="font-sans text-[13px] text-text-secondary text-center mb-4">
          Введите PIN-код для доступа
        </p>

        <input
          value={pin}
          onChange={(e) => onChangePin(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              void onSubmit();
            }
          }}
          type="password"
          inputMode="numeric"
          maxLength={4}
          placeholder="••••"
          className="w-full h-12 rounded-xl border border-border-main bg-background text-center text-[22px] tracking-[8px] font-sans text-text-primary outline-none focus:border-primary"
        />

        {error ? <p className="mt-2 text-[12px] text-status-danger text-center">{error}</p> : null}

        <button
          type="button"
          onClick={() => {
            void onSubmit();
          }}
          className="w-full h-11 mt-4 rounded-xl bg-primary text-white font-sans font-semibold text-[14px] active:opacity-90"
        >
          Разблокировать
        </button>
      </div>
    </div>
  );
}

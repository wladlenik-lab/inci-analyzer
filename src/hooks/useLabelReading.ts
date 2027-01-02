import { useEffect, useState } from 'react';
import { loadCosingData } from '../services/cosingLoader';
import { readLabel, type LabelReading } from '../services/labelReading';

/** Читает состав, пока его вводят. Короче десяти знаков читать ещё нечего. */
export function useLabelReading(text: string): LabelReading | null {
  const [reading, setReading] = useState<LabelReading | null>(null);
  const typed = text.trim();
  useEffect(() => {
    if (typed.length < 10) {
      setReading(null);
      return;
    }
    let alive = true;
    const timer = setTimeout(() => {
      loadCosingData()
        .then(() => alive && setReading(readLabel(typed)))
        // Без справочника подсказки нет, разбор от неё не зависит.
        .catch(() => undefined);
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [typed]);
  return reading;
}

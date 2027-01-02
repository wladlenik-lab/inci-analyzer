import { useEffect, useState } from 'react';
import type { IngredientDBEntry } from '../data/ingredientsDatabase';
import { useTranslation } from '../i18n';
import { ensureCosingLoaded } from '../services/cosingLoader';
import { findIngredientByName } from '../services/ingredientDbService';
import {
  getIngredientCard,
  warningsFor,
  type Warning,
} from '../services/ingredients/ingredientCards';
import type { IngredientCard } from '../services/ingredients/types';
import { useAppStore } from '../store';

export interface IngredientView {
  card: IngredientCard;
  warnings: Warning[];
  entry: IngredientDBEntry | null;
}

/** Карточка по имени с этикетки. `missing` — такого компонента мы не знаем. */
export function useIngredientCard(name: string | null) {
  const language = useAppStore((s) => s.profile.language);
  const { t, lang } = useTranslation(language);
  const [state, setState] = useState<{
    name: string;
    view: IngredientView | null;
    failed: boolean;
  } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!name) return;
    let alive = true;
    (async () => {
      await ensureCosingLoaded();
      const entry = await findIngredientByName(name);
      const card = await getIngredientCard(name, entry, lang, (role) =>
        String(t(`ingredientCard.plain.${role}`)),
      );
      // Нет ни в реестре, ни у нас: назначения не знаем, выдумывать его не будем.
      return entry || card.written ? { card, warnings: warningsFor(name, entry), entry } : null;
    })().then(
      (view) => alive && setState({ name, view, failed: false }),
      () => alive && setState({ name, view: null, failed: true }),
    );
    return () => {
      alive = false;
    };
  }, [name, lang, attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  const ready = state?.name === name ? state : null;
  return {
    view: ready?.view ?? null,
    loading: Boolean(name) && !ready,
    failed: ready?.failed ?? false,
    missing: Boolean(ready && !ready.view && !ready.failed),
    retry: () => {
      setState(null);
      setAttempt((n) => n + 1);
    },
  };
}

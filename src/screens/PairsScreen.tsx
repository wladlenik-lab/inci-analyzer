import { useEffect, useMemo, useState } from 'react';
import { clsx } from 'clsx';
import { ArrowRight, Moon, Plus, Search, Sun, X } from 'lucide-react';
import { useSearchParams } from 'react-router';
import { RoleArt } from '../components/ingredients/RoleArt';
import { Mascot, type MascotPose } from '../components/mascot/Mascot';
import { PickTile } from '../components/match/ForYou';
import { ScreenHeader, SectionTitle } from '../components/ui';
import { useGoBack } from '../hooks/useGoBack';
import { useProductsWith } from '../hooks/useProductsWith';
import { useTranslation } from '../i18n';
import { useFavoriteActives } from '../services/ingredients/favoriteActives';
import { findCards, listIngredientCards } from '../services/ingredients/ingredientCards';
import type { IngredientCard } from '../services/ingredients/types';
import {
  pairable,
  pairOf,
  POPULAR,
  type PairAnswer,
  type Verdict,
} from '../services/pairs/activePairs';
import { useAppStore } from '../store';

type Key = 'a' | 'b';
const KEYS: readonly Key[] = ['a', 'b'];
const FOUND = 24;

const LOOK: Record<Verdict, { tile: string; pose: MascotPose }> = {
  boost: { tile: 'bg-tile-sage', pose: 'joy' },
  ok: { tile: 'bg-tile-sky', pose: 'hello' },
  apart: { tile: 'bg-tile-peach', pose: 'stop' },
};

/** «Что с чем»: два актива и ответ, можно ли их вместе. */
export function PairsScreen() {
  const language = useAppStore((s) => s.profile.language);
  const { t, lang } = useTranslation(language);
  const goBack = useGoBack();
  const favorites = useFavoriteActives((s) => s.list);
  const [params, setParams] = useSearchParams();
  const [cards, setCards] = useState<IngredientCard[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState('');
  useEffect(() => {
    let alive = true;
    listIngredientCards(lang).then(
      (list) => alive && setCards(pairable(list)),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [lang]);

  const byId = useMemo(() => new Map((cards ?? []).map((card) => [card.id, card])), [cards]);
  const chosen = { a: byId.get(params.get('a') ?? ''), b: byId.get(params.get('b') ?? '') };
  const put = (key: Key, id?: string) =>
    setParams(
      (now) => {
        const next = new URLSearchParams(now);
        if (id) next.set(key, id);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  /** Тап по активу занимает свободное место, а если оба заняты — меняет второе. */
  const pick = (id: string) => {
    if (id === chosen.a?.id) return put('a');
    if (id === chosen.b?.id) return put('b');
    put(chosen.a ? 'b' : 'a', id);
    setQuery('');
  };

  const answer = chosen.a && chosen.b ? pairOf(chosen.a, chosen.b) : null;
  const options = useMemo(() => {
    if (!cards) return [];
    if (query.trim().length > 1) return findCards(cards, query).slice(0, FOUND);
    const first = [...favorites.map(({ id }) => id), ...POPULAR];
    return [...new Set(first)].flatMap((id) => byId.get(id) ?? []);
  }, [cards, query, favorites, byId]);

  return (
    <div
      className="bg-background scroll-stable flex min-h-0 flex-1 flex-col overflow-y-auto pb-10"
      data-testid="pairs-screen"
    >
      <ScreenHeader title={t('pairs.title')} subtitle={t('pairs.subtitle')} onBack={goBack} />
      <div className="mx-auto w-full max-w-2xl space-y-6 px-5 pt-3">
        <div className="relative grid grid-cols-2 gap-3">
          {KEYS.map((key) => (
            <Slot key={key} at={key} card={chosen[key]} onClear={() => put(key)} />
          ))}
          <span
            aria-hidden
            className="bg-surface border-background text-primary absolute top-1/2 left-1/2 flex h-11 w-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-4"
          >
            <Plus size={18} strokeWidth={2.6} />
          </span>
        </div>

        {answer && chosen.a && chosen.b && (
          <Answer key={`${chosen.a.id}+${chosen.b.id}`} answer={answer} a={chosen.a} b={chosen.b} />
        )}

        <section className="space-y-3">
          <label className="bg-surface border-border-main focus-within:border-primary flex h-13 items-center gap-3 rounded-2xl border px-4">
            <Search size={19} className="text-text-tertiary shrink-0" aria-hidden />
            <input
              type="search"
              value={query}
              data-testid="pairs-search"
              onChange={(event) => setQuery(event.target.value)}
              placeholder={String(t('pairs.search'))}
              aria-label={String(t('pairs.search'))}
              className="text-text-primary placeholder:text-text-tertiary min-w-0 flex-1 bg-transparent text-[16px] outline-none"
            />
          </label>
          {failed ? (
            <p className="text-text-secondary py-6 text-center text-[15px]">{t('match.error')}</p>
          ) : !cards ? (
            <div className="bg-surface-secondary h-28 animate-pulse rounded-3xl" aria-busy />
          ) : options.length === 0 ? (
            <p className="text-text-secondary py-6 text-center text-[15px]">
              {t('common.nothingFound')}
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {options.map((card) => {
                const on = card.id === chosen.a?.id || card.id === chosen.b?.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    data-testid="pairs-option"
                    aria-pressed={on}
                    onClick={() => pick(card.id)}
                    className={clsx(
                      'flex min-h-11 items-center gap-2 rounded-full border py-1 pr-4 pl-1.5 text-[15px] font-medium',
                      on
                        ? 'bg-primary border-primary text-text-on-primary'
                        : 'bg-surface border-border-main text-text-primary',
                    )}
                  >
                    <RoleArt role={card.role} className="h-8 w-8 rounded-full" />
                    {card.name}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

function Slot({
  at,
  card,
  onClear,
}: {
  at: Key;
  card: IngredientCard | undefined;
  onClear: () => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  if (!card)
    return (
      <div
        data-testid={`pairs-slot-${at}`}
        className="border-border-main text-text-secondary flex min-h-36 items-center justify-center rounded-[28px] border-2 border-dashed px-6 text-center text-[15px] leading-snug"
      >
        {t(at === 'a' ? 'pairs.first' : 'pairs.second')}
      </div>
    );
  return (
    <div
      data-testid={`pairs-slot-${at}`}
      className="bg-surface border-border-main relative flex min-h-36 flex-col overflow-hidden rounded-[28px] border"
    >
      <RoleArt role={card.role} className="h-21 w-full" />
      <span className="text-text-primary flex flex-1 items-center justify-center px-3 py-2.5 text-center text-[16px] leading-tight font-semibold [overflow-wrap:anywhere]">
        {card.name}
      </span>
      <button
        type="button"
        aria-label={`${t('common.clear')}: ${card.name}`}
        onClick={onClear}
        className="bg-surface/85 text-text-secondary absolute top-1.5 right-1.5 flex h-9 w-9 items-center justify-center rounded-full"
      >
        <X size={17} aria-hidden />
      </button>
    </div>
  );
}

function Answer({
  answer: { verdict, why, split, first },
  a,
  b,
}: {
  answer: PairAnswer;
  a: IngredientCard;
  b: IngredientCard;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const nameOf = (id: string) => (id === a.id ? a.name : b.name);
  const both = useProductsWith(verdict === 'apart' ? null : a.names, b.names);
  const { tile, pose } = LOOK[verdict];
  const when =
    'bg-surface text-text-primary flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-2xl px-3.5 text-[14px] font-semibold';
  return (
    <>
      <section
        data-testid="pairs-answer"
        data-verdict={verdict}
        className={clsx('animate-in fade-in rounded-[28px] p-5 duration-300', tile)}
      >
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 className="text-text-primary font-serif text-[25px] leading-[1.15] font-bold">
              {t(`pairs.verdict.${verdict}`)}
            </h2>
            <p className="text-text-primary mt-2 text-[16px] leading-[1.5]">
              {t(`pairs.why.${why}`)}
            </p>
          </div>
          <Mascot pose={pose} className="-mt-1 -mr-1 h-25 w-24 shrink-0" />
        </div>
        {split?.kind === 'day' && (
          <div className="mt-4 flex gap-2" data-testid="pairs-split">
            <span className={when}>
              <Sun
                size={17}
                className="text-morning shrink-0"
                aria-label={String(t('care.morning'))}
              />
              <span className="truncate">{nameOf(split.am)}</span>
            </span>
            <span className={when}>
              <Moon
                size={17}
                className="text-evening shrink-0"
                aria-label={String(t('care.evening'))}
              />
              <span className="truncate">{nameOf(split.pm)}</span>
            </span>
          </div>
        )}
        {split?.kind === 'evenings' && (
          <div className="mt-4 flex items-center gap-2" data-testid="pairs-split">
            {[a, b].map((card) => (
              <span key={card.id} className={when}>
                <Moon size={17} className="text-evening shrink-0" aria-hidden />
                <span className="truncate">{card.name}</span>
              </span>
            ))}
          </div>
        )}
        {first && (
          <p className="mt-4 flex items-center gap-2" data-testid="pairs-order">
            <span className={when}>
              <span className="truncate">{nameOf(first)}</span>
            </span>
            <ArrowRight
              size={18}
              className="text-text-secondary shrink-0"
              aria-label={String(t('pairs.then'))}
            />
            <span className={when}>
              <span className="truncate">{first === a.id ? b.name : a.name}</span>
            </span>
          </p>
        )}
      </section>
      {both && both.length > 2 && (
        <section className="space-y-3" data-testid="pairs-products">
          <SectionTitle>{t('pairs.products')}</SectionTitle>
          <div className="no-scrollbar -mx-5 flex items-stretch gap-3 overflow-x-auto px-5 pb-1">
            {both.map((product) => (
              <PickTile key={product.i} product={product} testId="pairs-product" />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

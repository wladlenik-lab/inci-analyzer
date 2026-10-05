import { useEffect, useMemo, useState, type ComponentProps } from 'react';
import type { UserProfile } from '../../types';
import type { MatchProduct, MatchProfileContext } from '../../services/match/types';
import type { MatchCategoryId } from '../../services/match/productsCompile';
import {
  FACE_GOALS,
  RETAILER_HOSTS,
  type FaceIntent,
  type RetailerId,
  type SkinComfort,
} from '../../services/match/faceTypes';
import {
  faceIntentFromProfile,
  rankFaceProducts,
  shortlistFace,
} from '../../services/match/faceRanking';
import {
  readShoppingPreferences,
  saveShoppingPreferences,
} from '../../services/match/shoppingPreferences';
import { ResultsList } from './ResultsList';

type ListProps = Omit<ComponentProps<typeof ResultsList>, 'results' | 'onNewSearch' | 'hideFooter'>;
export function FaceQuickStart({
  products,
  profile,
  matchProfile,
  category,
  listProps,
  onIntentChange,
}: {
  products: MatchProduct[];
  profile: UserProfile;
  matchProfile: MatchProfileContext;
  category?: MatchCategoryId;
  listProps: ListProps;
  onIntentChange?: (intent: FaceIntent) => void;
}) {
  const { t } = listProps;
  const [intent, setIntent] = useState<FaceIntent>(() => ({
    ...faceIntentFromProfile(profile),
    ...readShoppingPreferences(),
    category,
    ...(category === 'spf'
      ? { goal: 'sun' as const }
      : category === 'serum' || category === 'toner' || category === 'pads' || category === 'mask'
        ? { goal: 'marks' as const }
        : {}),
  }));
  const [started, setStarted] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [custom, setCustom] = useState(
    intent.budget !== null && ![1500, 3000, 5000].includes(intent.budget),
  );
  const [draft, setDraft] = useState(String(intent.budget ?? ''));
  const [sort, setSort] = useState<'match' | 'price' | 'popular'>('match');
  const [now, setNow] = useState(() => Date.now());
  const validBudget =
    !custom || (draft.trim() !== '' && Number.isFinite(Number(draft)) && Number(draft) > 0);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, 60000);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  useEffect(() => {
    saveShoppingPreferences(intent.budget, intent.retailers);
  }, [intent.budget, intent.retailers]);
  useEffect(() => {
    onIntentChange?.(intent);
  }, [intent, onIntentChange]);
  const ranking = useMemo(
    () =>
      rankFaceProducts(
        products,
        intent,
        matchProfile,
        now,
        intent.category === 'cleanser' ? 'cleanser' : undefined,
      ),
    [products, intent, matchProfile, now],
  );
  const results = useMemo(() => {
    if (!expanded && sort === 'match') return shortlistFace(ranking.eligible);
    const sorted = [...ranking.eligible];
    if (sort === 'price')
      sorted.sort((a, b) => a.face!.offer!.price!.value - b.face!.offer!.price!.value);
    if (sort === 'popular')
      sorted.sort((a, b) => b.face!.components.popularity - a.face!.components.popularity);
    return sorted;
  }, [ranking, expanded, sort]);
  const update = (patch: Partial<FaceIntent>) => {
    setIntent((p) => ({ ...p, ...patch }));
    setExpanded(false);
  };
  const pill = (selected: boolean) =>
    `min-h-11 rounded-2xl border px-3 py-2 text-left text-[13px] ${selected ? 'border-primary bg-primary-soft text-primary font-semibold' : 'border-border-light bg-surface text-text-primary'}`;
  const renderList = (items: ComponentProps<typeof ResultsList>['results'], hideFooter = true) => (
    <ResultsList
      {...listProps}
      results={items}
      hideFooter={hideFooter}
      onNewSearch={() => {
        setStarted(false);
        setExpanded(false);
      }}
    />
  );
  return (
    <section className="min-h-0 flex-1 overflow-y-auto pb-4" data-testid="match-quick">
      <div className="space-y-4 px-5 pt-5">
        <div>
          <h2 className="text-text-primary font-serif text-[24px] font-bold">
            {t('match.quick.title')}
          </h2>
          <p className="text-text-secondary mt-2 text-[13px]">{t('match.quick.subtitle')}</p>
        </div>
        {!profile.personalized && (
          <p className="text-text-tertiary text-[12px]">{t('match.quick.general')}</p>
        )}
        <div
          className="grid grid-cols-2 gap-2"
          role="group"
          aria-label={t('match.goalStage.chooseGoal')}
        >
          {FACE_GOALS.map((goal) => (
            <button
              key={goal}
              type="button"
              aria-pressed={intent.goal === goal}
              className={pill(intent.goal === goal)}
              data-testid={`match-quick-goal-${goal}`}
              onClick={() => {
                update({ goal });
                setStarted(true);
              }}
            >
              {t(`match.quick.goals.${goal}`)}
            </button>
          ))}
        </div>
        <fieldset>
          <legend className="text-text-primary mb-2 text-[13px] font-semibold">
            {t('match.quick.budget')}
          </legend>
          <div className="flex flex-wrap gap-2">
            {[1500, 3000, 5000, null].map((budget) => (
              <button
                type="button"
                key={budget ?? 'unlimited'}
                className={pill(!custom && intent.budget === budget)}
                aria-pressed={!custom && intent.budget === budget}
                data-testid={`match-budget-${budget ?? 'unlimited'}`}
                onClick={() => {
                  setCustom(false);
                  update({ budget });
                }}
              >
                {budget === null ? t('match.quick.unlimited') : `${budget} ₽`}
              </button>
            ))}
            <button
              type="button"
              className={pill(custom)}
              aria-pressed={custom}
              onClick={() => {
                setCustom(true);
                setDraft(String(intent.budget ?? ''));
              }}
            >
              {t('match.quick.custom')}
            </button>
          </div>
          {custom && (
            <input
              type="number"
              min="1"
              inputMode="decimal"
              value={draft}
              aria-label={t('match.quick.custom')}
              aria-invalid={!validBudget}
              className="border-border-light bg-surface text-text-primary mt-2 w-full rounded-xl border p-3"
              onChange={(e) => {
                const v = e.target.value;
                setDraft(v);
                if (v.trim() && Number.isFinite(Number(v)) && Number(v) > 0)
                  update({ budget: Number(v) });
              }}
            />
          )}
          {!validBudget && (
            <p role="alert" className="text-status-error text-[12px]">
              {t('match.quick.invalidBudget')}
            </p>
          )}
        </fieldset>
        <button
          type="button"
          className="bg-primary text-text-on-primary min-h-12 w-full rounded-2xl px-4 py-3 font-semibold disabled:opacity-50"
          disabled={!validBudget}
          data-testid="match-quick-start"
          onClick={() => {
            setNow(Date.now());
            setStarted(true);
          }}
        >
          {t('match.quick.start')}
        </button>
        <details
          className="border-border-light rounded-2xl border p-3"
          data-testid="match-quick-refine"
        >
          <summary className="text-primary cursor-pointer py-1 text-[14px] font-semibold">
            {t('match.quick.refine')}
          </summary>
          <fieldset className="mt-3">
            <legend className="text-text-primary mb-2 text-[13px]">
              {t('match.quick.comfort')}
            </legend>
            <div className="flex flex-wrap gap-2">
              {(['dry', 'oily', 'combination', 'comfortable', 'unknown'] as SkinComfort[]).map(
                (comfort) => (
                  <button
                    type="button"
                    key={comfort}
                    className={pill(intent.comfort === comfort)}
                    aria-pressed={intent.comfort === comfort}
                    data-testid={`match-comfort-${comfort}`}
                    onClick={() => update({ comfort })}
                  >
                    {t(`match.quick.comfortChoices.${comfort}`)}
                  </button>
                ),
              )}
            </div>
          </fieldset>
          <fieldset className="mt-3">
            <legend className="text-text-primary mb-2 text-[13px]">
              {t('match.quick.reaction')}
            </legend>
            <div className="flex flex-wrap gap-2">
              {(['yes', 'no', 'unknown'] as const).map((reactive) => (
                <button
                  type="button"
                  key={reactive}
                  className={pill(intent.reactive === reactive)}
                  aria-pressed={intent.reactive === reactive}
                  data-testid={`match-reactive-${reactive}`}
                  onClick={() => update({ reactive, activeConfirmed: false })}
                >
                  {t(`match.quick.reactions.${reactive}`)}
                </button>
              ))}
            </div>
          </fieldset>
          {!profile.pregnancy && (
            <label className="text-text-secondary mt-4 flex items-start gap-2 text-[12px]">
              <input
                type="checkbox"
                checked={intent.activeConfirmed}
                onChange={(e) => update({ activeConfirmed: e.target.checked })}
                data-testid="match-active-confirm"
              />
              {t('match.quick.activeConfirm')}
            </label>
          )}
          <p className="text-text-tertiary mt-1 text-[11px]">{t('match.quick.activeHelp')}</p>
          <button
            type="button"
            className="text-primary mt-3 min-h-11 font-semibold"
            onClick={() => setStarted(true)}
          >
            {t('match.quick.start')}
          </button>
        </details>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-text-secondary text-[12px]">
            {t('match.quick.stores')}
            <select
              aria-label={t('match.quick.stores')}
              className="border-border-light bg-surface mt-1 min-h-11 w-full rounded-xl border px-2"
              value={intent.retailers[0] ?? ''}
              onChange={(e) =>
                update({ retailers: e.target.value ? [e.target.value as RetailerId] : [] })
              }
            >
              <option value="">{t('match.quick.allStores')}</option>
              {Object.keys(RETAILER_HOSTS).map((id) => (
                <option key={id} value={id}>
                  {t(`match.retailers.${id}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="text-text-secondary text-[12px]">
            {t('match.quick.category')}
            <select
              aria-label={t('match.quick.category')}
              className="border-border-light bg-surface mt-1 min-h-11 w-full rounded-xl border px-2"
              value={intent.category ?? ''}
              onChange={(e) =>
                update({ category: (e.target.value || undefined) as MatchCategoryId | undefined })
              }
            >
              <option value="">{t('match.quick.allCategories')}</option>
              {(['cream', 'serum', 'spf', 'cleanser', 'toner', 'pads', 'mask'] as const).map(
                (c) => (
                  <option key={c} value={c}>
                    {t(`match.picker.categories.${c}`)}
                  </option>
                ),
              )}
            </select>
          </label>
        </div>
        <p className="text-text-tertiary text-[11px]">
          {t('match.quick.curatedCount', {
            count: products.filter((p) => p.face?.complete).length,
          })}
        </p>
      </div>
      {started && validBudget && (
        <div data-testid="match-quick-results" aria-live="polite">
          {ranking.eligible.length === 0 ? (
            <div className="space-y-2 px-5 py-4">
              <h3 className="text-text-primary font-semibold">{t('match.quick.noDirect')}</h3>
              {(Object.entries(ranking.excluded).filter(
                ([key, count]) => count > 0 && key !== 'coverage',
              ).length
                ? Object.entries(ranking.excluded).filter(
                    ([key, count]) => count > 0 && key !== 'coverage',
                  )
                : [['coverage', 1]]
              ).map(([key]) => (
                <p key={key} className="text-text-secondary text-[13px]">
                  {t(`match.quick.emptyReasons.${key}`)}
                </p>
              ))}
            </div>
          ) : (
            <>
              <label className="text-text-secondary mx-5 mt-4 block text-[12px]">
                {t('match.quick.sort')}
                <select
                  aria-label={t('match.quick.sort')}
                  value={sort}
                  onChange={(e) => setSort(e.target.value as typeof sort)}
                  className="bg-surface border-border-light ml-2 rounded-xl border p-2"
                >
                  <option value="match">{t('match.quick.sortMatch')}</option>
                  <option value="price">{t('match.quick.sortPrice')}</option>
                  <option value="popular">{t('match.quick.sortPopular')}</option>
                </select>
              </label>
              {renderList(results, false)}
              {ranking.eligible.length > shortlistFace(ranking.eligible).length && (
                <button
                  type="button"
                  className="text-primary mx-5 min-h-11 text-[13px] font-semibold"
                  onClick={() => {
                    setExpanded(!expanded);
                    setSort('match');
                  }}
                >
                  {t(expanded ? 'match.quick.less' : 'match.quick.more')}
                </button>
              )}
            </>
          )}
          {ranking.supporting.length > 0 && (
            <details className="mx-5 mt-3">
              <summary className="text-text-secondary cursor-pointer py-2 text-[13px]">
                {t('match.quick.supporting')}
              </summary>
              {renderList(ranking.supporting)}
            </details>
          )}
          {ranking.checkOffers.length > 0 && (
            <details className="mx-5 mt-3" data-testid="match-check-offers">
              <summary className="text-text-secondary cursor-pointer py-2 text-[13px]">
                {t('match.quick.checkOffers')}
              </summary>
              {renderList(ranking.checkOffers)}
            </details>
          )}
          <p className="text-text-tertiary px-5 pt-4 text-[11px] leading-relaxed">
            {t('match.quick.limitation')}
          </p>
        </div>
      )}
    </section>
  );
}

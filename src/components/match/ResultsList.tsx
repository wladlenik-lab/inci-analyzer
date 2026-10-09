/**
 * ResultsList — «Мэтч» stage 3: ranked product cards with the honest
 * "X/Y of your choices" metric, matched-active reasons, hero-ingredient chips,
 * wishlist + compare toggles, add-to-bag, ODbL attribution.
 */
import React, { useState } from 'react';
import { motion } from 'motion/react';
import { clsx } from 'clsx';
import { Check, GitCompareArrows, Heart, RotateCcw, Store } from 'lucide-react';
import type { GoalResult } from '../../services/match/goalEngine';
import { ProductDetailSheet } from './ProductDetailSheet';
import { ProductImage } from './ProductImage';
import { FaceEvidence } from './FaceEvidence';
import { matchedTokenLabels, matchTokenLabels } from './matchTokenLabel';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';

const TIER_KEYS = ['budget', 'mid', 'premium', 'luxury'] as const;

interface ResultsListProps {
  results: GoalResult[];
  hideFooter?: boolean;
  wishlistIds: Set<string>;
  comparedIds: Set<string>;
  bagIds: Set<string>;
  onToggleWishlist: (result: GoalResult) => void;
  onToggleCompare: (result: GoalResult) => void;
  onAddToBag: (result: GoalResult) => void;
  onNewSearch: () => void;
  onOpenWishlist: () => void;
  wishlistCount: number;
  language: 'ru' | 'en';
  t: (key: string, params?: Record<string, unknown>) => string;
}

export function ResultsList({
  results,
  hideFooter = false,
  wishlistIds,
  comparedIds,
  bagIds,
  onToggleWishlist,
  onToggleCompare,
  onAddToBag,
  onNewSearch,
  onOpenWishlist,
  wishlistCount,
  language,
  t,
}: ResultsListProps) {
  const [openResult, setOpenResult] = useState<GoalResult | null>(null);
  const display = (inci: string) =>
    language === 'ru' ? (getRuIngredientDisplayName(inci) ?? inci) : inci;

  return (
    <div className="flex flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
      {results.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <p className="text-text-primary font-serif text-[20px] font-bold">
            {t('match.results.emptyTitle')}
          </p>
          <p className="text-text-secondary max-w-64 font-sans text-[14px]">
            {t('match.results.emptyText')}
          </p>
        </div>
      ) : (
        results.map((r, i) => {
          const p = r.product;
          const inWishlist = wishlistIds.has(p.i);
          const compared = comparedIds.has(p.i);
          const retailers = (p.rt ?? []).slice(0, 2);
          // Два чипа, не четыре: четыре не влезали в одну строку и вешали на
          // карточку вторую строку (замер 10.10.2026: 65 px вместо 32 px).
          const hero = (p.hero ?? []).slice(0, 2);
          // Внутренние id каталога не должны доезжать до подписей: «Активы под
          // цель: no-fragrance» и «Под ваши задачи: lines» — это утекающие ключи.
          const matchedNames = matchedTokenLabels(t, language, r.matched, display);
          const concernNames = matchTokenLabels(t, language, r.matchedConcerns);
          return (
            <motion.article
              key={p.i}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.04, 0.35) }}
              onClick={() => setOpenResult(r)}
              className="bg-surface border-border-light flex cursor-pointer gap-3 rounded-2xl border p-3 shadow-sm"
              data-testid={`match-result-${p.i}`}
            >
              {/* 56 px вместо 80: карточка в списке — это выбор «открывать или
                  нет», а не витрина. Настоящее фото смотрят в шторке. */}
              <div className="bg-surface-secondary flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl">
                <ProductImage src={p.img} alt={p.n} brand={p.b} />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-text-tertiary truncate font-sans text-[11px] font-medium tracking-wide uppercase">
                      {p.b}
                    </p>
                    <h3 className="text-text-primary truncate font-sans text-[14px] font-semibold">
                      {p.n}
                    </h3>
                  </div>
                </div>

                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {p.c.includes('hair') && (
                    <>
                      <span
                        className={clsx(
                          'rounded-full px-2 py-0.5 font-sans text-[11px] font-semibold',
                          r.percent >= 60
                            ? 'bg-status-good-light text-status-good'
                            : 'bg-primary-soft text-primary',
                        )}
                        data-testid={`match-metric-${p.i}`}
                      >
                        {t('match.goalStage.matchPercent', { percent: r.percent })}
                      </span>
                      <span className="bg-surface-secondary text-text-secondary rounded-full px-2 py-0.5 font-sans text-[11px]">
                        {t(`match.picker.tiers.${TIER_KEYS[p.t]}`)}
                      </span>
                    </>
                  )}
                  {p.spf != null && (
                    <span className="rounded-full bg-orange-100 px-2 py-0.5 font-sans text-[11px] font-semibold text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                      SPF {p.spf}
                    </span>
                  )}
                  {p.hc && (
                    <span className="bg-surface-secondary text-text-tertiary rounded-full px-2 py-0.5 font-sans text-[11px]">
                      {t(`match.hairSub.${p.hc}`)}
                    </span>
                  )}
                </div>

                {r.face && <FaceEvidence result={r} language={language} t={t} />}
                {bagIds.has(p.i) && (
                  <p
                    className="text-status-good mt-2 text-[12px]"
                    data-testid={`match-owned-${p.i}`}
                  >
                    {t('match.quick.owned')}
                  </p>
                )}
                {!r.face && !p.c.includes('hair') && (
                  <p className="text-text-tertiary text-[11px]">{t('match.quick.legacyNote')}</p>
                )}
                {/* Why it matched */}
                {matchedNames.length > 0 && (
                  <p className="text-text-secondary mt-1.5 truncate font-sans text-[11px]">
                    {t('match.results.matchedActives', { names: matchedNames.join(' · ') })}
                  </p>
                )}
                {concernNames.length > 0 && (
                  <p className="text-status-good mt-0.5 truncate font-sans text-[11px]">
                    {t('match.results.forConcerns', { names: concernNames.join(' · ') })}
                  </p>
                )}
                {hero.length > 0 && matchedNames.length === 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {hero.map((h) => (
                      <span
                        key={h}
                        className="bg-surface-secondary text-text-tertiary rounded-full px-2 py-0.5 font-sans text-[10px]"
                      >
                        {display(h)}
                      </span>
                    ))}
                  </div>
                )}

                {retailers.length > 0 && (
                  <div className="text-text-tertiary mt-1 flex items-center gap-1 font-sans text-[11px]">
                    <Store size={12} />
                    {t('match.retailers.prefix')}{' '}
                    {retailers.map((id) => t(`match.retailers.${id}`)).join(' · ')}
                  </div>
                )}

                {/*
                 * Действия карточки — внизу, отдельным рядом. Пока иконки
                 * сравнения и «избранного» стояли в шапке, они попадали ровно
                 * под зоной тапа «открыть средство»: 36-пиксельная цель рядом с
                 * тапом по всей карточке = промахи, а главное действие (открыть)
                 * не имело никакой видимой подсказки.
                 */}
                <div className="border-border-light mt-2 flex gap-2 border-t pt-2">
                  <button
                    aria-label={t('match.results.compare')}
                    data-testid={`match-compare-${p.i}`}
                    aria-pressed={compared}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleCompare(r);
                    }}
                    className={clsx(
                      'flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-2 font-sans text-[11px] font-medium transition-all active:scale-95',
                      compared
                        ? 'bg-primary-soft text-primary font-semibold'
                        : 'bg-surface-secondary text-text-secondary',
                    )}
                  >
                    {compared ? <Check size={15} /> : <GitCompareArrows size={15} />}
                    {t('match.results.compare')}
                  </button>
                  <button
                    aria-label={
                      inWishlist ? t('match.results.inWishlist') : t('match.results.addWishlist')
                    }
                    data-testid={`match-wishlist-${p.i}`}
                    aria-pressed={inWishlist}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleWishlist(r);
                    }}
                    className={clsx(
                      'flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-2 font-sans text-[11px] font-medium transition-all active:scale-95',
                      inWishlist
                        ? 'bg-status-error/10 text-status-error font-semibold'
                        : 'bg-surface-secondary text-text-secondary',
                    )}
                  >
                    <Heart size={15} fill={inWishlist ? 'currentColor' : 'none'} />
                    {inWishlist ? t('match.results.inWishlist') : t('match.results.addWishlist')}
                  </button>
                </div>
              </div>
            </motion.article>
          );
        })
      )}

      {!hideFooter && (
        <div className="mt-auto flex flex-col items-center gap-3 pt-2">
          <div className="flex w-full gap-3">
            <button
              onClick={onNewSearch}
              data-testid="match-new-search"
              className="bg-surface border-border-light text-text-primary flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl border font-sans text-[14px] font-semibold transition-transform active:scale-95"
            >
              <RotateCcw size={16} />
              {t('match.results.newSearch')}
            </button>
            <button
              onClick={onOpenWishlist}
              data-testid="match-open-wishlist"
              className="bg-primary text-text-on-primary flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl font-sans text-[14px] font-semibold transition-transform active:scale-95"
            >
              <Heart size={16} />
              {t('match.results.openWishlist', { count: wishlistCount })}
            </button>
          </div>
          <p className="text-text-tertiary max-w-72 text-center font-sans text-[11px] leading-snug">
            {t(results.some((r) => r.face) ? 'match.quick.checkout' : 'match.results.attribution')}
          </p>
        </div>
      )}

      <ProductDetailSheet
        result={openResult}
        inWishlist={openResult ? wishlistIds.has(openResult.product.i) : false}
        inBag={openResult ? bagIds.has(openResult.product.i) : false}
        language={language}
        onToggleWishlist={() => openResult && onToggleWishlist(openResult)}
        onAddToBag={() => {
          if (!openResult) return;
          // Ответ «куда положить» даёт отдельная шторка — эта обязана уступить
          // ей место, иначе две панели спорят за клики.
          onAddToBag(openResult);
          setOpenResult(null);
        }}
        onClose={() => setOpenResult(null)}
        t={t}
      />
    </div>
  );
}

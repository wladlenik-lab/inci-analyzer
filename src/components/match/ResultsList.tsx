/**
 * ResultsList — список ответа «Мэтча»: плотная карточка средства в три строки
 * (бренд, название, факты + три иконки действий).
 *
 * Почему так, а не «как было»: карточка занимала 118 px (две подписанные кнопки
 * под разделителем) или 134 px (столбик иконок справа), и список из 20 таких
 * карточек = три экрана прокрутки вместо двух — ровно то «тяжело воспринимается»,
 * из-за чего раздел переразбили. Полное доказательство (почему подходит,
 * ограничения, INCI, из чего сложен балл востребованности) живёт в шторке, куда
 * ведёт тап по карточке: там для него и место.
 */
import React, { useState } from 'react';
import { motion } from 'motion/react';
import { clsx } from 'clsx';
import { Check, Copy, GitCompareArrows, Heart, RotateCcw, TrendingUp } from 'lucide-react';
import type { GoalResult } from '../../services/match/goalEngine';
import type { MatchProduct } from '../../services/match/types';
import { demandOf } from '../../services/match/query/searchProducts';
import { ProductDetailSheet } from './ProductDetailSheet';
import { ProductImage } from './ProductImage';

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
  /** «Скопировать название» — замена ссылок на покупку (см. match/clipboard). */
  onCopyProduct: (product: MatchProduct) => void;
  /** Тап по карточке = «человек смотрит это средство»: наблюдение для спроса. */
  onViewProduct: (product: MatchProduct) => void;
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
  onCopyProduct,
  onViewProduct,
  onNewSearch,
  onOpenWishlist,
  wishlistCount,
  language,
  t,
}: ResultsListProps) {
  const [openResult, setOpenResult] = useState<GoalResult | null>(null);

  return (
    <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-5 py-3">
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
          return (
            <motion.article
              key={p.i}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(i * 0.03, 0.24) }}
              onClick={() => {
                setOpenResult(r);
                onViewProduct(p);
              }}
              className="bg-surface border-border-light flex cursor-pointer items-center gap-2.5 rounded-2xl border p-2 shadow-sm [contain-intrinsic-size:auto_72px] [content-visibility:auto]"
              data-testid={`match-result-${p.i}`}
            >
              {/* 40 px: карточка в списке — это выбор «открывать или нет», а не
                  витрина. Настоящее фото смотрят в шторке. */}
              <div className="bg-surface-secondary flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg">
                <ProductImage src={p.img} alt={p.n} brand={p.b} />
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-text-tertiary truncate font-sans text-[10px] font-medium tracking-wide uppercase">
                  {p.b}
                </p>
                <h3 className="text-text-primary truncate font-sans text-[13px] font-semibold">
                  {p.n}
                </h3>

                {/* Третья строка: слева факты о средстве, справа три иконки. */}
                <div className="mt-1 flex min-w-0 items-center gap-1.5">
                  <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
                    {p.c.includes('hair') && (
                      <span
                        className={clsx(
                          'shrink-0 rounded-full px-1.5 py-0.5 font-sans text-[10px] font-semibold',
                          r.percent >= 60
                            ? 'bg-status-good-light text-status-good'
                            : 'bg-primary-soft text-primary',
                        )}
                        data-testid={`match-metric-${p.i}`}
                      >
                        {t('match.goalStage.matchPercent', { percent: r.percent })}
                      </span>
                    )}
                    {p.spf != null && (
                      <span className="shrink-0 rounded-full bg-orange-100 px-1.5 py-0.5 font-sans text-[10px] font-semibold text-orange-700 dark:bg-orange-900/40 dark:text-orange-300">
                        SPF {p.spf}
                      </span>
                    )}
                    {p.hc && (
                      <span className="bg-surface-secondary text-text-tertiary shrink-0 rounded-full px-1.5 py-0.5 font-sans text-[10px]">
                        {t(`match.hairSub.${p.hc}`)}
                      </span>
                    )}
                    <span className="bg-surface-secondary text-text-secondary shrink-0 rounded-full px-1.5 py-0.5 font-sans text-[10px]">
                      {t(`match.picker.tiers.${TIER_KEYS[p.t]}`)}
                    </span>
                    {/* Само число важнее подписи: на 390 px строка
                        «востребованность 79/100» обрезалась до «востребованность …»,
                        и человек видел обещание цифры вместо цифры (скриншот
                        14.10.2026). Здесь — иконка + балл, полное имя шкалы в
                        title/aria, развёрнуто — в шторке средства. */}
                    <span
                      className="bg-surface-secondary text-text-secondary flex shrink-0 items-center gap-0.5 rounded-full px-1.5 py-0.5 font-sans text-[10px] font-medium"
                      data-testid={`match-demand-${p.i}`}
                      title={String(t('match.results.demandTitle'))}
                      aria-label={t('match.results.demand', { score: demandOf(p) })}
                    >
                      <TrendingUp size={10} aria-hidden />
                      {demandOf(p)}
                    </span>
                    {bagIds.has(p.i) && (
                      <span
                        className="text-status-good shrink-0 font-sans text-[10px]"
                        data-testid={`match-owned-${p.i}`}
                      >
                        {t('match.quick.owned')}
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      aria-label={t('match.results.compare')}
                      data-testid={`match-compare-${p.i}`}
                      aria-pressed={compared}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleCompare(r);
                      }}
                      className={clsx(
                        'flex h-8 w-9 items-center justify-center rounded-full transition-all active:scale-95',
                        compared ? 'bg-primary-soft text-primary' : 'text-text-tertiary',
                      )}
                    >
                      {compared ? <Check size={15} /> : <GitCompareArrows size={15} />}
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
                        'flex h-8 w-9 items-center justify-center rounded-full transition-all active:scale-95',
                        inWishlist ? 'bg-status-error/10 text-status-error' : 'text-text-tertiary',
                      )}
                    >
                      <Heart size={15} fill={inWishlist ? 'currentColor' : 'none'} />
                    </button>
                    {/* Цена и ссылка на магазин убраны «либо на всё, либо нигде»;
                        это остаётся: скопировать «бренд + название» и купить там,
                        где человеку удобно. Наружу действие не ведёт, поэтому и
                        с тапом по карточке не спорит. */}
                    <button
                      aria-label={t('match.search.copy.title')}
                      data-testid={`match-copy-${p.i}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyProduct(p);
                      }}
                      className="text-text-tertiary flex h-8 w-9 items-center justify-center rounded-full transition-all active:scale-95"
                    >
                      <Copy size={15} />
                    </button>
                  </div>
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
            {t('match.results.attribution')}
          </p>
        </div>
      )}

      <ProductDetailSheet
        result={openResult}
        inWishlist={openResult ? wishlistIds.has(openResult.product.i) : false}
        inBag={openResult ? bagIds.has(openResult.product.i) : false}
        language={language}
        onToggleWishlist={() => openResult && onToggleWishlist(openResult)}
        onCopyProduct={() => openResult && onCopyProduct(openResult.product)}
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

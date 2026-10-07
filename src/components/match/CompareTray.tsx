/**
 * CompareTray — «Мэтч» side-by-side comparison of up to 3 shortlisted results
 * (plan Part B, Step B5). Opens from a floating button once the user taps the
 * compare glyph on 2+ cards.
 */
import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import type { GoalResult } from '../../services/match/goalEngine';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import { cheapestOffer } from '../../services/match/query/searchProducts';
import { pricePer100 } from '../../services/match/faceRanking';
import { ProductImage } from './ProductImage';

const TIER_KEYS = ['budget', 'mid', 'premium', 'luxury'] as const;

interface CompareTrayProps {
  open: boolean;
  items: GoalResult[];
  language: 'ru' | 'en';
  onRemove: (id: string) => void;
  onClose: () => void;
  /**
   * Подробное сравнение тем же движком, что и в Истории (AnalysisResult →
   * compareTwoProducts). Доступно ровно для двух средств: движок парный.
   */
  onDeepCompare?: () => void;
  t: (key: string, params?: Record<string, unknown>) => string;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="border-border-light grid grid-cols-[80px_1fr] items-start gap-2 border-b py-2">
      <span className="text-text-tertiary font-sans text-[11px] font-semibold tracking-wide uppercase">
        {label}
      </span>
      {/* Строки сравнения читаются по колонкам: значения должны стоять ровно
          под своими карточками, иначе «какое средство дороже» не понять. */}
      <div className="flex gap-2 [&>*]:min-w-0 [&>*]:flex-1">{children}</div>
    </div>
  );
}

export function CompareTray({
  open,
  items,
  language,
  onRemove,
  onClose,
  onDeepCompare,
  t,
}: CompareTrayProps) {
  const display = (inci: string) =>
    language === 'ru' ? (getRuIngredientDisplayName(inci) ?? inci) : inci;

  return (
    <AnimatePresence>
      {open && items.length > 0 && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[130] bg-black/60"
            onClick={onClose}
          />
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[140] flex max-h-[85vh] justify-center">
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="bg-surface pointer-events-auto w-full max-w-107 overflow-y-auto rounded-t-3xl shadow-xl"
              data-testid="match-compare-tray"
            >
              <div className="border-border-light flex items-center justify-between border-b px-5 py-4">
                <h2 className="text-text-primary font-serif text-[18px] font-bold">
                  {t('match.compare.title')}
                </h2>
                <button onClick={onClose} className="text-text-tertiary -mr-1 p-2">
                  <X size={20} />
                </button>
              </div>

              <div className="px-5 py-4">
                <Row label={t('match.compare.product')}>
                  <div className="flex gap-2">
                    {items.map((r) => (
                      <div key={r.product.i} className="min-w-0 flex-1 text-center">
                        <div className="bg-surface-secondary mx-auto mb-1 flex h-14 w-14 items-center justify-center overflow-hidden rounded-lg">
                          <ProductImage src={r.product.img} alt={r.product.n} brand={r.product.b} />
                        </div>
                        <p className="text-text-primary line-clamp-2 font-sans text-[12px] font-semibold">
                          {r.product.n}
                        </p>
                        <p className="text-text-tertiary truncate font-sans text-[10px] uppercase">
                          {r.product.b}
                        </p>
                        <button
                          onClick={() => onRemove(r.product.i)}
                          className="text-status-error mt-1 font-sans text-[11px]"
                          data-testid={`match-compare-remove-${r.product.i}`}
                        >
                          {t('match.compare.remove')}
                        </button>
                      </div>
                    ))}
                  </div>
                </Row>

                {items.every((r) => r.product.c.includes('hair')) ? (
                  <>
                    <Row label={t('match.compare.match')}>
                      <div className="flex gap-2">
                        {items.map((r) => (
                          <span key={r.product.i} className="text-primary flex-1 text-center">
                            {r.percent}%
                          </span>
                        ))}
                      </div>
                    </Row>
                    <Row label={t('match.compare.quality')}>
                      <div className="flex gap-2">
                        {items.map((r) => (
                          <span
                            key={r.product.i}
                            className="text-text-secondary flex-1 text-center"
                          >
                            {r.product.q ?? '—'}
                          </span>
                        ))}
                      </div>
                    </Row>
                    <Row label={t('match.compare.tier')}>
                      <div className="flex gap-2">
                        {items.map((r) => (
                          <span
                            key={r.product.i}
                            className="text-text-secondary flex-1 text-center"
                          >
                            {t(`match.picker.tiers.${TIER_KEYS[r.product.t]}`)}
                          </span>
                        ))}
                      </div>
                    </Row>
                  </>
                ) : (
                  /*
                   * Короткое сравнение: шесть строк решения, а не отчёт движка.
                   * Прежняя версия печатала `FaceEvidence detailed` на каждый
                   * товар: статус, причину, basis, оговорку, ВСЕ источники с
                   * датами, затем на каждый оффер цену, цену/100, дату,
                   * «устарело», условия, рейтинг с датой, «pooled», бестселлер и
                   * ссылку — ~40 строк на двух средствах внутри шторки в 85vh.
                   * Полные данные остаются в подробном сравнении (одна кнопка).
                   */
                  <div className="space-y-1">
                    <Row label={t('match.compare.match')}>
                      {items.map((r) => (
                        <span key={r.product.i} className="text-primary text-center font-bold">
                          {r.percent}%
                        </span>
                      ))}
                    </Row>

                    <Row label={t('match.compare.dose')}>
                      {items.map((r) => {
                        const hero = r.product.hero?.[0];
                        const conc = hero
                          ? r.product.face?.concentrations?.find((c) =>
                              c.ingredient.toLowerCase().includes(hero.toLowerCase()),
                            )
                          : undefined;
                        return (
                          <p
                            key={r.product.i}
                            className="text-text-primary truncate text-center text-[12px]"
                          >
                            {hero ? display(hero) : t('match.compare.noData')}
                            {conc?.percent != null ? ` · ${conc.percent}%` : ''}
                          </p>
                        );
                      })}
                    </Row>

                    <Row label={t('match.compare.price')}>
                      {items.map((r) => {
                        const offer = cheapestOffer(r.product);
                        const per100 = offer?.price ? pricePer100(offer) : undefined;
                        const money = new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'en-US', {
                          maximumFractionDigits: 0,
                        });
                        return (
                          <p
                            key={r.product.i}
                            className="text-text-primary text-center text-[12px]"
                          >
                            {per100 ? (
                              `${money.format(per100)} ₽ / 100 ${
                                offer!.package.unit === 'ml' && language === 'ru'
                                  ? 'мл'
                                  : offer!.package.unit
                              }`
                            ) : (
                              <span className="text-text-tertiary">
                                {t('match.compare.noPrice')}
                              </span>
                            )}
                          </p>
                        );
                      })}
                    </Row>

                    <Row label={t('match.compare.verdict')}>
                      {items.map((r) => (
                        <p
                          key={r.product.i}
                          className="text-text-secondary line-clamp-2 text-center text-[11px] leading-snug"
                        >
                          {r.face?.support.reason[language] ?? t('match.quick.legacyNote')}
                        </p>
                      ))}
                    </Row>

                    <Row label={t('match.compare.buy')}>
                      {items.map((r) => {
                        const offer = cheapestOffer(r.product);
                        return offer ? (
                          <a
                            key={r.product.i}
                            href={offer.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            className="text-primary text-center text-[12px] font-semibold underline"
                            data-testid={`match-compare-buy-${r.product.i}`}
                          >
                            {t(`match.retailers.${offer.retailer}`)}
                          </a>
                        ) : (
                          <span
                            key={r.product.i}
                            className="text-text-tertiary text-center text-[12px]"
                          >
                            {t('match.compare.noData')}
                          </span>
                        );
                      })}
                    </Row>

                    <p className="text-text-tertiary pt-1 text-center text-[11px] leading-snug">
                      {t('match.compare.detailsNote')}
                    </p>
                  </div>
                )}

                <Row label={t('match.compare.actives')}>
                  <div className="flex gap-2">
                    {items.map((r) => (
                      <div key={r.product.i} className="min-w-0 flex-1">
                        {(r.product.hero ?? []).slice(0, 5).map((h) => (
                          <span
                            key={h}
                            className={
                              r.matched.includes(h)
                                ? 'mr-1 inline-block rounded bg-[color:var(--primary-soft,#e6f0ff)] px-1.5 py-0.5 font-sans text-[10px] text-[color:var(--primary,#2563eb)]'
                                : 'bg-surface-secondary text-text-tertiary mr-1 inline-block rounded px-1.5 py-0.5 font-sans text-[10px]'
                            }
                          >
                            {display(h)}
                          </span>
                        ))}
                      </div>
                    ))}
                  </div>
                </Row>

                {onDeepCompare && items.length === 2 && (
                  <button
                    type="button"
                    data-testid="match-deep-compare"
                    onClick={onDeepCompare}
                    className="bg-primary text-text-on-primary mt-4 min-h-12 w-full rounded-2xl font-sans text-[14px] font-semibold active:scale-95"
                  >
                    {t('match.search.compareDeep')}
                  </button>
                )}
                {onDeepCompare && items.length !== 2 && (
                  <p className="text-text-tertiary mt-3 font-sans text-[11px]">
                    {t('match.search.compareNeedTwo')}
                  </p>
                )}
              </div>
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence>
  );
}

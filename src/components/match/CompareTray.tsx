/**
 * CompareTray — «Мэтч» side-by-side comparison of up to 3 shortlisted results
 * (plan Part B, Step B5). Opens from a floating button once the user taps the
 * compare glyph on 2+ cards.
 */
import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Copy, X } from 'lucide-react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import type { GoalResult } from '../../services/match/goalEngine';
import type { MatchProduct } from '../../services/match/types';
import { getRuIngredientDisplayName } from '../../services/ruIngredientNames';
import { ProductImage } from './ProductImage';

const TIER_KEYS = ['budget', 'mid', 'premium', 'luxury'] as const;

interface CompareTrayProps {
  open: boolean;
  items: GoalResult[];
  language: 'ru' | 'en';
  onRemove: (id: string) => void;
  onClose: () => void;
  /**
   * «Скопировать название» — то же действие, что на карточке выдачи. Цены и
   * ссылки на магазин из сравнения убраны вместе с ними: показывать ₽/100 там,
   * где список и шторка уже молчали, значило бы нарушить «либо на всё, либо
   * нигде» (фидбек 13.10.2026) ровно на тех 14 курастных средствах, где цена
   * есть.
   */
  onCopyProduct?: (product: MatchProduct) => void;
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
      <span className="text-text-tertiary font-sans text-[13px] font-medium">{label}</span>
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
  onCopyProduct,
  onDeepCompare,
  t,
}: CompareTrayProps) {
  // Сравнение перекрывает выдачу подложкой — Escape обязан возвращать к списку.
  const dialogRef = useDialogA11y<HTMLDivElement>(open && items.length > 0, onClose);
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
          <div className="pointer-events-none fixed inset-x-0 bottom-0 z-[140] flex max-h-[88dvh] justify-center">
            <motion.div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-label={t('match.compare.title')}
              tabIndex={-1}
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', stiffness: 380, damping: 34 }}
              className="bg-surface pointer-events-auto flex w-full max-w-107 flex-col overflow-hidden rounded-t-3xl shadow-xl outline-none"
              data-testid="match-compare-tray"
            >
              <div className="border-border-light flex shrink-0 items-center justify-between border-b px-5 py-4">
                <h2 className="text-text-primary font-serif text-[18px] font-bold">
                  {t('match.compare.title')}
                </h2>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t('common.close')}
                  className="text-text-tertiary hover:text-text-primary -mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                >
                  <X size={20} />
                </button>
              </div>

              <div className="pb-safe-4 min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-5 pt-4">
                <Row label={t('match.compare.product')}>
                  <div className="flex gap-2">
                    {items.map((r) => (
                      <div key={r.product.i} className="min-w-0 flex-1 text-center">
                        <div className="bg-surface-secondary mx-auto mb-1 flex h-14 w-14 items-center justify-center overflow-hidden rounded-lg">
                          <ProductImage
                            src={r.product.img}
                            alt={r.product.n}
                            brand={r.product.b}
                            category={r.product.c[0]}
                          />
                        </div>
                        <p className="text-text-primary line-clamp-2 font-sans text-[14px] font-semibold">
                          {r.product.n}
                        </p>
                        <p className="text-text-tertiary truncate font-sans text-[13px]">
                          {r.product.b}
                        </p>
                        <button
                          onClick={() => onRemove(r.product.i)}
                          className="text-status-error mt-1 font-sans text-[13px]"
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
                            className="text-text-primary truncate text-center text-[14px]"
                          >
                            {hero ? display(hero) : t('match.compare.noData')}
                            {conc?.percent != null ? ` · ${conc.percent}%` : ''}
                          </p>
                        );
                      })}
                    </Row>

                    <Row label={t('match.compare.tier')}>
                      {items.map((r) => (
                        <span
                          key={r.product.i}
                          className="text-text-primary text-center font-sans text-[14px]"
                        >
                          {t(`match.picker.tiers.${TIER_KEYS[r.product.t]}`)}
                        </span>
                      ))}
                    </Row>

                    <Row label={t('match.compare.verdict')}>
                      {items.map((r) => (
                        <p
                          key={r.product.i}
                          className="text-text-secondary line-clamp-2 text-center text-[13px] leading-snug"
                        >
                          {r.face?.support.reason[language] ?? t('match.quick.legacyNote')}
                        </p>
                      ))}
                    </Row>

                    {onCopyProduct && (
                      /* Короткая подпись: колонка лейбла — 80 px, и полное
                         «Скопировать название средства» раздувало строку до трёх
                         линий рядом с читаемыми значениями. */
                      <Row label={t('match.search.copy.short')}>
                        {items.map((r) => (
                          <button
                            key={r.product.i}
                            type="button"
                            data-testid={`match-compare-copy-${r.product.i}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onCopyProduct(r.product);
                            }}
                            className="bg-surface-secondary text-primary flex items-center justify-center gap-1 rounded-xl px-2 py-1.5 font-sans text-[14px] font-semibold"
                          >
                            <Copy size={13} aria-hidden />
                            {t('match.search.copy.short')}
                          </button>
                        ))}
                      </Row>
                    )}

                    <p className="text-text-tertiary pt-1 text-center text-[13px] leading-snug">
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
                                ? 'bg-primary-soft text-primary mr-1 inline-block rounded px-1.5 py-0.5 font-sans text-[12px]'
                                : 'bg-surface-secondary text-text-tertiary mr-1 inline-block rounded px-1.5 py-0.5 font-sans text-[12px]'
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
                    className="bg-primary text-text-on-primary mt-4 min-h-12 w-full rounded-2xl font-sans text-[14px] font-semibold"
                  >
                    {t('match.search.compareDeep')}
                  </button>
                )}
                {onDeepCompare && items.length !== 2 && (
                  <p className="text-text-tertiary mt-3 font-sans text-[13px]">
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

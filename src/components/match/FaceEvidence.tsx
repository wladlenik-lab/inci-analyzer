import type { GoalResult } from '../../services/match/goalEngine';

/**
 * FaceEvidence — доказательная часть карточки курастного средства.
 *
 * Цен и ссылок на магазин здесь больше нет намеренно: наблюдённая цена есть у 14
 * карточек из 1427, и показывать её только этим 14 — значит заставлять человека
 * думать, что мы знаем цену всего каталога (фидбек 13.10.2026). Вместо этого
 * карточка отвечает на два вопроса: почему средство подходит и откуда это известно.
 *
 * Оценка покупателей осталась (в подробном виде): это наблюдение о товаре, а не
 * обещание купить по цене — она переживает удаление прайс-листа честно.
 */
export function FaceEvidence({
  result,
  language,
  t,
  detailed = false,
}: {
  result: GoalResult;
  language: 'ru' | 'en';
  detailed?: boolean;
  t: (key: string, params?: Record<string, unknown>) => string;
}) {
  const data = result.face;
  const product = result.product.face;
  if (!data || !product) return null;
  const date = (s: string) => new Date(s).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US');
  /** Оценки, которые действительно относятся к этому товару, а не к семейству. */
  const ratings = product.offers.filter((o) => o.rating);
  return (
    <div
      className="mt-2 space-y-2 text-left font-sans text-[12px]"
      data-testid={`match-evidence-${result.product.i}`}
    >
      <p className="text-primary font-semibold">{t(`match.quick.${data.label ?? 'verified'}`)}</p>
      {/* В списке объяснение свёрнуто до двух строк: полное — в шторке карточки,
          куда и ведёт тап. Тридцать карточек по три строки = лишние экраны. */}
      <p
        className={`text-text-primary leading-relaxed ${detailed ? '' : 'line-clamp-2'}`}
        data-testid={`match-evidence-reason-${result.product.i}`}
      >
        {data.support.reason[language]}
      </p>
      {detailed && (
        <>
          <p className="text-text-secondary">{t(`match.quick.basis.${data.support.basis}`)}</p>
          <p className="text-text-secondary">
            <strong>{t('match.quick.limits')}: </strong>
            {product.caveat[language]}
          </p>
          {ratings.map((o) => (
            <p
              key={`rating:${o.retailer}:${o.sku}`}
              className="text-text-secondary"
              data-testid={`match-rating-${result.product.i}-${o.retailer}`}
            >
              {t('match.quick.rating', {
                rating: o.rating!.value.value,
                scale: o.rating!.value.scale,
                count: o.rating!.value.count,
              })}
              {` · ${t('match.quick.observed', { date: date(o.rating!.source.checkedAt) })}`}
            </p>
          ))}
          {ratings.some((o) => o.rating!.value.scope === 'product-family') && (
            <p className="text-text-tertiary text-[10px]">{t('match.quick.pooled')}</p>
          )}
          {data.support.sources.map((s, i) => (
            <a
              key={`${s.url}:${i}`}
              href={s.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary inline-block underline"
              onClick={(e) => e.stopPropagation()}
            >
              {t('match.quick.source')} · {t('match.quick.observed', { date: date(s.checkedAt) })}
            </a>
          ))}
        </>
      )}
    </div>
  );
}

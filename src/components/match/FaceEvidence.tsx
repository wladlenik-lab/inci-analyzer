import type { GoalResult } from '../../services/match/goalEngine';
import { fresh } from '../../services/match/curatedCatalog';
import { pricePer100 } from '../../services/match/faceRanking';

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
  const offers = detailed ? product.offers : data.offer ? [data.offer] : [];
  const date = (s: string) => new Date(s).toLocaleDateString(language === 'ru' ? 'ru-RU' : 'en-US');
  const number = (n: number) =>
    new Intl.NumberFormat(language === 'ru' ? 'ru-RU' : 'en-US', {
      maximumFractionDigits: 0,
    }).format(n);
  /**
   * Дата наблюдения в списке показывается ОДИН раз — у цены (это самое
   * изменчивое). Раньше «Проверено 07.10.2026» шло отдельной строкой и у цены,
   * и у рейтинга, плюс оговорка про «семейство» отзывов: три строки из четырёх
   * на карточке рассказывали не о средстве, а о том, откуда мы его знаем.
   * В подробном виде (`detailed`) остаются все — там человек читает доказательств,
   * а не выбирает между полками.
   */
  const observed = (iso: string, show: boolean) =>
    show ? ` · ${t('match.quick.observed', { date: date(iso) })}` : '';
  return (
    <div
      className="mt-2 space-y-2 text-left font-sans text-[12px]"
      data-testid={`match-evidence-${result.product.i}`}
    >
      <p className="text-primary font-semibold">{t(`match.quick.${data.label ?? 'verified'}`)}</p>
      {/* В списке объяснение свёрнуто до трёх строк: полное — в шторке карточки,
          куда и ведёт тап. Тридцать карточек по пять строк текста = 14 экранов. */}
      <p
        className={`text-text-primary leading-relaxed ${detailed ? '' : 'line-clamp-3'}`}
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
      {offers.map((o) => (
        <div key={`${o.retailer}:${o.sku}`} className="bg-surface-secondary rounded-xl p-2.5">
          <p className="text-text-primary font-semibold">
            {o.price
              ? t('match.quick.price', {
                  price: number(o.price.value),
                  size: o.package.quantity,
                  unit: language === 'ru' ? (o.package.unit === 'ml' ? 'мл' : 'г') : o.package.unit,
                })
              : t('match.quick.priceUnknown')}
          </p>
          {o.price && (
            <p className="text-text-tertiary text-[11px]">
              {t('match.quick.per100', {
                price: number(pricePer100(o)!),
                unit: language === 'ru' ? (o.package.unit === 'ml' ? 'мл' : 'г') : o.package.unit,
              })}
              {observed(o.price.source.checkedAt, true)}
            </p>
          )}
          {(data.status === 'check-offer' ||
            !fresh(o.price?.source, 7, Date.now()) ||
            o.stock?.value !== 'in_stock' ||
            !fresh(o.stock?.source, 7, Date.now())) && (
            <p className="text-text-secondary">{t('match.quick.stale')}</p>
          )}
          {o.conditions && <p className="text-text-secondary">{o.conditions}</p>}
          {o.rating && (
            <>
              <p className="text-text-secondary">
                {t('match.quick.rating', {
                  rating: o.rating.value.value,
                  scale: o.rating.value.scale,
                  count: o.rating.value.count,
                })}
                {observed(o.rating.source.checkedAt, detailed)}
              </p>
              {o.rating.value.scope === 'product-family' && detailed && (
                <p className="text-text-tertiary text-[10px]">{t('match.quick.pooled')}</p>
              )}
            </>
          )}
          {o.bestseller && fresh(o.bestseller.source, 90, Date.now()) && (
            <p className="text-primary">
              {t('match.quick.bestseller')} ·{' '}
              {t('match.quick.observed', { date: date(o.bestseller.source.checkedAt) })}
            </p>
          )}
          <a
            href={o.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="text-primary mt-1 inline-block py-2 font-semibold underline"
            data-testid={`match-retailer-${result.product.i}-${o.retailer}`}
          >
            {t('match.quick.retailerLink', { store: t(`match.retailers.${o.retailer}`) })}
          </a>
        </div>
      ))}
    </div>
  );
}

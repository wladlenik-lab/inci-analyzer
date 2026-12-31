import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { clsx } from 'clsx';
import { ArrowRight } from 'lucide-react';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import {
  evaluateSpotlight,
  loadEditorialSpotlights,
  offlineSpotlights,
  type EvaluatedSpotlight,
  type SpotlightVerdictTier,
} from '../../services/editorialSpotlightService';
import { useCatalogPhoto } from '../../hooks/useCatalogPhoto';
import { Thumb } from '../ui';
import { TILE, type Tile } from '../ui/tiles';

const LOOK: Record<SpotlightVerdictTier, { tile: Tile; text: string }> = {
  justified: { tile: 'sage', text: 'text-status-good' },
  nuanced: { tile: 'sand', text: 'text-status-warning' },
  overhyped: { tile: 'rose', text: 'text-status-danger' },
};

/** «Хайп и состав»: громкие средства, которые прогнали через тот же разбор. */
export function HypeTops() {
  const profile = useAppStore((s) => s.profile);
  const { t } = useTranslation(profile.language);
  const [items, setItems] = useState<EvaluatedSpotlight[]>([]);

  useEffect(() => {
    let alive = true;
    const show = async (list: Parameters<typeof evaluateSpotlight>[0][]) => {
      const evaluated = await Promise.all(list.map((item) => evaluateSpotlight(item, profile)));
      if (alive && evaluated.length > 0) setItems(evaluated);
    };
    // Встроенные разборы видны сразу, свежие с сервера заменят их, когда придут.
    void show(offlineSpotlights())
      .catch(() => {})
      .then(loadEditorialSpotlights)
      .then(show)
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [profile]);

  return (
    <div className="space-y-4" data-testid="match-tops-hype-panel">
      <p className="text-text-secondary text-[14px] leading-snug">
        {t('match.tops.hypeHonestyNote')}
      </p>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        {items.length === 0
          ? Array.from({ length: 3 }, (_, i) => (
              <span
                key={i}
                aria-hidden
                className="bg-surface-secondary h-72 animate-pulse rounded-3xl"
              />
            ))
          : items.map((item) => <HypeCard key={item.spotlight.id} item={item} />)}
      </div>
    </div>
  );
}

function HypeCard({ item }: { item: EvaluatedSpotlight }) {
  const navigate = useNavigate();
  const language = useAppStore((s) => s.profile.language);
  const setCurrentAnalysis = useAppStore((s) => s.setCurrentAnalysis);
  const { t } = useTranslation(language);
  const { spotlight, verdictTier, analysis } = item;
  const photo = useCatalogPhoto(spotlight.catalogProductId);
  const look = LOOK[verdictTier];
  const en = language === 'en';
  return (
    <article
      data-testid={`hype-card-${spotlight.slug}`}
      className="bg-surface border-border-main overflow-hidden rounded-3xl border"
    >
      <div className={clsx('flex items-center gap-3 p-4', TILE[look.tile])}>
        <div className="min-w-0 flex-1">
          <p className="text-text-secondary text-[13px]">
            {t(`match.tops.trendTags.${spotlight.trendTag}`)}
          </p>
          <p
            className="text-text-primary font-serif text-[24px] leading-tight font-bold"
            data-testid={`hype-verdict-${spotlight.slug}`}
          >
            {t(`match.tops.hypeVerdict.${verdictTier}`)}
          </p>
        </div>
        <p
          className={clsx('metric-value shrink-0 font-serif text-[34px] font-bold', look.text)}
          data-testid={`hype-score-${spotlight.slug}`}
        >
          {item.score}
          <span className="text-text-secondary text-[16px]"> / 10</span>
        </p>
      </div>
      <div className="space-y-3 p-4">
        <div className="flex items-center gap-3">
          {photo?.img && (
            <Thumb src={photo.img} name={spotlight.productName} brand={spotlight.brand} />
          )}
          <div className="min-w-0">
            <p className="text-text-tertiary text-[13px]">{spotlight.brand}</p>
            <h3 className="text-text-primary text-[16px] leading-snug font-semibold">
              {spotlight.productName}
            </h3>
          </div>
        </div>
        <Fact title={t('match.tops.hypeWhyTrending')}>
          {en ? spotlight.hypeContextEn : spotlight.hypeContextRu}
        </Fact>
        <Fact title={t('match.tops.hypeInside')}>
          {en ? spotlight.editorNoteEn : spotlight.editorNoteRu}
        </Fact>
        <button
          type="button"
          data-testid={`hype-open-analysis-${spotlight.slug}`}
          onClick={() => {
            setCurrentAnalysis(analysis);
            navigate('/result');
          }}
          className="bg-primary-soft text-primary flex min-h-11 w-full items-center justify-center gap-2 rounded-full px-4 text-[15px] font-semibold"
        >
          {t('match.tops.hypeOpenAnalysis')}
          <ArrowRight size={17} aria-hidden />
        </button>
      </div>
    </article>
  );
}

const Fact = ({ title, children }: { title: string; children: string }) => (
  <div>
    <p className="text-text-primary text-[14px] font-semibold">{title}</p>
    <p className="text-text-secondary mt-0.5 text-[14px] leading-relaxed">{children}</p>
  </div>
);

import { clsx } from 'clsx';
import { useNavigate } from 'react-router';
import { useTranslation } from '../../i18n';
import { useAppStore } from '../../store';
import { TILE, type Tile } from '../ui/tiles';
import { ToolArt, type ToolId } from './ToolArt';

const TOOLS: { id: ToolId; tile: Tile; to: string; state?: object }[] = [
  { id: 'compare', tile: 'sage', to: '/compare' },
  { id: 'glossary', tile: 'sky', to: '/search' },
  { id: 'advice', tile: 'sand', to: '/profile', state: { advice: true } },
  { id: 'wishlist', tile: 'rose', to: '/cosmeticbag?tab=wishlist' },
];

/** То, чем пользуются время от времени. Раньше лежало в глубине других разделов. */
export function ToolTiles() {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const navigate = useNavigate();
  return (
    <section aria-label={String(t('home.tools.title'))}>
      <h2 className="text-text-primary mb-3 font-serif text-[21px] font-bold">
        {t('home.tools.title')}
      </h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {TOOLS.map(({ id, tile, to, state }) => (
          <button
            key={id}
            type="button"
            data-testid={`home-tool-${id}`}
            onClick={() => navigate(to, { state })}
            className={clsx(
              'flex flex-col overflow-hidden rounded-3xl p-4 pt-3 text-left',
              TILE[tile],
            )}
          >
            <ToolArt id={id} className="h-20 w-full self-center" />
            <span className="text-text-primary mt-2 text-[15px] leading-tight font-semibold">
              {t(`home.tools.${id}.title`)}
            </span>
            <span className="text-text-secondary mt-1 text-[13px] leading-snug">
              {t(`home.tools.${id}.text`)}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

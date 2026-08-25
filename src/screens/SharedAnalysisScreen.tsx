import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router';
import { FlaskConical, Star, Calendar, LogIn } from 'lucide-react';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { getSharedAnalysisById } from '../services';
import { getAnalysis as idbGetAnalysis } from '../services/analysisDb';
import { BAND_STYLE, getNarrativeBand } from '../services/narrative';
import { clsx } from 'clsx';

interface PreviewPayload {
  id: string;
  title: string;
  score: number;
  date: string;
}

/** Metadata returned from the remote shared_analysis table. */
interface RemoteMetadata {
  id: string;
  productTypeRu: string;
  overallScore: number;
}

function decodePreview(search: string): PreviewPayload | null {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('p');
    if (!raw) return null;
    const decoded = decodeURIComponent(atob(raw));
    return JSON.parse(decoded) as PreviewPayload;
  } catch {
    return null;
  }
}

export function SharedAnalysisScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { setCurrentAnalysis, isAuthenticated, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [isLoading, setIsLoading] = useState(true);
  const [remoteMeta, setRemoteMeta] = useState<RemoteMetadata | null>(null);

  const preview = useMemo(() => decodePreview(searchParams.toString()), [searchParams]);

  useEffect(() => {
    let active = true;

    async function resolveSharedAnalysis() {
      if (!id) {
        if (active) setIsLoading(false);
        return;
      }

      const localMatch = await idbGetAnalysis(id);
      if (localMatch) {
        setCurrentAnalysis(localMatch);
        navigate(`/result/${id}`, { replace: true });
        return;
      }

      const remoteMatch = await getSharedAnalysisById(id);
      if (!active) return;

      if (remoteMatch) {
        // Store metadata so we can render a preview card even without
        // the full analysis (which lives only in the owner's IndexedDB).
        setRemoteMeta({
          id: remoteMatch.id,
          productTypeRu: remoteMatch.productTypeRu,
          overallScore: remoteMatch.overallScore,
        });
        setIsLoading(false);
        return;
      }

      setIsLoading(false);
    }

    resolveSharedAnalysis().catch(() => {
      if (active) {
        setIsLoading(false);
      }
    });

    return () => {
      active = false;
    };
  }, [id, navigate, setCurrentAnalysis]);

  // Build a display payload preferring URL-embedded preview, then remote metadata.
  const displayPayload = useMemo(() => {
    if (preview) return preview;
    if (remoteMeta) {
      return {
        id: remoteMeta.id,
        title: remoteMeta.productTypeRu || 'Product',
        score: remoteMeta.overallScore,
        date: new Date().toISOString(),
      };
    }
    return null;
  }, [preview, remoteMeta]);

  if (isLoading) {
    return (
      <div className="bg-background flex flex-1 flex-col items-center justify-center px-6 text-center">
        <div className="text-primary animate-pulse">{t('result.sharedLoading')}</div>
      </div>
    );
  }

  return (
    <div className="bg-background flex flex-1 flex-col items-center justify-center px-6 text-center">
      {displayPayload ? (
        <>
          <div className="bg-primary-light border-primary/20 mb-4 flex h-20 w-20 items-center justify-center rounded-3xl border shadow-sm">
            <Star size={32} className="text-primary" />
          </div>
          <h2 className="text-text-primary mb-1 font-sans text-[20px] font-semibold">
            {displayPayload.title}
          </h2>
          <div className="text-text-secondary mb-1 flex items-center gap-2">
            <Calendar size={14} />
            <span className="font-sans text-[13px]">
              {(() => {
                const d = new Date(displayPayload.date);
                return isNaN(d.getTime())
                  ? ''
                  : d.toLocaleDateString(profile.language === 'ru' ? 'ru-RU' : 'en-US');
              })()}
            </span>
          </div>
          <div
            className={clsx(
              'mt-3 mb-6 w-full max-w-65 rounded-3xl border border-black/5 p-5 shadow-sm bg-linear-to-b',
              BAND_STYLE[getNarrativeBand(displayPayload.score)].heroBg,
            )}
          >
            <p className="mb-1 font-sans text-[10px] font-semibold tracking-[1.5px] uppercase opacity-60">
              {t('narrative.verdictLabel')}
            </p>
            <div className="flex items-baseline justify-center gap-1">
              <span
                className={clsx(
                  'font-serif text-[42px] leading-none font-bold',
                  BAND_STYLE[getNarrativeBand(displayPayload.score)].headline,
                )}
              >
                {displayPayload.score}
              </span>
              <span className="text-text-tertiary font-sans text-[16px]">/10</span>
            </div>
          </div>

          <div className="w-full max-w-70 space-y-3">
            {!isAuthenticated ? (
              <button
                type="button"
                onClick={() => navigate('/login')}
                className="bg-primary flex h-12 w-full items-center justify-center gap-2 rounded-xl font-sans text-[14px] font-semibold text-white active:opacity-90"
              >
                <LogIn size={16} />
                {t('result.sharedLoginToView')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/input')}
                className="bg-primary flex h-12 w-full items-center justify-center gap-2 rounded-xl font-sans text-[14px] font-semibold text-white active:opacity-90"
              >
                {t('result.sharedAnalyzeOwn')}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/')}
              className="bg-surface border-border-main text-text-primary h-11 w-full rounded-xl border font-sans text-[14px] font-medium active:opacity-80"
            >
              {t('result.sharedGoHome')}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="bg-primary-light border-primary/20 mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border">
            <FlaskConical size={28} className="text-primary" />
          </div>
          <h2 className="text-text-primary mb-2 font-sans text-[18px] font-semibold">
            {t('result.sharedNotFound')}
          </h2>
          <p className="text-text-secondary mb-5 font-sans text-[14px]">
            {t('result.sharedNotFoundDesc')}
          </p>
          <button
            type="button"
            onClick={() => navigate('/')}
            className="bg-primary h-11 rounded-xl px-5 font-sans text-[14px] font-semibold text-white"
          >
            {t('result.sharedGoHome')}
          </button>
        </>
      )}
    </div>
  );
}

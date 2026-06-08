import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { FlaskConical, Star, Calendar, LogIn } from "lucide-react";
import { useAppStore } from "../store";
import { useTranslation } from "../i18n";
import { getSharedAnalysisById } from "../services";

interface PreviewPayload {
  id: string;
  title: string;
  score: number;
  date: string;
}

function decodePreview(search: string): PreviewPayload | null {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get("p");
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
  const { history, setCurrentAnalysis, isAuthenticated, profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [isLoading, setIsLoading] = useState(true);
  const [resolvedFromRemote, setResolvedFromRemote] = useState(false);

  const preview = useMemo(() => decodePreview(searchParams.toString()), [searchParams]);

  useEffect(() => {
    let active = true;

    async function resolveSharedAnalysis() {
      if (!id) {
        if (active) setIsLoading(false);
        return;
      }

      const localMatch = history.find((item) => item.id === id);
      if (localMatch) {
        setCurrentAnalysis(localMatch);
        navigate(`/result/${id}`, { replace: true });
        return;
      }

      const remoteMatch = await getSharedAnalysisById(id);
      if (!active) return;

      if (remoteMatch) {
        setCurrentAnalysis(remoteMatch);
        setResolvedFromRemote(true);
        navigate(`/result/${remoteMatch.id}`, { replace: true });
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
  }, [history, id, navigate, setCurrentAnalysis]);

  const found = id ? history.some((item) => item.id === id) : false;
  if (found || resolvedFromRemote) return null;

  if (isLoading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center px-6 text-center bg-background">
        <div className="animate-pulse text-primary">{t('result.sharedLoading')}</div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 text-center bg-background">
      {preview ? (
        <>
          <div className="w-20 h-20 rounded-3xl bg-primary-light border border-primary/20 flex items-center justify-center mb-4 shadow-sm">
            <Star size={32} className="text-primary" />
          </div>
          <h2 className="font-sans font-semibold text-[20px] text-text-primary mb-1">
            {preview.title}
          </h2>
          <div className="flex items-center gap-2 text-text-secondary mb-1">
            <Calendar size={14} />
            <span className="font-sans text-[13px]">
              {(() => {
                const d = new Date(preview.date);
                return isNaN(d.getTime()) ? "" : d.toLocaleDateString(profile.language === 'ru' ? 'ru-RU' : 'en-US');
              })()}
            </span>
          </div>
          <div className="mt-3 mb-6 w-full max-w-[260px] bg-surface border border-border-main rounded-2xl p-5 shadow-sm">
            <p className="font-sans text-[13px] text-text-tertiary mb-1">{t('result.overallScore')}</p>
            <div className="flex items-baseline justify-center gap-1">
              <span className="font-serif font-bold text-[42px] text-primary leading-none">
                {preview.score}
              </span>
              <span className="font-sans text-[16px] text-text-tertiary">/10</span>
            </div>
          </div>

          <div className="w-full max-w-[280px] space-y-3">
            {!isAuthenticated ? (
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="w-full h-12 rounded-xl bg-primary text-white font-sans font-semibold text-[14px] flex items-center justify-center gap-2 active:opacity-90"
              >
                <LogIn size={16} />
                {t('result.sharedLoginToView')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate("/input")}
                className="w-full h-12 rounded-xl bg-primary text-white font-sans font-semibold text-[14px] flex items-center justify-center gap-2 active:opacity-90"
              >
                {t('result.sharedAnalyzeOwn')}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate("/")}
              className="w-full h-11 rounded-xl bg-surface border border-border-main text-text-primary font-sans font-medium text-[14px] active:opacity-80"
            >
              {t('result.sharedGoHome')}
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="w-16 h-16 rounded-2xl bg-primary-light border border-primary/20 flex items-center justify-center mb-4">
            <FlaskConical size={28} className="text-primary" />
          </div>
          <h2 className="font-sans font-semibold text-[18px] text-text-primary mb-2">
            {t('result.sharedNotFound')}
          </h2>
          <p className="font-sans text-[14px] text-text-secondary mb-5">
            {t('result.sharedNotFoundDesc')}
          </p>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="h-11 px-5 rounded-xl bg-primary text-white font-sans font-semibold text-[14px]"
          >
            {t('result.sharedGoHome')}
          </button>
        </>
      )}
    </div>
  );
}

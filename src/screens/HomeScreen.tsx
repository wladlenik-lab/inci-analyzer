import { lazy, Suspense, useState } from 'react';
import { ClipboardPaste, Droplets, Loader2 } from 'lucide-react';
import { useNavigate } from 'react-router';
import { HomeSearch } from '../components/home/HomeSearch';
import { NoticeBanner } from '../components/home/NoticeBanner';
import { ToolTiles } from '../components/home/ToolTiles';
import { ForYou } from '../components/match/ForYou';
import { IconButton } from '../components/ui';
import { useAnalyzeEntry } from '../hooks/useAnalyzeEntry';
import { useTranslation } from '../i18n';
import { useAppStore } from '../store';

// Островок тянет за собой движок ухода: первый показ экрана его не ждёт.
const CareIsland = lazy(() =>
  import('../components/care/CareIsland').then((m) => ({ default: m.CareIsland })),
);

export function HomeScreen() {
  const language = useAppStore((s) => s.profile.language);
  const showCare = useAppStore((s) => s.profile.homeCare !== false);
  const updateProfile = useAppStore((s) => s.updateProfile);
  const addToast = useAppStore((s) => s.addToast);
  const { t } = useTranslation(language);
  const navigate = useNavigate();
  const { openAnalyzer, pasteAndAnalyze } = useAnalyzeEntry();
  const [pasting, setPasting] = useState(false);

  const hideCare = () => {
    updateProfile({ homeCare: false });
    addToast(String(t('care.island.hidden')), 'info', 6000, {
      label: String(t('care.island.restore')),
      onClick: () => updateProfile({ homeCare: true }),
    });
  };

  return (
    <div
      className="momentum-scroll scroll-stable bg-background min-h-0 flex-1 overflow-y-auto pb-8 lg:pb-10"
      data-testid="home-screen"
    >
      <div className="mx-auto w-full max-w-4xl px-5">
        <header className="pt-safe-5 flex min-h-11 items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="heading-editorial text-text-primary text-[28px] leading-tight">
              INCI Analyzer
            </h1>
            <p className="text-text-secondary mt-0.5 text-[14px]">{t('home.welcome')}</p>
          </div>
          {!showCare && (
            <IconButton
              icon={Droplets}
              label={t('care.title')}
              data-testid="home-care-shortcut"
              onClick={() => navigate('/cosmeticbag')}
            />
          )}
        </header>

        <div className="bg-surface border-border-light mt-4 rounded-[28px] border p-4">
          <HomeSearch />
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={openAnalyzer}
              data-testid="home-universal-cta"
              className="bg-primary text-text-on-primary flex h-12 flex-[1_0_auto] items-center justify-center rounded-2xl px-2.5 text-[14px] font-semibold"
            >
              {t('home.universalAnalysis')}
            </button>
            <button
              type="button"
              data-testid="home-paste"
              disabled={pasting}
              onClick={() => {
                setPasting(true);
                void pasteAndAnalyze().finally(() => setPasting(false));
              }}
              aria-label={String(t('home.pasteLabel'))}
              className="bg-primary-soft text-primary flex h-12 flex-[1_0_auto] items-center justify-center gap-1.5 rounded-2xl px-2.5 text-[14px] font-semibold"
            >
              {pasting ? (
                <Loader2 size={18} className="animate-spin" aria-hidden />
              ) : (
                <ClipboardPaste size={18} aria-hidden />
              )}
              {t('home.paste')}
            </button>
          </div>
        </div>

        <div className="mt-5 space-y-7">
          <NoticeBanner />
          {showCare && (
            <Suspense
              fallback={
                <div
                  className="bg-surface-secondary h-36 animate-pulse rounded-[28px]"
                  aria-hidden
                />
              }
            >
              <CareIsland onHide={hideCare} />
            </Suspense>
          )}
          <ForYou place="home" />
          <ToolTiles />
        </div>
      </div>
    </div>
  );
}

import { useState, useEffect } from 'react';
import { User } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import { useTranslation } from '../i18n';
import { SkinProfileSection } from './profile/sections/SkinProfileSection';
import { AnalysisSettingsSection } from './profile/sections/AnalysisSettingsSection';
import { AppSection } from './profile/sections/AppSection';
import { AboutSection } from './profile/sections/AboutSection';
import { SubscriptionSection } from './profile/sections/SubscriptionSection';
import { VersionFooter } from './profile/sections/VersionFooter';
import { LegalModal } from './profile/modals/LegalModal';
import { FeedbackModal } from './profile/modals/FeedbackModal';
import { RatingModal } from './profile/modals/RatingModal';
import { KnowledgeBaseModal } from './profile/modals/KnowledgeBaseModal';
import { WhatsNewModal } from './profile/modals/WhatsNewModal';
import { StrictModeModal } from './profile/modals/StrictModeModal';
import { ClearCacheModal } from './profile/modals/ClearCacheModal';
import { ProblemsModal } from './profile/modals/ProblemsModal';
import { LeavingAppModal } from './profile/modals/LeavingAppModal';

/**
 * Profile screen — orchestrator only.
 *
 * The visual sections live in ``src/screens/profile/sections`` and the
 * modals in ``src/screens/profile/modals``.  This file owns the modal
 * open/close state and wires the children to the store; behaviour
 * matches the previous monolithic implementation 1:1.
 */
export function ProfileScreen() {
  const { profile, updateProfile, addToast } = useAppStore();
  const { t } = useTranslation(profile.language);

  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);
  const [problemsModalOpen, setProblemsModalOpen] = useState(false);
  const [clearCacheModalOpen, setClearCacheModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [knowledgeBaseModalOpen, setKnowledgeBaseModalOpen] = useState(false);
  const [whatsNewModalOpen, setWhatsNewModalOpen] = useState(false);
  const [leavingAppOpen, setLeavingAppOpen] = useState(false);
  const [strictModeModalOpen, setStrictModeModalOpen] = useState(false);
  // ``cacheSize`` is computed for parity with the previous implementation
  // — read by the (currently unused) clear-cache flow.
  const [, setCacheSize] = useState('0 MB');

  useEffect(() => {
    let size = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key) {
        size += localStorage.getItem(key)?.length || 0;
      }
    }
    const mb = (size * 2) / (1024 * 1024);
    setCacheSize(`${mb.toFixed(2)} MB`);
  }, []);

  return (
    <div className="flex-1 flex flex-col bg-background relative overflow-y-auto pb-24 min-h-0">
      <div className="bg-surface pt-safe px-4 pb-5 border-b border-border-light shrink-0 relative">
        <div className="pt-4">
          <h1 className="font-serif font-bold text-[28px] text-text-primary mb-1">{t('profile.title')}</h1>
          <p className="font-sans text-[14px] text-text-tertiary">{t('profile.subtitle')}</p>
        </div>
        <div className="absolute right-4 bottom-5 w-[52px] h-[52px] rounded-full bg-primary-light border-2 border-primary flex items-center justify-center">
          <User size={26} className="text-primary" />
        </div>
      </div>

      <SkinProfileSection
        profile={profile}
        updateProfile={updateProfile}
        t={t}
        onAddProblems={() => setProblemsModalOpen(true)}
      />

      <AnalysisSettingsSection
        profile={profile}
        updateProfile={updateProfile}
        t={t}
        onEnableStrictMode={() => setStrictModeModalOpen(true)}
      />

      <AppSection profile={profile} updateProfile={updateProfile} t={t} />

      <AboutSection
        profile={profile}
        t={t}
        onOpenLegal={(which) => setLegalModal(which)}
        onOpenFeedback={() => setFeedbackModalOpen(true)}
        onOpenRating={() => setRatingModalOpen(true)}
        onOpenKnowledgeBase={() => setKnowledgeBaseModalOpen(true)}
        onOpenWhatsNew={() => setWhatsNewModalOpen(true)}
      />

      <SubscriptionSection profile={profile} t={t} onOpenLeavingApp={() => setLeavingAppOpen(true)} />

      <VersionFooter t={t} />

      <LegalModal which={legalModal} onClose={() => setLegalModal(null)} t={t} />

      <FeedbackModal open={feedbackModalOpen} onClose={() => setFeedbackModalOpen(false)} profile={profile} t={t} />

      <RatingModal
        open={ratingModalOpen}
        onClose={() => setRatingModalOpen(false)}
        onOpenFeedback={() => setFeedbackModalOpen(true)}
        profile={profile}
        t={t}
      />

      <KnowledgeBaseModal
        open={knowledgeBaseModalOpen}
        onClose={() => setKnowledgeBaseModalOpen(false)}
        profile={profile}
        t={t}
      />

      <WhatsNewModal open={whatsNewModalOpen} onClose={() => setWhatsNewModalOpen(false)} t={t} />

      <StrictModeModal
        open={strictModeModalOpen}
        onClose={() => setStrictModeModalOpen(false)}
        onConfirm={() => {
          updateProfile({ strictMode: true });
          setStrictModeModalOpen(false);
        }}
        profile={profile}
        t={t}
      />

      <ClearCacheModal
        open={clearCacheModalOpen}
        onClose={() => setClearCacheModalOpen(false)}
        onConfirm={() => {
          setCacheSize('0 MB');
          setClearCacheModalOpen(false);
        }}
        profile={profile}
        t={t}
      />

      <ProblemsModal
        open={problemsModalOpen}
        onClose={() => setProblemsModalOpen(false)}
        initialConcerns={profile.concerns}
        onSave={(concerns) => {
          updateProfile({ concerns });
          setProblemsModalOpen(false);
        }}
        t={t}
      />

      <LeavingAppModal
        open={leavingAppOpen}
        onClose={() => setLeavingAppOpen(false)}
        profile={profile}
        onCopyToast={(msg) => addToast(msg, 'success')}
      />
    </div>
  );
}

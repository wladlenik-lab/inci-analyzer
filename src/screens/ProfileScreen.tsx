import { useState } from 'react';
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
import { ProblemsModal } from './profile/modals/ProblemsModal';

/**
 * Profile screen — orchestrator only.
 *
 * Sections live in ``src/screens/profile/sections`` and modals in
 * ``src/screens/profile/modals``.  This file owns the modal open/close
 * state and wires the children to the store.
 *
 * PR-I trimmed obsolete UI: the strict-mode warning modal, the leaving-app
 * confirmation, the knowledge-base sheet, the what's-new sheet, the
 * conflicts toggle, and the concentration units row were all removed
 * (see TZ §2).
 */
export function ProfileScreen() {
  const { profile, updateProfile } = useAppStore();
  const { t } = useTranslation(profile.language);

  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);
  const [problemsModalOpen, setProblemsModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [ratingModalOpen, setRatingModalOpen] = useState(false);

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

      <AnalysisSettingsSection profile={profile} updateProfile={updateProfile} t={t} />

      <AppSection profile={profile} updateProfile={updateProfile} t={t} />

      <AboutSection
        profile={profile}
        t={t}
        onOpenLegal={(which) => setLegalModal(which)}
        onOpenFeedback={() => setFeedbackModalOpen(true)}
        onOpenRating={() => setRatingModalOpen(true)}
      />

      <SubscriptionSection profile={profile} t={t} />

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
    </div>
  );
}

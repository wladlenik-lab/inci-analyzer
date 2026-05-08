import { useState } from 'react';
import { Star, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { clsx } from 'clsx';
import type { UserProfile } from '../../../types';

type Translator = (key: string) => any;

interface Props {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  t: Translator;
}

/**
 * Bottom-sheet feedback form with rating, topic chips, message and email.
 * Submitting opens a ``mailto:`` link populated with the form fields.
 */
export function FeedbackModal({ open, onClose, profile, t }: Props) {
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackTopic, setFeedbackTopic] = useState<'bug' | 'idea' | 'question' | 'other'>('bug');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackEmail, setFeedbackEmail] = useState('');

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/40 z-[70] backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed bottom-0 left-0 right-0 bg-background rounded-t-[24px] z-[80] h-[90vh] flex flex-col"
          >
            <div className="pt-2 pb-4 shrink-0 px-4 flex justify-between items-center border-b border-border-light">
              <div className="w-8" />
              <h3 className="font-sans font-semibold text-[17px] text-text-primary text-center">{t('profile.feedbackTitle')}</h3>
              <button onClick={onClose} className="p-2 active:opacity-50">
                <X size={20} className="text-text-tertiary" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
              <div className="flex justify-center gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    onClick={() => {
                      if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                      setFeedbackRating(star);
                    }}
                    className="p-1 active:scale-90 transition-transform"
                  >
                    <Star
                      size={36}
                      className={star <= feedbackRating ? 'fill-[#FFC107] text-[#FFC107]' : 'fill-[#E8E8E4] text-[#E8E8E4]'}
                    />
                  </button>
                ))}
              </div>

              <div>
                <span className="font-sans font-medium text-[14px] text-text-primary mb-2 block">{t('profile.feedbackTopic')}</span>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'bug', label: t('profile.topics.bug') },
                    { id: 'idea', label: t('profile.topics.idea') },
                    { id: 'question', label: t('profile.topics.question') },
                    { id: 'other', label: t('profile.topics.other') },
                  ].map((topic) => (
                    <button
                      key={topic.id}
                      onClick={() => {
                        if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                        setFeedbackTopic(topic.id as any);
                      }}
                      className={clsx(
                        'px-4 py-2 rounded-full font-sans font-medium text-[14px] transition-colors',
                        feedbackTopic === topic.id ? 'bg-primary text-white' : 'bg-[#F5F5F0] text-[#666666]',
                      )}
                    >
                      {topic.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="font-sans font-medium text-[14px] text-text-primary mb-2 block">{t('profile.feedbackMessage')}</span>
                <textarea
                  value={feedbackMessage}
                  onChange={(e) => setFeedbackMessage(e.target.value)}
                  placeholder={t('profile.feedbackMessagePlaceholder')}
                  className="w-full min-h-[120px] p-3 bg-surface border-[1.5px] border-[#E8E8E4] rounded-xl font-sans text-[14px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-primary resize-none"
                />
              </div>

              <div>
                <span className="font-sans font-medium text-[14px] text-text-primary mb-2 block">{t('profile.feedbackEmail')}</span>
                <input
                  type="email"
                  value={feedbackEmail}
                  onChange={(e) => setFeedbackEmail(e.target.value)}
                  placeholder={t('profile.feedbackEmailPlaceholder')}
                  className="w-full h-12 px-3 bg-surface border-[1.5px] border-[#E8E8E4] rounded-xl font-sans text-[14px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-primary"
                />
              </div>
            </div>

            <div className="p-4 bg-background/90 backdrop-blur-sm border-t border-border-light pb-safe">
              <button
                onClick={() => {
                  if (profile.haptics && navigator.vibrate) navigator.vibrate(15);
                  const subject = encodeURIComponent(`[INCI Analyzer] [${feedbackTopic}]: [${feedbackRating}]★`);
                  const body = encodeURIComponent(
                    `${t('profile.rating')}: ${feedbackRating}\n${t('profile.feedbackTopic')}: ${feedbackTopic}\n\n${feedbackMessage}\n\n${t('profile.feedbackEmail')}: ${feedbackEmail}\n${t('profile.version')}`,
                  );
                  window.location.href = `mailto:support@incianalyzer.app?subject=${subject}&body=${body}`;
                  onClose();
                }}
                disabled={feedbackRating === 0}
                className="w-full h-[52px] bg-primary text-white rounded-2xl font-sans font-semibold text-[16px] active:scale-[0.98] transition-transform disabled:opacity-50 disabled:active:scale-100"
              >
                {t('profile.send')}
              </button>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

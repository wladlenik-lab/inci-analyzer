import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { Send, ChevronLeft, BookOpen } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore } from '../store';
import { askSpiritAssistant, analyzeRoutineWithProfile } from '../services';
import { SpiritChatMessage } from '../types';
import { useTranslation } from '../i18n';
import { SpiritIcon } from '../components/spirit/SpiritIcon';
import { ChatMessage } from '../components/spirit/ChatMessage';
import { QuickPrompts } from '../components/spirit/QuickPrompts';
import { ProgressDiary } from '../components/spirit/ProgressDiary';
import { GuestPrompt } from '../components/auth/GuestPrompt';

export function ProgressScreen() {
  const { profile, cosmeticBag, addToast, isAuthenticated } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [question, setQuestion] = useState('');
  const [lastSentAt, setLastSentAt] = useState(0);
  const [messages, setMessages] = useState<SpiritChatMessage[]>([]);
  const viewportRef = useRef<HTMLDivElement>(null);
  
  const [routineAnalysis, setRoutineAnalysis] = useState<any>(null);

  useEffect(() => {
    if (cosmeticBag.length > 0) {
      analyzeRoutineWithProfile(cosmeticBag, profile).then(setRoutineAnalysis);
    }
  }, [cosmeticBag, profile]);

  // Seasonal context calculation (Sync with routineProfileAnalysis)
  const seasonalNotes = useMemo(() => {
    const month = new Date().getMonth();
    const notes: string[] = [];
    if (month === 11 || month === 0 || month === 1) {
      notes.push(t("cosmeticBag.seasonalWinterDryness"), t("cosmeticBag.seasonalWinterBarrier"));
    } else if (month >= 2 && month <= 4) {
      notes.push(t("cosmeticBag.seasonalSpringUv"), t("cosmeticBag.seasonalSpringTexture"));
    } else if (month >= 5 && month <= 7) {
      notes.push(t("cosmeticBag.seasonalSummerProtection"), t("cosmeticBag.seasonalSummerAntioxidants"));
    } else {
      notes.push(t("cosmeticBag.seasonalAutumnRecovery"), t("cosmeticBag.seasonalAutumnActives"));
    }
    return notes;
  }, [t]);

  const [spiritState, setSpiritState] = useState<'idle' | 'active' | 'typing' | 'thinking'>('idle');
  const [activeTab, setActiveTab] = useState<'spirit' | 'diary'>('spirit');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 120)}px`;
    }
  }, [question]);

  // Update spirit state based on loading
  useEffect(() => {
    if (isLoading) {
      setSpiritState('typing');
    } else if (messages.length > 0) {
      setSpiritState('active');
    } else {
      setSpiritState('idle');
    }
  }, [isLoading, messages.length]);

  const sendQuestion = useCallback(async (value?: string) => {
    const prompt = (value ?? question).trim();
    if (!prompt || isLoading) return;

    const now = Date.now();
    if (now - lastSentAt < 1200) {
      addToast(t('spirit.tooFast'), 'warning');
      return;
    }
    setLastSentAt(now);

    const userMessage: SpiritChatMessage = {
      id: `u_${now}`,
      role: 'user',
      content: prompt,
      createdAt: new Date().toISOString(),
    };
    
    const assistantId = `a_${Date.now()}`;
    const initialAssistantMessage: SpiritChatMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage, initialAssistantMessage]);
    setQuestion('');
    setIsLoading(true);
    setSpiritState('thinking');

    try {
      const result = await askSpiritAssistant(
        prompt, 
        profile, 
        messages, // Send history
        cosmeticBag,
        seasonalNotes,
        routineAnalysis,
        (chunkText) => {
          setMessages((prev) => {
            const newMessages = [...prev];
            const lastMessage = newMessages[newMessages.length - 1];
            if (lastMessage && lastMessage.id === assistantId) {
              lastMessage.content += chunkText;
            }
            return newMessages;
          });
          setSpiritState('typing');
          setTimeout(() => {
            viewportRef.current?.scrollTo({ top: viewportRef.current.scrollHeight, behavior: 'smooth' });
          }, 10);
        }
      );
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId ? { ...m, source: result.source } : m,
        ),
      );
    } catch (e) {
      if (import.meta.env.DEV) {
        console.error(e);
      }
      addToast(t('spirit.error'), 'error');
      // Remove the empty assistant message on error
      setMessages((prev) => prev.filter(m => m.id !== assistantId));
    } finally {
      setIsLoading(false);
      setSpiritState('active');
    }
  }, [question, isLoading, lastSentAt, profile, messages, addToast, t]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendQuestion();
    }
  };

  const handleQuickPrompt = (prompt: string) => {
    setQuestion(prompt);
    setTimeout(() => sendQuestion(prompt), 100);
  };

  return (
    <div className="flex-1 bg-background min-h-0 relative overflow-hidden">
      {/* Landing State */}
      <AnimatePresence mode="wait">
        {!isChatOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="h-full flex flex-col"
          >
            {/* Tabs */}
            <div className="flex items-center justify-center gap-2 pt-6 pb-2 px-6">
              <button
                onClick={() => setActiveTab('spirit')}
                className={`px-4 py-2 rounded-xl text-[13px] font-medium transition-all ${
                  activeTab === 'spirit'
                    ? 'bg-primary text-white shadow-md shadow-primary/20'
                    : 'bg-surface text-text-secondary border border-border-main'
                }`}
              >
                Spirit AI
              </button>
              <button
                onClick={() => setActiveTab('diary')}
                className={`px-4 py-2 rounded-xl text-[13px] font-medium transition-all flex items-center gap-1.5 ${
                  activeTab === 'diary'
                    ? 'bg-primary text-white shadow-md shadow-primary/20'
                    : 'bg-surface text-text-secondary border border-border-main'
                }`}
              >
                <BookOpen size={14} />
                {t('spirit.diaryTab')}
              </button>
            </div>

            <GuestPrompt context="diary" dismissible={false} />

            {activeTab === 'spirit' && (
              <div className="mx-5 mt-3 mb-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12px] text-amber-900 leading-relaxed">
                {t('spirit.localModeBanner')}
              </div>
            )}

            {activeTab === 'diary' ? (
              <ProgressDiary />
            ) : (
              <div className="flex-1 flex items-center justify-center px-6">
                <div className="w-full max-w-[320px] flex flex-col items-center text-center">
                  {/* Animated Spirit Icon */}
                  <motion.div
                    className="relative mb-6"
                    animate={{
                      y: [0, -8, 0],
                    }}
                    transition={{
                      duration: 3,
                      repeat: Infinity,
                      ease: "easeInOut"
                    }}
                  >
                    <div className="w-24 h-24 rounded-3xl bg-primary/10 flex items-center justify-center relative">
                      <SpiritIcon state={spiritState} size={56} />
                      {/* Glow effect */}
                      <div className="absolute inset-0 rounded-3xl bg-primary/5 blur-xl" />
                    </div>
                  </motion.div>

                  <h1 className="text-[26px] font-bold text-text-primary font-serif">
                    {t('spirit.title')}
                  </h1>
                  <p className="mt-3 text-[14px] text-text-secondary leading-relaxed max-w-[280px]">
                    {t('spirit.subtitle') || 'Твой персональный консультант по косметическим ингредиентам'}
                  </p>

                  {/* Quick Prompts on Landing */}
                  <div className="mt-6 w-full">
                    <QuickPrompts
                      onSelect={handleQuickPrompt}
                      skinType={profile.skinType}
                    />
                  </div>

                  <motion.button
                    onClick={() => setIsChatOpen(true)}
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    className="mt-8 h-14 px-8 rounded-2xl bg-primary text-white font-semibold text-[16px]
                             flex items-center gap-3 active:opacity-90 w-full justify-center shadow-lg shadow-primary/20"
                  >
                    <SpiritIcon state="active" size={22} />
                    {t('spirit.openChat') || 'Начать диалог'}
                  </motion.button>

                  <p className="mt-4 text-[11px] text-text-tertiary max-w-[260px] leading-relaxed">
                    {t('spirit.disclaimer') || 'Спирит отвечает только на вопросы о косметике и ингредиентах. Не заменяет консультацию врача.'}
                  </p>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Chat Interface */}
      <AnimatePresence>
        {isChatOpen && (
          <motion.div 
            initial={{ opacity: 0, x: '100%' }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: '100%' }}
            transition={{ type: 'spring', damping: 25, stiffness: 200 }}
            className="fixed inset-0 bg-background z-100 flex flex-col"
          >
            {/* Header */}
            <div className="h-14 px-4 border-b border-border-main/60 flex items-center justify-between bg-surface/50 backdrop-blur-sm">
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => setIsChatOpen(false)}
                  className="w-9 h-9 rounded-xl bg-surface-secondary flex items-center justify-center hover:bg-primary-light transition-colors"
                >
                  <ChevronLeft size={18} className="text-text-secondary" />
                </button>
                <div className="flex items-center gap-2">
                  <SpiritIcon state={spiritState} size={24} />
                  <div>
                    <div className="text-[15px] font-semibold text-text-primary">
                      {t('spirit.chatTitle') || 'Спирит'}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-text-tertiary">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                      {t('spirit.chatSubtitleLocal')}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Messages Area */}
            <div 
              ref={viewportRef} 
              className="flex-1 overflow-y-auto px-4 py-4 space-y-1 scroll-smooth"
            >
              {/* Welcome Card */}
              {messages.length === 0 && (
                <motion.div 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-2xl border border-border-main bg-surface p-5 mb-4"
                >
                  <div className="flex items-center gap-2 mb-3">
                    <SpiritIcon state="active" size={20} />
                    <span className="font-semibold text-text-primary">{t('spirit.welcomeTitle') || 'Привет!'}</span>
                  </div>
                  <p className="text-[13px] text-text-secondary leading-relaxed">
                    {t('spirit.welcome')}
                  </p>
                  <p className="mt-2 text-[12px] text-text-tertiary leading-relaxed">
                    {t('spirit.localModeTopics')}
                  </p>
                  <QuickPrompts 
                    onSelect={handleQuickPrompt}
                    skinType={profile.skinType}
                  />
                </motion.div>
              )}

              {/* Messages */}
              {messages.map((msg) => (
                <ChatMessage 
                  key={msg.id} 
                  message={msg}
                  onBookmark={(content) => {
                    addToast(t('spirit.savedFavorite'), 'success');
                    // TODO: Implement bookmark storage
                  }}
                />
              ))}

              {/* Typing Indicator */}
              {isLoading && (
                <ChatMessage 
                  message={{ 
                    id: 'typing', 
                    role: 'assistant', 
                    content: '', 
                    createdAt: new Date().toISOString() 
                  }}
                  isTyping
                />
              )}
            </div>

            {/* Input Area */}
            <div className="border-t border-border-main/60 p-3 bg-surface">
              <div className="flex items-end gap-2">
                {/* Text Input */}
                <textarea
                  ref={textareaRef}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={t('spirit.inputPlaceholder') || 'Спроси об ингредиентах...'}
                  rows={1}
                  className="flex-1 min-h-[44px] max-h-[120px] px-4 py-3 rounded-xl border border-border-main 
                           bg-background text-[14px] text-text-primary resize-none focus:outline-none 
                           focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all"
                />

                {/* Send Button */}
                <motion.button
                  onClick={() => sendQuestion()}
                  disabled={isLoading || !question.trim()}
                  whileHover={question.trim() ? { scale: 1.05 } : {}}
                  whileTap={question.trim() ? { scale: 0.95 } : {}}
                  className="w-11 h-11 rounded-xl bg-primary text-white flex items-center justify-center 
                           disabled:opacity-40 disabled:scale-100 shadow-md shadow-primary/20"
                >
                  <Send size={18} />
                </motion.button>
              </div>
              <p className="mt-2 text-[10px] text-text-tertiary text-center">
                {t('spirit.disclaimer')}
              </p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

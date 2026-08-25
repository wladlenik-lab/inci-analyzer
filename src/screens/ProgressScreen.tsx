import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { Send, ChevronLeft } from 'lucide-react';
import { useLocation } from 'react-router';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppStore } from '../store';
import { askSpiritAssistant } from '../services';
import { SpiritChatMessage } from '../types';
import { useTranslation } from '../i18n';
import { SpiritIcon } from '../components/spirit/SpiritIcon';
import { ChatMessage } from '../components/spirit/ChatMessage';
import { QuickPrompts } from '../components/spirit/QuickPrompts';
import { GuestPrompt } from '../components/auth/GuestPrompt';

const CHAT_STORAGE_KEY = 'inci-spirit-chat-v1';
const BOOKMARKS_STORAGE_KEY = 'inci-spirit-bookmarks';

export function ProgressScreen() {
  const { profile, cosmeticBag, addToast, profilePersonalized, scenarios, activeScenarioId } =
    useAppStore();
  const activeCard = scenarios.find((sc) => sc.id === activeScenarioId) ?? null;
  const { t } = useTranslation(profile.language);
  const location = useLocation();
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [question, setQuestion] = useState('');
  const [lastSentAt, setLastSentAt] = useState(0);
  /* Чат переживает перезагрузку и уход с экрана: персист в localStorage. */
  const [messages, setMessages] = useState<SpiritChatMessage[]>(() => {
    try {
      const raw = localStorage.getItem(CHAT_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SpiritChatMessage[]) : [];
    } catch {
      return [];
    }
  });
  const viewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages));
    } catch {
      // переполнение хранилища не критично — чат просто не сохранится
    }
  }, [messages]);

  /* «Спросить про продукт» из косметички/истории: открываем чат с готовым вопросом. */
  useEffect(() => {
    const prefill = (location.state as { prefill?: string } | null)?.prefill;
    if (prefill) {
      setIsChatOpen(true);
      setQuestion(prefill);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Seasonal context calculation (kept in sync with the routine engine)
  const seasonalNotes = useMemo(() => {
    const month = new Date().getMonth();
    const notes: string[] = [];
    if (month === 11 || month === 0 || month === 1) {
      notes.push(t('cosmeticBag.seasonalWinterDryness'), t('cosmeticBag.seasonalWinterBarrier'));
    } else if (month >= 2 && month <= 4) {
      notes.push(t('cosmeticBag.seasonalSpringUv'), t('cosmeticBag.seasonalSpringTexture'));
    } else if (month >= 5 && month <= 7) {
      notes.push(
        t('cosmeticBag.seasonalSummerProtection'),
        t('cosmeticBag.seasonalSummerAntioxidants'),
      );
    } else {
      notes.push(t('cosmeticBag.seasonalAutumnRecovery'), t('cosmeticBag.seasonalAutumnActives'));
    }
    return notes;
  }, [t]);

  const [spiritState, setSpiritState] = useState<'idle' | 'active' | 'typing' | 'thinking'>('idle');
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

  const sendQuestion = useCallback(
    async (value?: string) => {
      const prompt = (value ?? question).trim();
      if (!prompt || isLoading) return;

      const now = Date.now();
      if (now - lastSentAt < 1200) {
        addToast(t('expert.tooFast'), 'warning');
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
          { ...profile, personalized: profilePersonalized },
          messages, // Send history
          cosmeticBag,
          seasonalNotes,
          // Совет видит текущую карточку: имя, цели и то, что уже стоит утром/вечером.
          activeCard
            ? {
                cardName: activeCard.name,
                goals: activeCard.goals ?? [],
                am: cosmeticBag
                  .filter((i) => i.timeOfDay === 'am' || i.timeOfDay === 'both')
                  .map((i) => i.name),
                pm: cosmeticBag
                  .filter((i) => i.timeOfDay === 'pm' || i.timeOfDay === 'both')
                  .map((i) => i.name),
              }
            : null,
          (chunkText) => {
            // Immutable update: mutating the shared message object inside the
            // updater double-appends under React StrictMode.
            setMessages((prev) =>
              prev.map((m) =>
                m.id === assistantId ? { ...m, content: m.content + chunkText } : m,
              ),
            );
            setSpiritState('typing');
            setTimeout(() => {
              viewportRef.current?.scrollTo({
                top: viewportRef.current.scrollHeight,
                behavior: 'smooth',
              });
            }, 10);
          },
        );
        setMessages((prev) =>
          prev.map((m) => (m.id === assistantId ? { ...m, source: result.source } : m)),
        );
      } catch (e) {
        if (import.meta.env.DEV) {
          console.error(e);
        }
        addToast(t('expert.error'), 'error');
        // Remove the empty assistant message on error
        setMessages((prev) => prev.filter((m) => m.id !== assistantId));
      } finally {
        setIsLoading(false);
        setSpiritState('active');
      }
    },
    [question, isLoading, lastSentAt, profile, messages, addToast, t],
  );

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendQuestion();
    }
  };

  const handleQuickPrompt = (prompt: string) => {
    // Тап по карточке-примеру = сразу в чат и сразу отправка:
    // раньше вопрос уходил «в фон», и пользователь оставался на лендинге.
    setIsChatOpen(true);
    setTimeout(() => sendQuestion(prompt), 120);
  };

  return (
    <div className="bg-background relative min-h-0 flex-1 overflow-hidden">
      {/* Landing State */}
      <AnimatePresence mode="wait">
        {!isChatOpen && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="flex h-full flex-col"
          >
            <div className="pt-4" />

            <GuestPrompt context="general" dismissible={false} />

            <div className="flex-1 overflow-y-auto px-6 py-3">
              <div className="mx-auto flex w-full max-w-80 flex-col items-center text-center">
                {/* Компактная шапка: иконка + заголовок в одну строку,
                      без длинного подзаголовка — его никто не читал. */}
                <div className="mb-4 flex items-center gap-3">
                  <div className="bg-primary/10 relative flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl">
                    <SpiritIcon state={spiritState} size={30} />
                  </div>
                  <h1 className="text-text-primary font-serif text-[22px] font-bold">
                    {t('expert.title')}
                  </h1>
                </div>

                {/* Честный бейдж режима работы: без ИИ-сервера ответы локальные. */}
                <span className="text-text-tertiary border-border-main mb-4 rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-wide uppercase">
                  {t('expert.localModeBadge')}
                </span>

                {/* Карточки «что умеет эксперт» на лендинге */}
                <div className="w-full">
                  <QuickPrompts
                    onSelect={handleQuickPrompt}
                    skinType={profile.skinType}
                    variant="landing"
                  />
                </div>

                <motion.button
                  onClick={() => setIsChatOpen(true)}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="bg-primary shadow-primary/20 mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-2xl px-6 text-[15px] font-semibold text-white shadow-lg active:opacity-90"
                >
                  <SpiritIcon state="active" size={20} />
                  {t('expert.openChat')}
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Chat Interface.
          Без AnimatePresence: exit-размонтирование оверлея оказалось
          ненадёжным (оверлей зависал в DOM и блокировал лендинг).
          Закрытие мгновенное, открытие — с анимацией въезда. */}
      {isChatOpen && (
        <motion.div
          initial={{ opacity: 0, x: '100%' }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className="fixed inset-0 z-100 flex justify-center shadow-2xl"
        >
          <div className="bg-background flex h-full w-full flex-col sm:max-w-md">
            {/* Header */}
            <div className="border-border-main/60 bg-surface/50 flex h-14 items-center justify-between border-b px-4 backdrop-blur-sm">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setIsChatOpen(false)}
                  className="bg-surface-secondary hover:bg-primary-light flex h-9 w-9 items-center justify-center rounded-xl transition-colors"
                >
                  <ChevronLeft size={18} className="text-text-secondary" />
                </button>
                <div className="flex items-center gap-2">
                  <SpiritIcon state={spiritState} size={24} />
                  <div>
                    <div className="text-text-primary text-[15px] font-semibold">
                      {t('expert.chatTitle')}
                    </div>
                    <div className="text-text-tertiary flex items-center gap-1.5 text-[11px]">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      {t('expert.chatSubtitle')}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Messages Area */}
            <div
              ref={viewportRef}
              className="flex-1 space-y-1 overflow-y-auto scroll-smooth px-4 py-4"
            >
              {/* Welcome Card */}
              {messages.length === 0 && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="border-border-main bg-surface mb-4 rounded-2xl border p-5"
                >
                  <div className="mb-3 flex items-center gap-2">
                    <SpiritIcon state="active" size={20} />
                    <span className="text-text-primary font-semibold">
                      {t('expert.welcomeTitle')}
                    </span>
                  </div>
                  <p className="text-text-secondary text-[13px] leading-relaxed">
                    {t('expert.welcome')}
                  </p>
                  <p className="text-text-tertiary mt-2 text-[12px] leading-relaxed">
                    {t('expert.topicsHint')}
                  </p>
                  <QuickPrompts onSelect={handleQuickPrompt} skinType={profile.skinType} />
                </motion.div>
              )}

              {/* Messages */}
              {messages.map((msg) => (
                <ChatMessage
                  key={msg.id}
                  message={msg}
                  onBookmark={(content) => {
                    try {
                      const raw = localStorage.getItem(BOOKMARKS_STORAGE_KEY);
                      const list: string[] = raw ? (JSON.parse(raw) as string[]) : [];
                      if (!list.includes(content)) list.push(content);
                      localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(list));
                    } catch {
                      // хранилище недоступно — ограничиваемся тостом
                    }
                    addToast(t('expert.savedFavorite'), 'success');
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
                    createdAt: new Date().toISOString(),
                  }}
                  isTyping
                />
              )}
            </div>

            {/* Input Area */}
            <div className="border-border-main/60 pb-safe bg-surface border-t p-3">
              <div className="flex items-end gap-2">
                {/* Text Input */}
                <textarea
                  ref={textareaRef}
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={t('expert.inputPlaceholder')}
                  rows={1}
                  className="border-border-main bg-background text-text-primary focus:border-primary/50 focus:ring-primary/10 max-h-[120px] min-h-11 flex-1 resize-none rounded-xl border px-4 py-3 text-[14px] transition-all focus:ring-2 focus:outline-none"
                />

                {/* Send Button */}
                <motion.button
                  onClick={() => sendQuestion()}
                  disabled={isLoading || !question.trim()}
                  whileHover={question.trim() ? { scale: 1.05 } : {}}
                  whileTap={question.trim() ? { scale: 0.95 } : {}}
                  className="bg-primary shadow-primary/20 flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-md disabled:scale-100 disabled:opacity-40"
                >
                  <Send size={18} />
                </motion.button>
              </div>
              <p className="text-text-tertiary mt-2 text-center text-[10px]">
                {t('expert.disclaimer')}
              </p>
            </div>
          </div>
        </motion.div>
      )}
    </div>
  );
}

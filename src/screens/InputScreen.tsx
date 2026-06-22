import React, { useEffect, useState, useRef } from 'react';
import { ChevronLeft, Info, X, ClipboardPaste, Trash2, Search } from 'lucide-react';
import { useAppStore } from '../store';
import { analyzeTextThroughAPI, analyzeProductLocally } from '../services';
import { MAX_INCI_LENGTH } from '../utils/inciParser';
import { clsx } from 'clsx';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from '../i18n';
import { useNavigate } from 'react-router-dom';
import { useIOSKeyboard } from '../hooks';

export function InputScreen() {
  const { selectedSubcategory, setCurrentAnalysis, profile, addToast } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const { isIOS } = useIOSKeyboard();
  const [text, setText] = useState('');
  const [showBanner, setShowBanner] = useState(true);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [pasteError, setPasteError] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const draftKey = `inci-input-draft:${selectedSubcategory?.id ?? 'universal'}`;

  useEffect(() => {
    const savedDraft = localStorage.getItem(draftKey);
    if (savedDraft !== null) {
      setText(savedDraft);
      return;
    }
    setText('');
  }, [draftKey]);

  useEffect(() => {
    if (text.trim()) {
      localStorage.setItem(draftKey, text);
      return;
    }
    localStorage.removeItem(draftKey);
  }, [draftKey, text]);

  const handlePaste = async () => {
    try {
      setPasteError(false);
      // Fallback for browsers with strict Clipboard API permissions (like Safari/Firefox in some modes)
      if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
        throw new Error('Clipboard access blocked');
      }
      const clipboardText = await navigator.clipboard.readText();
      if (clipboardText) {
        insertTextAtCursor(clipboardText);
      } else {
        // If clipboard is empty or access denied without error
        addToast(t('input.pasteError'), 'warning');
      }
    } catch (err) {
      if (import.meta.env.DEV) {
        console.error('Failed to read clipboard contents: ', err);
      }
      setPasteError(true);
      textareaRef.current?.focus();
    }
  };

  useEffect(() => {
    if (!pasteError) return;
    const timer = setTimeout(() => setPasteError(false), 8000);
    return () => clearTimeout(timer);
  }, [pasteError]);

  const insertTextAtCursor = (insertedText: string) => {
    const el = textareaRef.current;
    if (!el) {
      const next = text + insertedText;
      if (next.length > MAX_INCI_LENGTH) {
        addToast(t('input.tooLong', { max: MAX_INCI_LENGTH.toLocaleString() }), 'warning');
        return;
      }
      setText(next);
      return;
    }
    const start = el.selectionStart ?? text.length;
    const end = el.selectionEnd ?? text.length;
    const nextValue = text.slice(0, start) + insertedText + text.slice(end);
    if (nextValue.length > MAX_INCI_LENGTH) {
      addToast(t('input.tooLong', { max: MAX_INCI_LENGTH.toLocaleString() }), 'warning');
      return;
    }
    setText(nextValue);

    // Restore focus and selection
    requestAnimationFrame(() => {
      el.focus();
      const nextPos = start + insertedText.length;
      el.setSelectionRange(nextPos, nextPos);

      // Auto-scroll on mobile
      if (isIOS) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    });
  };

  const handleClear = () => {
    setText('');
    localStorage.removeItem(draftKey);
    textareaRef.current?.focus();
  };

  const handleAnalyze = async () => {
    if (!text.trim() || !selectedSubcategory) return;

    setIsAnalyzing(true);

    const steps = [
      t('input.step1'),
      t('input.step2'),
      t('input.step3'),
      t('input.step4')
    ];

    // Quick fake progress indication for UX
    const timer = setInterval(() => {
        setProgressText(prev => {
            const idx = steps.indexOf(prev);
            return idx >= 0 && idx < steps.length - 1 ? steps[idx + 1] : prev;
        });
    }, 800);
    setProgressText(steps[0]);

    try {
        let analysis;
        try {
          analysis = await analyzeTextThroughAPI(text, selectedSubcategory, profile);
        } catch {
          // Fallback to local analysis when backend is unavailable or offline
          analysis = await analyzeProductLocally(
            text,
            selectedSubcategory.id,
            selectedSubcategory.title,
            profile,
          );
          addToast(t('input.offlineFallback'), 'warning');
        }
        setCurrentAnalysis(analysis);
        localStorage.removeItem(draftKey);
        navigate('/result');
    } catch (err) {
        if (import.meta.env.DEV) {
          console.error("Analysis Error:", err);
        }
        addToast(t('input.analysisError'), "error");
    } finally {
        clearInterval(timer);
        setIsAnalyzing(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-background relative min-h-0">
      {/* Header */}
      <div className="pt-4 px-2 flex items-center relative h-14 shrink-0">
        <button
          onClick={() => navigate('/subcategory')}
          className="w-11 h-11 flex items-center justify-center active:opacity-50 absolute left-2 z-10"
        >
          <ChevronLeft size={24} className="text-text-primary" />
        </button>
        <div className="flex-1 text-center">
          <h1 className="font-sans font-semibold text-[18px] text-text-primary">{selectedSubcategory?.title}</h1>
          <p className="font-sans text-[13px] text-text-secondary">{t('input.title')}</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto pb-24">
        {/* Banner */}
        <AnimatePresence>
          {showBanner && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="mx-4 mt-4 bg-surface-secondary border border-border-main rounded-xl p-3 flex items-start relative"
            >
              <Info size={18} className="text-text-secondary mt-0.5 shrink-0 mr-2" />
              <p className="font-sans text-[13px] text-text-secondary pr-6 leading-relaxed">
                {t('input.banner')}
              </p>
              <button
                onClick={() => setShowBanner(false)}
                className="absolute top-2 right-2 p-1 active:opacity-50"
              >
                <X size={16} className="text-text-tertiary" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Textarea */}
        <div className="mx-4 mt-4 relative">
          <motion.textarea
            ref={textareaRef}
            value={text}
            maxLength={MAX_INCI_LENGTH}
            onChange={(e) => {
              const v = e.target.value;
              if (v.length > MAX_INCI_LENGTH) {
                addToast(t('input.tooLong', { max: MAX_INCI_LENGTH.toLocaleString() }), 'warning');
                return;
              }
              setText(v);
            }}
            onFocus={() => {
              if (isIOS) {
                // Scroll textarea into view when keyboard appears
                setTimeout(() => {
                  textareaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }, 300);
              }
            }}
            transition={{ duration: 0.4 }}
            placeholder={t('input.placeholder')}
            className={clsx(
              "w-full min-h-[180px] max-h-[300px] bg-surface border-[1.5px] rounded-2xl p-3.5 font-sans text-[14px] text-text-primary placeholder:text-[#BBBBBB] focus:outline-none transition-colors resize-none border-border-main focus:border-primary"
            )}
          />
          <span className="absolute bottom-3 right-3 font-sans text-[11px] text-[#BBBBBB]">
            {t('input.charCount', { count: text.length })}
          </span>
        </div>

        <AnimatePresence>
          {pasteError && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="mx-4 mt-2 bg-status-warning-light border border-status-warning-border rounded-xl p-2.5 flex items-center"
            >
              <Info size={16} className="text-status-warning mr-2 shrink-0" />
              <p className="font-sans text-[12px] text-status-warning">
                {t('input.pasteError')}
              </p>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {isAnalyzing && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-6"
            >
              <div className="bg-white rounded-2xl p-6 w-full max-w-[280px] flex flex-col items-center text-center shadow-xl">
                <div className="w-12 h-12 border-4 border-primary/20 border-t-primary rounded-full animate-spin mb-4" />
                <h3 className="font-sans font-semibold text-[17px] text-text-primary mb-1">
                  {progressText || t('input.analyzing')}
                </h3>
                <p className="font-sans text-[13px] text-text-secondary">
                  {t('input.pleaseWait')}
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Buttons */}
        <div className="mx-4 mt-3 flex space-x-2">
          <button
            onClick={handlePaste}
            className="flex-1 h-11 bg-surface border-[1.5px] border-primary rounded-xl flex items-center justify-center space-x-2 active:scale-95 transition-transform"
          >
            <ClipboardPaste size={16} className="text-primary" />
            <span className="font-sans font-medium text-[14px] text-primary">{t('input.paste')}</span>
          </button>
          <button
            onClick={handleClear}
            className="flex-1 h-11 bg-surface border-[1.5px] border-border-main rounded-xl flex items-center justify-center space-x-2 active:scale-95 transition-transform"
          >
            <Trash2 size={16} className="text-text-secondary" />
            <span className="font-sans font-medium text-[14px] text-text-secondary">{t('input.clear')}</span>
          </button>
        </div>

        {/* Analyze Button */}
        <div className="mx-4 mt-5">
          <button
            onClick={handleAnalyze}
            disabled={!text.trim() || isAnalyzing}
            className={clsx(
              "w-full h-14 rounded-2xl flex items-center justify-center space-x-2 transition-all",
              text.trim() && !isAnalyzing ? "bg-primary shadow-md active:scale-95 text-white" : "bg-border-main text-[#AAAAAA]"
            )}
          >
            {!isAnalyzing && <Search size={18} />}
            <span className="font-sans font-semibold text-[16px]">
              {isAnalyzing ? progressText : t('input.analyze')}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

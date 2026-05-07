import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from '../i18n';
import { useAppStore } from '../store/appStore';
import { ArrowLeft, Plus, X, GitCompare, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { analyzeRoutineThroughAPI, analyzeShelfThroughAPI } from '../services/apiClient';
import { RoutineComparisonResult, AnalysisResult, ShelfAnalysisResult } from '../types';
import { clsx } from 'clsx';
import { motion, AnimatePresence } from 'motion/react';

export function RoutineScreen() {
  const { profile, history, addToast } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  const [selectedItems, setSelectedItems] = useState<AnalysisResult[]>([]);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [routineResult, setRoutineResult] = useState<RoutineComparisonResult | null>(null);
  const [shelfResult, setShelfResult] = useState<ShelfAnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mode, setMode] = useState<'routine' | 'shelf'>('routine');

  const handleSelectItem = (item: AnalysisResult) => {
    if (selectedItems.find(i => i.id === item.id)) return;
    const limit = mode === 'routine' ? 2 : 6;
    if (selectedItems.length >= limit) return;
    setSelectedItems([...selectedItems, item]);
    setShowHistoryModal(false);
    setError(null);
  };

  const handleRemoveItem = (id: string) => {
    setSelectedItems(selectedItems.filter(i => i.id !== id));
    setRoutineResult(null); // clear result if selection changes
    setShelfResult(null);
    setError(null);
  };

  const handleAnalyze = async () => {
    if (selectedItems.length < 2) return;
    setIsAnalyzing(true);
    setRoutineResult(null);
    setShelfResult(null);
    setError(null);
    try {
      if (mode === 'routine') {
        const result = await analyzeRoutineThroughAPI(selectedItems.map(i => i.id), profile);
        setRoutineResult(result);
      } else {
        const result = await analyzeShelfThroughAPI(selectedItems.map(i => i.id), profile);
        setShelfResult(result);
      }
    } catch (e) {
      console.error(e);
      setError(t('routine.analysisError'));
      addToast(t('routine.analysisError'), 'error');
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-background pb-24 min-h-0">
      {/* Header */}
      <div className="pt-safe pt-8 px-5 flex items-center space-x-3">
        <h1 className="font-serif font-bold text-[28px] text-text-primary leading-tight">{t('routine.title')}</h1>
      </div>

      <div className="px-5 mt-4">
        <p className="text-[14px] text-[#666666] font-sans">
          {mode === 'routine' ? t('routine.descRoutine') : t('routine.descShelf')}
        </p>
      </div>

      <div className="px-5 mt-4 flex gap-2">
        <button
          onClick={() => { setMode('routine'); setSelectedItems(selectedItems.slice(0, 2)); setShelfResult(null); }}
          className={clsx("h-9 px-4 rounded-full text-[13px] font-semibold", mode === 'routine' ? "bg-primary text-white" : "bg-surface-secondary text-text-secondary")}
        >
          {t('routine.tabRoutine')}
        </button>
        <button
          onClick={() => { setMode('shelf'); setRoutineResult(null); }}
          className={clsx("h-9 px-4 rounded-full text-[13px] font-semibold", mode === 'shelf' ? "bg-primary text-white" : "bg-surface-secondary text-text-secondary")}
        >
          {t('routine.tabShelf')}
        </button>
      </div>

      {/* Slots */}
      <div className="px-5 mt-8 space-y-4">
        {Array.from({ length: mode === 'routine' ? 2 : 6 }).map((_, index) => {
          const item = selectedItems[index];
          return (
            <div key={index} className="w-full h-[80px] rounded-2xl border-2 border-dashed border-[#E8E8E4] flex items-center justify-center relative overflow-hidden bg-white">
              {item ? (
                <div className="absolute inset-0 flex items-center justify-between p-4 bg-surface">
                  <div className="flex flex-col flex-1 truncate pr-4">
                    <span className="font-semibold text-text-primary text-[15px] truncate">{t(`categories.${item.productType}.title`)}</span>
                    <span className="text-[#999999] text-[12px] truncate">{item.rawComposition.substring(0, 40)}...</span>
                  </div>
                  <button 
                    onClick={() => handleRemoveItem(item.id)}
                    className="w-8 h-8 flex items-center justify-center bg-gray-100 rounded-full shrink-0 active:scale-95 transition-transform"
                  >
                    <X size={16} className="text-gray-500" />
                  </button>
                </div>
              ) : (
                <button 
                  onClick={() => setShowHistoryModal(true)}
                  className="absolute inset-0 flex flex-col items-center justify-center text-[#999999] active:bg-gray-50 transition-colors"
                >
                  <Plus size={24} />
                  <span className="text-[12px] mt-1 font-medium">{t('routine.addProduct')}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Analyze Button */}
      <div className="px-5 mt-8">
        <button
          disabled={selectedItems.length < 2 || isAnalyzing}
          onClick={handleAnalyze}
          className={clsx(
            "w-full h-[56px] rounded-2xl font-sans font-semibold text-[16px] flex items-center justify-center transition-all",
            selectedItems.length === 2 && !isAnalyzing
            || (mode === 'shelf' && selectedItems.length >= 2 && !isAnalyzing)
              ? "bg-[#C8A882] text-white active:bg-[#B3936A] shadow-md active:scale-95"
              : "bg-gray-200 text-gray-400 cursor-not-allowed"
          )}
        >
          {isAnalyzing ? (
            <span className="animate-pulse">{t('routine.analyzing')}</span>
          ) : (
            <>
              <GitCompare size={20} className="mr-2" />
              {mode === 'routine' ? t('routine.btnRoutine') : t('routine.btnShelf')}
            </>
          )}
        </button>
        {error && (
          <div className="mt-4 p-4 bg-status-error/10 rounded-xl flex items-center justify-center text-center">
            <p className="text-[13px] text-status-error font-medium">{error}</p>
          </div>
        )}
      </div>

      {/* Results */}
      <AnimatePresence>
        {routineResult && (
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="px-5 mt-8 pb-10"
          >
            <div className={clsx(
              "rounded-2xl p-5 mb-5",
              routineResult.overallCompatibility >= 7 ? "bg-green-50/50 border border-green-100" : "bg-red-50/50 border border-red-100"
            )}>
              <div className="flex items-center space-x-3 mb-2">
                {routineResult.overallCompatibility >= 7 ? (
                  <CheckCircle2 className="text-green-500" size={24} />
                ) : (
                   <AlertTriangle className="text-red-500" size={24} />
                )}
                <h2 className="text-[18px] font-semibold text-text-primary">
                  {routineResult.compatibilityLabel}
                </h2>
              </div>
              <p className="text-[14px] text-gray-700 leading-relaxed font-sans">{routineResult.aiConclusion}</p>
            </div>

            {routineResult.conflicts.length > 0 && (
              <div className="mb-6">
                 <h3 className="text-[14px] font-semibold text-[#999999] uppercase tracking-wider mb-3">{t('routine.conflicts')}</h3>
                 <div className="space-y-3">
                   {routineResult.conflicts.map((c, i) => (
                     <div key={i} className="flex px-4 py-3 bg-red-50 rounded-xl space-x-3 items-start">
                       <span className="text-red-500 text-[16px] mt-0.5">•</span>
                       <span className="text-[14px] text-red-900 leading-snug">{c}</span>
                     </div>
                   ))}
                 </div>
              </div>
            )}

            {routineResult.synergies.length > 0 && (
              <div className="mb-6">
                 <h3 className="text-[14px] font-semibold text-[#999999] uppercase tracking-wider mb-3">{t('routine.synergy')}</h3>
                 <div className="space-y-3">
                   {routineResult.synergies.map((s, i) => (
                     <div key={i} className="flex px-4 py-3 bg-emerald-50 rounded-xl space-x-3 items-start">
                       <span className="text-emerald-500 text-[16px] mt-0.5">+</span>
                       <span className="text-[14px] text-emerald-900 leading-snug">{s}</span>
                     </div>
                   ))}
                 </div>
              </div>
            )}

            {routineResult.actionPlan && routineResult.actionPlan.length > 0 && (
              <div className="mb-6">
                 <h3 className="text-[14px] font-semibold text-[#999999] uppercase tracking-wider mb-3">{t('routine.actionPlan')}</h3>
                 <div className="space-y-3">
                   {routineResult.actionPlan.map((item, i) => (
                     <div key={i} className="flex px-4 py-3 bg-white border border-[#E8E8E4] rounded-xl space-x-3 items-start">
                       <span className="text-primary text-[16px] mt-0.5">{i + 1}.</span>
                       <span className="text-[14px] text-text-primary leading-snug">{item}</span>
                     </div>
                   ))}
                 </div>
              </div>
            )}
          </motion.div>
        )}
        {shelfResult && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="px-5 mt-8 pb-10"
          >
            <div className="rounded-2xl p-5 mb-5 bg-blue-50/60 border border-blue-100">
              <h2 className="text-[18px] font-semibold text-text-primary mb-2">{t('routine.shelfScore')}: {shelfResult.shelfScore}/10</h2>
              <p className="text-[14px] text-gray-700 leading-relaxed font-sans">{shelfResult.summary}</p>
            </div>

            {shelfResult.recommendations.length > 0 && (
              <div className="mb-6">
                <h3 className="text-[14px] font-semibold text-[#999999] uppercase tracking-wider mb-3">{t('routine.recommendations')}</h3>
                <div className="space-y-3">
                  {shelfResult.recommendations.map((r, i) => (
                    <div key={i} className="flex px-4 py-3 bg-white border border-[#E8E8E4] rounded-xl">
                      <span className="text-[14px] text-text-primary">{r}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* History Modal */}
      <AnimatePresence>
        {showHistoryModal && (
          <div className="absolute inset-0 z-50 flex items-end justify-center pointer-events-none">
            <motion.div 
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/40 pointer-events-auto"
              onClick={() => setShowHistoryModal(false)}
            />
            <motion.div 
              initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="w-full bg-surface rounded-t-[32px] overflow-hidden pointer-events-auto flex flex-col max-h-[85vh]"
            >
              <div className="px-5 pt-6 pb-4 border-b border-[#E8E8E4] flex items-center justify-between">
                <h3 className="font-semibold text-[18px]">{t('routine.selectProductModal')}</h3>
                <button onClick={() => setShowHistoryModal(false)} className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center"><X size={16}/></button>
              </div>
              <div className="overflow-y-auto p-5 pb-safe space-y-3">
                {history.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
                    <div className="w-16 h-16 bg-surface-secondary rounded-full flex items-center justify-center mb-4">
                      <GitCompare size={32} className="text-text-secondary" />
                    </div>
                    <p className="font-sans font-medium text-[16px] text-text-primary mb-2">
                      {t('routine.emptyTitle')}
                    </p>
                    <p className="font-sans text-[14px] text-text-secondary leading-relaxed mb-6">
                      {t('routine.emptyDesc')}
                    </p>
                    <button
                      onClick={() => {
                        setShowHistoryModal(false);
                        navigate('/');
                      }}
                      className="px-6 h-12 rounded-xl bg-primary text-white font-sans font-semibold text-[15px] active:scale-95 transition-transform"
                    >
                      {t('routine.analyzeFirst')}
                    </button>
                  </div>
                ) : (
                  history.filter(h => !selectedItems.find(s => s.id === h.id)).map(h => (
                    <button 
                      key={h.id}
                      onClick={() => handleSelectItem(h)}
                      className="w-full text-left p-4 bg-white border border-[#E8E8E4] rounded-2xl active:bg-gray-50 transition-colors"
                    >
                      <div className="flex justify-between items-start mb-1">
                        <span className="font-semibold text-[15px]">{t(`categories.${h.productType}.title`)}</span>
                        <span className="text-[12px] text-[#999999]">{new Date(h.date).toLocaleDateString()}</span>
                      </div>
                      <p className="text-[13px] text-[#666666] line-clamp-1">{h.rawComposition}</p>
                    </button>
                  ))
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

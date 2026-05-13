import React, { useState, useMemo } from 'react';
import { Trash2, ChevronRight, FlaskConical, HelpCircle } from 'lucide-react';
import { useAppStore } from '../store';
import { format } from 'date-fns';
import { clsx } from 'clsx';
import { useTranslation } from '../i18n';
import { useNavigate } from 'react-router-dom';
import { ConfirmModal } from '../components/common';
import { FACE_CATEGORIES, HAIR_CATEGORIES } from '../constants/categories';

const FACE_PRODUCT_TYPE_IDS = new Set(FACE_CATEGORIES.map((c) => c.id));
const HAIR_PRODUCT_TYPE_IDS = new Set(HAIR_CATEGORIES.map((c) => c.id));

export function HistoryScreen() {
  const { history, clearHistory, setCurrentAnalysis, profile, addToast } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const [filter, setFilter] = useState<'all' | 'face' | 'hair'>('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [showHelp, setShowHelp] = useState(false);

  const handleClearHistory = () => {
    setConfirmClearOpen(true);
  };

  const executeClearHistory = () => {
    clearHistory();
    setConfirmClearOpen(false);
    addToast(t('history.clearedMessage'), 'success');
  };

  // UX Optimization: useMemo for filtering large history
  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      if (filter === 'all') return true;
      if (item.productType === 'universal') {
        return false;
      }
      if (filter === 'face') {
        return FACE_PRODUCT_TYPE_IDS.has(item.productType);
      }
      if (filter === 'hair') {
        return HAIR_PRODUCT_TYPE_IDS.has(item.productType);
      }
      return true;
    });
  }, [history, filter]);

  const getScoreColor = (score: number) => {
    if (score >= 8) return 'text-[#2E7D32]';
    if (score >= 6) return 'text-[#E65100]';
    return 'text-[#C62828]';
  };

  return (
    <div className="flex-1 flex flex-col bg-background relative min-h-0">
      <div className="pt-4 px-4 flex justify-between items-start shrink-0">
        <div>
          <h1 className="font-serif font-bold text-2xl text-text-primary flex items-center gap-2">
            {t('history.title')}
            <button onClick={() => setShowHelp(!showHelp)} className="text-primary p-1 active:opacity-50 transition-opacity">
              <HelpCircle size={18} />
            </button>
          </h1>
          <p className="font-sans text-[13px] text-text-secondary mt-1">{t('history.count', { count: history.length })}</p>
        </div>
        {history.length > 0 && (
          <button onClick={handleClearHistory} className="w-10 h-10 flex items-center justify-center active:opacity-50">
            <Trash2 size={22} className="text-text-tertiary" />
          </button>
        )}
      </div>

      {showHelp && (
        <div className="mx-4 mt-3 p-3 bg-primary-light rounded-xl border border-primary/20">
          <p className="text-sm text-text-primary">
            Здесь хранятся все ваши предыдущие анализы составов. Вы можете фильтровать их по категориям, просматривать детали или очистить историю, если она больше не нужна.
          </p>
        </div>
      )}

      <div className="mt-4 px-4 flex space-x-2 overflow-x-auto no-scrollbar pb-2">
        {['all', 'face', 'hair'].map(f => (
          <button 
            key={f}
            onClick={() => setFilter(f as any)}
            className={clsx("h-8 px-4 rounded-full font-sans text-[13px] whitespace-nowrap transition-colors", filter === f ? 'bg-primary text-white' : 'bg-surface-secondary text-text-secondary')}
          >
            {f === 'all' ? t('history.filterAll') : f === 'face' ? t('history.filterFace') : t('history.filterHair')}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto px-4 mt-2 pb-24 space-y-2">
        {filteredHistory.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-center">
            <FlaskConical size={64} className="text-border-main mb-4" />
            <h3 className="font-sans font-semibold text-[16px] text-text-tertiary mb-4">{t('history.empty')}</h3>
            <button onClick={() => navigate('/')} className="bg-primary text-white px-6 py-2.5 rounded-xl font-sans font-medium text-[14px]">
              {t('history.startAnalysis')}
            </button>
          </div>
        ) : (
          filteredHistory.map(item => (
            <div key={item.id} className="bg-surface border border-border-main rounded-2xl p-3.5 shadow-sm">
              <div className="flex justify-between items-center mb-1">
                <span className="font-sans font-semibold text-[14px] text-text-primary">
                  {t(`categories.${item.productType}.title`)}
                </span>
                <span className="font-sans text-[12px] text-text-tertiary">{format(new Date(item.date), 'dd.MM.yyyy')}</span>
              </div>
              <div className="font-sans text-[12px] text-[#888888] truncate mb-2">
                {item.rawComposition.substring(0, 50)}...
              </div>
              <div className="flex justify-between items-center">
                <span className={clsx("font-sans font-bold text-[14px]", getScoreColor(item.overallScore))}>
                  {item.overallScore}/10
                </span>
                <button 
                  onClick={() => {
                    setCurrentAnalysis(item);
                    navigate(`/result/${item.id}`);
                  }}
                  className="w-8 h-8 bg-primary-light rounded-full flex items-center justify-center active:scale-95"
                >
                  <ChevronRight size={16} className="text-primary" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>
      
      <ConfirmModal
        isOpen={confirmClearOpen}
        title={t('history.clearConfirmTitle')}
        message={t('history.clearConfirm')}
        confirmText={t('history.clearConfirmButton')}
        cancelText={t('history.cancelButton')}
        onConfirm={executeClearHistory}
        onCancel={() => setConfirmClearOpen(false)}
        isDestructive={true}
      />
    </div>
  );
}

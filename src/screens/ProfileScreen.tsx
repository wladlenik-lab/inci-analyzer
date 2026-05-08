import React, { useState, useMemo, useEffect } from 'react';
import { ChevronRight, Plus, X, User, Droplet, Heart, AlertCircle, Search, Check, Shield, HelpCircle, Beaker, AlertTriangle, Globe, Volume2, Trash2, FileText, MessageSquare, Star, Book, Gift, ChevronDown } from 'lucide-react';
import * as Select from '@radix-ui/react-select';
import { useAppStore } from '../store/appStore';
import { openAppStoreReview } from '../config/store';
import { clsx } from 'clsx';
import { PRIVACY_POLICY, TERMS_OF_SERVICE } from '../constants/legal';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from '../i18n';

const PROBLEMS_LIST = [
  { id: 'acne', category: 'face', icon: '👤' },
  { id: 'postacne', category: 'face', icon: '👤' },
  { id: 'pigmentation', category: 'face', icon: '👤' },
  { id: 'pores', category: 'face', icon: '👤' },
  { id: 'oiliness', category: 'face', icon: '👤' },
  { id: 'dryness', category: 'face', icon: '👤' },
  { id: 'aging', category: 'face', icon: '👤' },
  { id: 'dullness', category: 'face', icon: '👤' },
  { id: 'redness', category: 'face', icon: '👤' },
  { id: 'rosacea', category: 'face', icon: '👤' },
  { id: 'couperose', category: 'face', icon: '👤' },
  { id: 'blackheads', category: 'face', icon: '👤' },
  { id: 'atopic', category: 'face', icon: '👤' },
  { id: 'perioral', category: 'face', icon: '👤' },
  { id: 'dark_circles', category: 'face', icon: '👤' },
  { id: 'puffiness', category: 'face', icon: '👤' },
  { id: 'hair_loss', category: 'hair', icon: '💇' },
  { id: 'dandruff', category: 'hair', icon: '💇' },
  { id: 'oily_hair', category: 'hair', icon: '💇' },
  { id: 'dry_hair', category: 'hair', icon: '💇' },
  { id: 'split_ends', category: 'hair', icon: '💇' },
  { id: 'seborrheic', category: 'hair', icon: '💇' },
];

export function ProfileScreen() {
  const { profile, updateProfile, addToast } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [legalModal, setLegalModal] = useState<'privacy' | 'terms' | null>(null);
  const [problemsModalOpen, setProblemsModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [tempConcerns, setTempConcerns] = useState<string[]>([]);
  const [clearCacheModalOpen, setClearCacheModalOpen] = useState(false);
  const [feedbackModalOpen, setFeedbackModalOpen] = useState(false);
  const [ratingModalOpen, setRatingModalOpen] = useState(false);
  const [knowledgeBaseModalOpen, setKnowledgeBaseModalOpen] = useState(false);
  const [whatsNewModalOpen, setWhatsNewModalOpen] = useState(false);
  const [leavingAppOpen, setLeavingAppOpen] = useState(false);
  const [cacheSize, setCacheSize] = useState('0 MB');
  const [strictModeModalOpen, setStrictModeModalOpen] = useState(false);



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

  // Feedback form state
  const [feedbackRating, setFeedbackRating] = useState(0);
  const [feedbackTopic, setFeedbackTopic] = useState<'bug' | 'idea' | 'question' | 'other'>('bug');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [feedbackEmail, setFeedbackEmail] = useState('');

  const skinTypes = t('profile.skinTypes') as Record<string, string>;
  const sensitivities = t('profile.sensitivities') as Record<string, string>;
  const sensitivityLabels = t('profile.sensitivityLabels') as Record<string, string>;
  const concentrationUnits = t('profile.concentrationUnits') as Record<string, string>;
  const languages = t('profile.languages') as Record<string, string>;

  const filteredProblems = useMemo(() => {
    if (!searchQuery.trim()) return PROBLEMS_LIST;
    const lowerQ = searchQuery.toLowerCase();
    return PROBLEMS_LIST.filter(p => {
      const label = t(`problems.${p.id}` as any);
      return label.toLowerCase().includes(lowerQ);
    });
  }, [searchQuery, t]);

  const openProblemsModal = () => {
    setTempConcerns([...profile.concerns]);
    setSearchQuery('');
    setProblemsModalOpen(true);
  };

  const saveProblems = () => {
    updateProfile({ concerns: tempConcerns });
    setProblemsModalOpen(false);
  };

  const toggleTempConcern = (id: string) => {
    if (tempConcerns.includes(id)) {
      setTempConcerns(tempConcerns.filter(c => c !== id));
    } else {
      setTempConcerns([...tempConcerns, id]);
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-background relative overflow-y-auto pb-24 min-h-0">
      {/* 1. Хедер профиля */}
      <div className="bg-surface pt-safe px-4 pb-5 border-b border-border-light shrink-0 relative">
        <div className="pt-4">
          <h1 className="font-serif font-bold text-[28px] text-text-primary mb-1">{t('profile.title')}</h1>
          <p className="font-sans text-[14px] text-text-tertiary">{t('profile.subtitle')}</p>
        </div>
        <div className="absolute right-4 bottom-5 w-[52px] h-[52px] rounded-full bg-primary-light border-2 border-primary flex items-center justify-center">
          <User size={26} className="text-primary" />
        </div>
      </div>

      {/* 3. Секция "Мой профиль кожи" */}
      <div className="mt-6">
        <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">{t('profile.mySkinProfile')}</h3>
        <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
          
          {/* Строка 1: Тип кожи */}
          <div className="h-[54px] px-4 flex justify-between items-center border-b border-[#F5F5F0]">
            <div className="flex items-center">
              <Droplet size={18} className="text-primary mr-2.5" />
              <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.skinType')}</span>
            </div>
            <Select.Root
              value={profile.skinType}
              onValueChange={(value) => {
                if (navigator.vibrate) navigator.vibrate(10);
                updateProfile({ skinType: value as any });
              }}
            >
              <Select.Trigger className="inline-flex items-center justify-between rounded-lg px-3 text-[14px] h-[32px] gap-1 bg-white text-primary shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary/20 border border-border-main">
                <Select.Value />
                <Select.Icon>
                  <ChevronDown size={14} />
                </Select.Icon>
              </Select.Trigger>
              <Select.Portal>
                <Select.Content className="overflow-hidden bg-white rounded-xl shadow-lg border border-border-main z-50 min-w-[160px]">
                  <Select.Viewport className="p-1">
                    {Object.entries(skinTypes).map(([key, label]) => (
                      <Select.Item
                        key={key}
                        value={key}
                        className="text-[14px] text-text-primary rounded-lg flex items-center h-9 px-3 relative select-none hover:bg-surface-secondary focus:bg-surface-secondary focus:outline-none cursor-pointer"
                      >
                        <Select.ItemText>{label}</Select.ItemText>
                        <Select.ItemIndicator className="absolute right-2 inline-flex items-center justify-center">
                          <Check size={14} className="text-primary" />
                        </Select.ItemIndicator>
                      </Select.Item>
                    ))}
                  </Select.Viewport>
                </Select.Content>
              </Select.Portal>
            </Select.Root>
          </div>

          {/* Строка 2: Чувствительность */}
          <div className="h-[54px] px-4 flex justify-between items-center border-b border-[#F5F5F0]">
            <div className="flex items-center">
              <Heart size={18} className="text-primary mr-2.5" />
              <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.sensitivity')}</span>
            </div>
            <Select.Root
              value={profile.sensitivity}
              onValueChange={(value) => {
                if (navigator.vibrate) navigator.vibrate(10);
                updateProfile({ sensitivity: value as any });
              }}
            >
              <Select.Trigger className="inline-flex items-center justify-between rounded-lg px-3 text-[14px] h-[32px] gap-1 bg-white text-primary shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary/20 border border-border-main">
                <Select.Value />
                <Select.Icon>
                  <ChevronDown size={14} />
                </Select.Icon>
              </Select.Trigger>
              <Select.Portal>
                <Select.Content className="overflow-hidden bg-white rounded-xl shadow-lg border border-border-main z-50 min-w-[160px]">
                  <Select.Viewport className="p-1">
                    {Object.entries(sensitivityLabels).map(([key, label]) => (
                      <Select.Item
                        key={key}
                        value={key}
                        className="text-[14px] text-text-primary rounded-lg flex items-center h-9 px-3 relative select-none hover:bg-surface-secondary focus:bg-surface-secondary focus:outline-none cursor-pointer"
                      >
                        <Select.ItemText>{label}</Select.ItemText>
                        <Select.ItemIndicator className="absolute right-2 inline-flex items-center justify-center">
                          <Check size={14} className="text-primary" />
                        </Select.ItemIndicator>
                      </Select.Item>
                    ))}
                  </Select.Viewport>
                </Select.Content>
              </Select.Portal>
            </Select.Root>
          </div>

          {/* Строка 3: Основные проблемы */}
          <div className="px-4 py-3.5 border-b border-[#F5F5F0]">
            <div className="flex items-center">
              <AlertCircle size={18} className="text-primary mr-2.5" />
              <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.concerns')}</span>
            </div>
            <div className="flex flex-wrap gap-2 mt-2.5">
              {profile.concerns.map(c => (
                <div key={c} className="bg-primary-light border border-[#E8D5BC] rounded-full px-3 py-1.5 flex items-center space-x-1.5">
                  <span className="font-sans font-medium text-[12px] text-primary">{t(`problems.${c}` as any)}</span>
                  <X 
                    size={10} 
                    className="text-primary cursor-pointer" 
                    onClick={() => {
                      if (navigator.vibrate) navigator.vibrate(10);
                      updateProfile({ concerns: profile.concerns.filter(x => x !== c) });
                    }}
                  />
                </div>
              ))}
              <button 
                onClick={openProblemsModal}
                className="border-[1.5px] border-dashed border-primary rounded-full px-3 py-1.5 flex items-center space-x-1 active:bg-primary-light transition-colors"
              >
                <Plus size={12} className="text-primary" />
                <span className="font-sans font-medium text-[12px] text-primary">{t('profile.add')}</span>
              </button>
            </div>
          </div>

          {/* Строка 4: Беременность / ГВ */}
          <div className="h-[64px] px-4 flex justify-between items-center transition-colors">
            <div className="flex-1 flex items-start">
              <Heart size={18} className="text-primary mr-2.5 mt-0.5" />
              <div>
                <span className="font-sans font-medium text-[15px] text-text-primary block">{t('profile.pregnancy')}</span>
                <span className="font-sans text-[12px] text-text-tertiary">{t('profile.pregnancySub')}</span>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer ml-4">
              <input 
                type="checkbox" 
                className="sr-only peer" 
                checked={!!profile.pregnancy} 
                onChange={(e) => {
                  if (navigator.vibrate) navigator.vibrate(15);
                  updateProfile({ pregnancy: e.target.checked });
                }} 
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
            </label>
          </div>

        </div>
      </div>

      {/* 4. Секция "Настройки анализа" */}
      <div className="mt-6">
        <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">{t('profile.analysisSettings')}</h3>
        <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
          
          {/* Строка 1: Строгий режим */}
          <div className="h-[64px] px-4 flex justify-between items-center border-b border-[#F5F5F0]">
            <div className="flex-1 flex items-start">
              <Shield size={18} className="text-primary mr-2.5 mt-0.5" />
              <div>
                <span className="font-sans font-medium text-[15px] text-text-primary block">{t('profile.strictMode')}</span>
                <span className="font-sans text-[12px] text-text-tertiary mt-0.5 block">{t('profile.strictModeSub')}</span>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer ml-4">
              <input 
                type="checkbox" 
                className="sr-only peer" 
                checked={!!profile.strictMode} 
                onChange={(e) => {
                  if (e.target.checked) setStrictModeModalOpen(true);
                  else {
                    if (navigator.vibrate) navigator.vibrate(15);
                    updateProfile({ strictMode: false });
                  }
                }} 
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
            </label>
          </div>

          {/* Строка 2: Неизвестные ингредиенты */}
          <div className="h-[64px] px-4 flex justify-between items-center border-b border-[#F5F5F0]">
            <div className="flex-1 flex items-start">
              <HelpCircle size={18} className="text-primary mr-2.5 mt-0.5" />
              <div>
                <span className="font-sans font-medium text-[15px] text-text-primary block">{t('profile.unknownIngredients')}</span>
                <span className="font-sans text-[12px] text-text-tertiary mt-0.5 block">{t('profile.unknownIngredientsSub')}</span>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer ml-4">
              <input 
                type="checkbox" 
                className="sr-only peer" 
                checked={!!profile.showUnknownIngredients} 
                onChange={(e) => {
                  if (navigator.vibrate && e.target.checked) navigator.vibrate(15);
                  updateProfile({ showUnknownIngredients: e.target.checked });
                }} 
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
            </label>
          </div>

          {/* Строка 3: Единицы концентраций */}
          <div className="h-[54px] px-4 flex justify-between items-center border-b border-[#F5F5F0]">
            <div className="flex items-center">
              <Beaker size={18} className="text-primary mr-2.5" />
              <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.concentrationUnitsLabel')}</span>
            </div>
            <Select.Root
              value={profile.concentrationUnit}
              onValueChange={(value) => {
                if (navigator.vibrate) navigator.vibrate(10);
                updateProfile({ concentrationUnit: value as any });
              }}
            >
              <Select.Trigger className="inline-flex items-center justify-between rounded-lg px-3 text-[14px] h-[32px] gap-1 bg-white text-primary shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary/20 border border-border-main">
                <Select.Value />
                <Select.Icon>
                  <ChevronDown size={14} />
                </Select.Icon>
              </Select.Trigger>
              <Select.Portal>
                <Select.Content className="overflow-hidden bg-white rounded-xl shadow-lg border border-border-main z-50 min-w-[160px]">
                  <Select.Viewport className="p-1">
                    {Object.entries(concentrationUnits).map(([key, label]) => (
                      <Select.Item
                        key={key}
                        value={key}
                        className="text-[14px] text-text-primary rounded-lg flex items-center h-9 px-3 relative select-none hover:bg-surface-secondary focus:bg-surface-secondary focus:outline-none cursor-pointer"
                      >
                        <Select.ItemText>{label}</Select.ItemText>
                        <Select.ItemIndicator className="absolute right-2 inline-flex items-center justify-center">
                          <Check size={14} className="text-primary" />
                        </Select.ItemIndicator>
                      </Select.Item>
                    ))}
                  </Select.Viewport>
                </Select.Content>
              </Select.Portal>
            </Select.Root>
          </div>

          {/* Строка 4: Конфликты ингредиентов */}
          <div className="h-[64px] px-4 flex justify-between items-center border-b border-[#F5F5F0]">
            <div className="flex-1 flex items-start">
              <AlertTriangle size={18} className="text-primary mr-2.5 mt-0.5" />
              <div>
                <span className="font-sans font-medium text-[15px] text-text-primary block">{t('profile.ingredientConflicts')}</span>
                <span className="font-sans text-[12px] text-text-tertiary mt-0.5 block">{t('profile.ingredientConflictsSub')}</span>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer ml-4">
              <input 
                type="checkbox" 
                className="sr-only peer" 
                checked={!!profile.showConflicts} 
                onChange={(e) => {
                  if (navigator.vibrate && e.target.checked) navigator.vibrate(15);
                  updateProfile({ showConflicts: e.target.checked });
                }} 
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
            </label>
          </div>

          {/* Строка 5: Язык анализа */}
          <div className="h-[54px] px-4 flex justify-between items-center">
            <div className="flex items-center">
              <Globe size={18} className="text-primary mr-2.5" />
              <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.analysisLanguage')}</span>
            </div>
            <Select.Root
              value={profile.language}
              onValueChange={(value) => {
                if (navigator.vibrate) navigator.vibrate(10);
                updateProfile({ language: value as any });
              }}
            >
              <Select.Trigger className="inline-flex items-center justify-between rounded-lg px-3 text-[14px] h-[32px] gap-1 bg-white text-primary shadow-sm hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-primary/20 border border-border-main">
                <Select.Value />
                <Select.Icon>
                  <ChevronDown size={14} />
                </Select.Icon>
              </Select.Trigger>
              <Select.Portal>
                <Select.Content className="overflow-hidden bg-white rounded-xl shadow-lg border border-border-main z-50 min-w-[160px]">
                  <Select.Viewport className="p-1">
                    {Object.entries(languages).map(([key, label]) => (
                      <Select.Item
                        key={key}
                        value={key}
                        className="text-[14px] text-text-primary rounded-lg flex items-center h-9 px-3 relative select-none hover:bg-surface-secondary focus:bg-surface-secondary focus:outline-none cursor-pointer"
                      >
                        <Select.ItemText>{label}</Select.ItemText>
                        <Select.ItemIndicator className="absolute right-2 inline-flex items-center justify-center">
                          <Check size={14} className="text-primary" />
                        </Select.ItemIndicator>
                      </Select.Item>
                    ))}
                  </Select.Viewport>
                </Select.Content>
              </Select.Portal>
            </Select.Root>
          </div>

        </div>
      </div>

      {/* 5. Секция "Приложение" */}
      <div className="mt-6">
        <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">{t('profile.app')}</h3>
        <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
          
          {/* Строка 1: Звуки и вибрация (Вибрация) */}
          <div className="h-[64px] px-4 flex justify-between items-center">
            <div className="flex-1 flex items-start">
              <Volume2 size={18} className="text-primary mr-2.5 mt-0.5" />
              <div>
                <span className="font-sans font-medium text-[15px] text-text-primary block">{t('profile.haptics')}</span>
                <span className="font-sans text-[12px] text-text-tertiary mt-0.5 block">{t('profile.hapticsSub')}</span>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer ml-4">
              <input 
                type="checkbox" 
                className="sr-only peer" 
                checked={profile.haptics ?? true} 
                onChange={(e) => {
                  if (e.target.checked && navigator.vibrate) navigator.vibrate(15);
                  updateProfile({ haptics: e.target.checked });
                }} 
              />
              <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-primary"></div>
            </label>
          </div>

        </div>
      </div>

      {/* 6. Секция "О приложении" */}
      <div className="mt-6">
        <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">{t('profile.aboutApp')}</h3>
        <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
          
          {/* Строка 1: Политика конфиденциальности */}
          <div 
            onClick={() => {
              if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
              setLegalModal('privacy');
            }}
            className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer border-b border-[#F5F5F0]"
          >
            <div className="flex items-center">
              <Shield size={18} className="text-primary mr-2.5" />
              <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.privacyPolicy')}</span>
            </div>
            <ChevronRight size={18} className="text-text-tertiary" />
          </div>

          {/* Строка 2: Пользовательское соглашение */}
          <div 
            onClick={() => {
              if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
              setLegalModal('terms');
            }}
            className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer border-b border-[#F5F5F0]"
          >
            <div className="flex items-center">
              <FileText size={18} className="text-primary mr-2.5" />
              <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.termsOfService')}</span>
            </div>
            <ChevronRight size={18} className="text-text-tertiary" />
          </div>

          {/* Строка 3: Отправить отзыв */}
          <div 
            onClick={() => {
              if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
              setFeedbackModalOpen(true);
            }}
            className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer border-b border-[#F5F5F0]"
          >
            <div className="flex items-center">
              <MessageSquare size={18} className="text-primary mr-2.5" />
              <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.sendFeedback')}</span>
            </div>
            <ChevronRight size={18} className="text-text-tertiary" />
          </div>

          {/* Строка 4: Оценить приложение */}
          <div 
            onClick={() => {
              if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
              setRatingModalOpen(true);
            }}
            className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer border-b border-[#F5F5F0]"
          >
            <div className="flex items-center">
              <Star size={18} className="text-primary mr-2.5" />
              <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.rateApp')}</span>
            </div>
            <ChevronRight size={18} className="text-text-tertiary" />
          </div>

          {/* Строка 5: База знаний */}
          <div 
            onClick={() => {
              if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
              setKnowledgeBaseModalOpen(true);
            }}
            className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer border-b border-[#F5F5F0]"
          >
            <div className="flex items-center">
              <Book size={18} className="text-primary mr-2.5" />
              <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.knowledgeBase')}</span>
            </div>
            <ChevronRight size={18} className="text-text-tertiary" />
          </div>

          {/* Строка 6: Что нового */}
          <div 
            onClick={() => {
              if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
              setWhatsNewModalOpen(true);
            }}
            className="h-[54px] px-4 flex justify-between items-center active:bg-surface-secondary transition-colors cursor-pointer"
          >
            <div className="flex items-center">
              <Gift size={18} className="text-primary mr-2.5" />
              <span className="font-sans font-medium text-[15px] text-text-primary">{t('profile.whatsNew')}</span>
            </div>
            <ChevronRight size={16} className="text-[#CCCCCC]" />
          </div>
        </div>
      </div>

      {/* 8. Подписка / Премиум */}
      <div className="mt-6">
        <h3 className="font-sans font-semibold text-[11px] text-text-tertiary tracking-[1.4px] uppercase px-4 pb-2">Управление подпиской</h3>
        <div className="mx-4 bg-surface border border-border-main rounded-2xl overflow-hidden shadow-sm">
          <div className="p-4">
            <div className="flex items-center mb-2">
              <Star size={20} className="text-[#FFC107] mr-2 fill-[#FFC107]" />
              <span className="font-sans font-semibold text-[16px] text-text-primary">INCI Premium</span>
            </div>
            <p className="font-sans text-[14px] text-text-secondary mb-4 leading-relaxed">
              Безлимитный AI-анализ, сохранение истории и персональная умная косметичка.
            </p>
            
            <button
              onClick={() => {
                if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                setLeavingAppOpen(true);
              }}
              className="w-full h-[52px] bg-primary text-white rounded-2xl flex flex-row items-center justify-center gap-2 active:scale-95 transition-transform"
            >
              <span className="font-sans font-medium text-[15px]">Оформить через Telegram</span>
            </button>
          </div>
        </div>
      </div>

      {/* 9. Версия и источники */}
      <div className="mt-4 mb-[calc(32px+env(safe-area-inset-bottom))] flex flex-col items-center">
        <div 

          className="cursor-default select-none pt-2 px-6"
        >
          <p className="font-sans text-[12px] text-[#BBBBBB] mb-1 text-center">
            {t('profile.versionText')}
          </p>
        </div>
        <p className="font-sans text-[11px] text-[#CCCCCC] text-center">
          {t('profile.sourcesText')}
        </p>
      </div>

      {/* Legal Modals */}
      {legalModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end justify-center sm:items-center">
          <div className="bg-surface w-full sm:w-[400px] h-[90vh] sm:h-[600px] rounded-t-2xl sm:rounded-2xl flex flex-col">
            <div className="flex justify-between items-center p-4 border-b border-border-main shrink-0">
              <h2 className="font-sans font-semibold text-[16px] text-text-primary">
                {legalModal === 'privacy' ? t('profile.privacyPolicy') : t('profile.termsOfService')}
              </h2>
              <button onClick={() => setLegalModal(null)} className="p-2 active:opacity-50">
                <X size={20} className="text-text-tertiary" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">
              <div className="font-sans text-[14px] text-[#333333] leading-[22px] whitespace-pre-line">
                {legalModal === 'privacy' ? PRIVACY_POLICY : TERMS_OF_SERVICE}
              </div>
              <div className="mt-8 pt-4 border-t border-border-light text-center">
                <span className="font-sans text-[12px] text-text-tertiary">{t('profile.kbFooter').split('\n')[1]}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Feedback Modal */}
      <AnimatePresence>
        {feedbackModalOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setFeedbackModalOpen(false)}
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
                <div className="w-8" /> {/* Spacer for centering */}
                <h3 className="font-sans font-semibold text-[17px] text-text-primary text-center">{t('profile.feedbackTitle')}</h3>
                <button onClick={() => setFeedbackModalOpen(false)} className="p-2 active:opacity-50">
                  <X size={20} className="text-text-tertiary" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
                {/* Rating */}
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
                        className={star <= feedbackRating ? "fill-[#FFC107] text-[#FFC107]" : "fill-[#E8E8E4] text-[#E8E8E4]"} 
                      />
                    </button>
                  ))}
                </div>

                {/* Topic */}
                <div>
                  <span className="font-sans font-medium text-[14px] text-text-primary mb-2 block">{t('profile.feedbackTopic')}</span>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { id: 'bug', label: t('profile.topics.bug') },
                      { id: 'idea', label: t('profile.topics.idea') },
                      { id: 'question', label: t('profile.topics.question') },
                      { id: 'other', label: t('profile.topics.other') }
                    ].map((topic) => (
                      <button
                        key={topic.id}
                        onClick={() => {
                          if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                          setFeedbackTopic(topic.id as any);
                        }}
                        className={clsx(
                          "px-4 py-2 rounded-full font-sans font-medium text-[14px] transition-colors",
                          feedbackTopic === topic.id 
                            ? "bg-primary text-white" 
                            : "bg-[#F5F5F0] text-[#666666]"
                        )}
                      >
                        {topic.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Message */}
                <div>
                  <span className="font-sans font-medium text-[14px] text-text-primary mb-2 block">{t('profile.feedbackMessage')}</span>
                  <textarea
                    value={feedbackMessage}
                    onChange={(e) => setFeedbackMessage(e.target.value)}
                    placeholder={t('profile.feedbackMessagePlaceholder')}
                    className="w-full min-h-[120px] p-3 bg-surface border-[1.5px] border-[#E8E8E4] rounded-xl font-sans text-[14px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-primary resize-none"
                  />
                </div>

                {/* Email */}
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
                    const body = encodeURIComponent(`${t('profile.rating')}: ${feedbackRating}\n${t('profile.feedbackTopic')}: ${feedbackTopic}\n\n${feedbackMessage}\n\n${t('profile.feedbackEmail')}: ${feedbackEmail}\n${t('profile.version')}`);
                    window.location.href = `mailto:support@incianalyzer.app?subject=${subject}&body=${body}`;
                    setFeedbackModalOpen(false);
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

      {/* Rating Modal */}
      <AnimatePresence>
        {ratingModalOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setRatingModalOpen(false)}
              className="fixed inset-0 bg-black/40 z-[70] backdrop-blur-[2px]"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="fixed top-1/2 left-8 right-8 -translate-y-1/2 bg-surface rounded-3xl z-[80] p-6 shadow-xl text-center"
            >
              <div className="w-16 h-16 bg-primary-light rounded-full flex items-center justify-center mx-auto mb-4">
                <Star size={32} className="text-primary fill-primary" />
              </div>
              <h3 className="font-sans font-semibold text-[20px] text-text-primary mb-2">{t('profile.ratingTitle')}</h3>
              <p className="font-sans text-[14px] text-text-secondary mb-6">
                {t('profile.ratingDesc')}
              </p>
              
              <div className="flex gap-3">
                <button 
                  onClick={() => {
                    if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                    setRatingModalOpen(false);
                    setFeedbackModalOpen(true);
                  }}
                  className="flex-1 h-[52px] bg-surface-secondary text-text-primary rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform"
                >
                  {t('profile.ratingNo')}
                </button>
                <button 
                  onClick={() => {
                    if (profile.haptics && navigator.vibrate) navigator.vibrate([10, 30, 10]);
                    setRatingModalOpen(false);
                    const opened = openAppStoreReview();
                    if (!opened) {
                      window.open('https://apps.apple.com/', '_blank', 'noopener,noreferrer');
                    }
                  }}
                  className="flex-1 h-[52px] bg-primary text-white rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform"
                >
                  {t('profile.ratingYes')}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Knowledge Base Modal */}
      <AnimatePresence>
        {knowledgeBaseModalOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setKnowledgeBaseModalOpen(false)}
              className="fixed inset-0 bg-black/40 z-[70] backdrop-blur-[2px]"
            />
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-0 right-0 bg-background rounded-t-[24px] z-[80] h-[85vh] flex flex-col"
            >
              <div className="pt-2 pb-4 shrink-0 px-4 flex justify-between items-center border-b border-border-light">
                <div className="w-8" />
                <h3 className="font-sans font-semibold text-[17px] text-text-primary text-center">{t('profile.kbTitle')}</h3>
                <button onClick={() => setKnowledgeBaseModalOpen(false)} className="p-2 active:opacity-50">
                  <X size={20} className="text-text-tertiary" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-6 space-y-4">
                {/* OBF */}
                <div className="bg-surface border border-border-main rounded-2xl p-4">
                  <h4 className="font-sans font-semibold text-[16px] text-text-primary mb-2">Open Beauty Facts</h4>
                  <p className="font-sans text-[14px] text-text-secondary mb-1">{t('profile.kbOBFDesc1')}</p>
                  <p className="font-sans text-[14px] text-text-secondary mb-4">{t('profile.kbOBFDesc2')}</p>
                  <button className="text-primary font-sans font-medium text-[14px]">{t('profile.openSite')}</button>
                </div>

                {/* CosIng */}
                <div className="bg-surface border border-border-main rounded-2xl p-4">
                  <h4 className="font-sans font-semibold text-[16px] text-text-primary mb-2">CosIng (EU)</h4>
                  <p className="font-sans text-[14px] text-text-secondary mb-1">{t('profile.kbCosIngDesc1')}</p>
                  <p className="font-sans text-[14px] text-text-secondary mb-4">{t('profile.kbCosIngDesc2')}</p>
                  <button className="text-primary font-sans font-medium text-[14px]">{t('profile.openSite')}</button>
                </div>

                {/* AI */}
                <div className="bg-surface border border-border-main rounded-2xl p-4">
                  <h4 className="font-sans font-semibold text-[16px] text-text-primary mb-2">Groq / Llama 3.1</h4>
                  <p className="font-sans text-[14px] text-text-secondary mb-1">{t('profile.kbGroqDesc1')}</p>
                  <p className="font-sans text-[14px] text-text-secondary">{t('profile.kbGroqDesc2')}</p>
                </div>

                {/* Gemini */}
                <div className="bg-surface border border-border-main rounded-2xl p-4">
                  <h4 className="font-sans font-semibold text-[16px] text-text-primary mb-2">Google Gemini</h4>
                  <p className="font-sans text-[14px] text-text-secondary mb-1">{t('profile.kbGeminiDesc1')}</p>
                  <p className="font-sans text-[14px] text-text-secondary">{t('profile.kbGeminiDesc2')}</p>
                </div>

                <div className="text-center pt-4">
                  <p className="font-sans text-[12px] text-text-tertiary leading-relaxed whitespace-pre-line">
                    {t('profile.kbFooter')}
                  </p>
                </div>
              </div>

              <div className="p-4 bg-background/90 backdrop-blur-sm border-t border-border-light pb-safe">
                <button 
                  onClick={() => {
                    if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                    window.location.href = "mailto:support@incianalyzer.app?subject=[INCI Analyzer] Suggest Ingredient";
                  }}
                  className="w-full h-[52px] border-[1.5px] border-primary text-primary rounded-2xl font-sans font-semibold text-[16px] active:bg-primary-light transition-colors"
                >
                  {t('profile.kbSuggest')}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* What's New Modal */}
      <AnimatePresence>
        {whatsNewModalOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setWhatsNewModalOpen(false)}
              className="fixed inset-0 bg-black/40 z-[70] backdrop-blur-[2px]"
            />
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-0 right-0 bg-background rounded-t-[24px] z-[80] h-[85vh] flex flex-col"
            >
              <div className="pt-2 pb-4 shrink-0 px-4 flex justify-between items-center border-b border-border-light">
                <div className="w-8" />
                <h3 className="font-sans font-semibold text-[17px] text-text-primary text-center">{t('profile.whatsNewTitle')}</h3>
                <button onClick={() => setWhatsNewModalOpen(false)} className="p-2 active:opacity-50">
                  <X size={20} className="text-text-tertiary" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto px-4 py-6">
                <div className="mb-8">
                  <h4 className="font-sans font-semibold text-[18px] text-primary mb-1">{t('profile.version')}</h4>
                  <p className="font-sans text-[13px] text-text-tertiary mb-4">{t('profile.whatsNewDate')}</p>
                  
                  <ul className="space-y-3">
                    <li className="flex items-start">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary mt-2 mr-3 shrink-0" />
                      <span className="font-sans text-[15px] text-text-primary leading-relaxed">{t('profile.whatsNewItem1')}</span>
                    </li>
                    <li className="flex items-start">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary mt-2 mr-3 shrink-0" />
                      <span className="font-sans text-[15px] text-text-primary leading-relaxed">{t('profile.whatsNewItem2')}</span>
                    </li>
                    <li className="flex items-start">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary mt-2 mr-3 shrink-0" />
                      <span className="font-sans text-[15px] text-text-primary leading-relaxed">{t('profile.whatsNewItem3')}</span>
                    </li>
                    <li className="flex items-start">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary mt-2 mr-3 shrink-0" />
                      <span className="font-sans text-[15px] text-text-primary leading-relaxed">{t('profile.whatsNewItem4')}</span>
                    </li>
                    <li className="flex items-start">
                      <div className="w-1.5 h-1.5 rounded-full bg-primary mt-2 mr-3 shrink-0" />
                      <span className="font-sans text-[15px] text-text-primary leading-relaxed">{t('profile.whatsNewItem5')}</span>
                    </li>
                  </ul>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      
      {/* Strict Mode Modal */}
      <AnimatePresence>
        {strictModeModalOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setStrictModeModalOpen(false)}
              className="fixed inset-0 bg-black/40 z-[70] backdrop-blur-[2px]"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="fixed top-1/2 left-8 right-8 -translate-y-1/2 bg-surface rounded-3xl z-[80] p-6 shadow-xl"
            >
              <div className="w-16 h-16 bg-[#FFF4F4] rounded-full flex items-center justify-center mx-auto mb-4 border border-[#FFD6D6]">
                <Shield size={32} className="text-status-danger" />
              </div>
              <h3 className="font-sans font-semibold text-[20px] text-text-primary text-center mb-2">{t('profile.strictMode')}</h3>
              <p className="font-sans text-[14px] text-text-secondary text-center mb-6 leading-relaxed">
                {t('profile.strictModeWarning')}
              </p>
              
              <div className="space-y-3">
                <button 
                  onClick={() => {
                    updateProfile({ strictMode: true });
                    setStrictModeModalOpen(false);
                    if (profile.haptics && navigator.vibrate) navigator.vibrate([10, 30, 10]);
                  }}
                  className="w-full h-[52px] bg-status-danger text-white rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform"
                >
                  {t('profile.enable')}
                </button>
                <button 
                  onClick={() => setStrictModeModalOpen(false)}
                  className="w-full h-[52px] bg-surface-secondary text-text-primary rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform"
                >
                  {t('profile.cancel')}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Clear Cache Modal */}
      <AnimatePresence>
        {clearCacheModalOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setClearCacheModalOpen(false)}
              className="fixed inset-0 bg-black/40 z-[70] backdrop-blur-[2px]"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="fixed top-1/2 left-8 right-8 -translate-y-1/2 bg-surface rounded-3xl z-[80] p-6 shadow-xl"
            >
              <h3 className="font-sans font-semibold text-[20px] text-text-primary text-center mb-2">{t('profile.clearCacheTitle')}</h3>
              <p className="font-sans text-[14px] text-text-secondary text-center mb-6 leading-relaxed whitespace-pre-line">
                {t('profile.clearCacheDesc')}
              </p>
              
              <div className="space-y-3">
                <button 
                  onClick={() => {
                    setCacheSize('0 MB');
                    setClearCacheModalOpen(false);
                    if (profile.haptics && navigator.vibrate) navigator.vibrate([10, 30, 10]);
                    // Toast would be here
                  }}
                  className="w-full h-[52px] bg-status-danger text-white rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform"
                >
                  {t('profile.clear')}
                </button>
                <button 
                  onClick={() => setClearCacheModalOpen(false)}
                  className="w-full h-[52px] bg-surface-secondary text-text-primary rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform"
                >
                  {t('profile.cancel')}
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Problems Modal */}
      <AnimatePresence>
        {problemsModalOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setProblemsModalOpen(false)}
              className="fixed inset-0 bg-black/40 z-[70] backdrop-blur-[2px]"
            />
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 25, stiffness: 200 }}
              className="fixed bottom-0 left-0 right-0 bg-background rounded-t-[24px] z-[80] h-[85vh] flex flex-col"
            >
              <div className="pt-2 pb-4 shrink-0 px-4">
                <div className="w-10 h-1 bg-border-main rounded-full mx-auto mb-4" />
                <h3 className="font-sans font-semibold text-[17px] text-text-primary text-center">{t('profile.selectProblems')}</h3>
                <p className="font-sans text-[13px] text-text-tertiary text-center mt-1">{t('profile.selectProblemsSub')}</p>
                
                <div className="mt-4 relative">
                  <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
                  <input 
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('profile.search')}
                    className="w-full h-10 bg-surface border border-border-main rounded-xl pl-10 pr-4 font-sans text-[14px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-4 pb-24">
                <div className="bg-surface border border-border-main rounded-2xl overflow-hidden">
                  {filteredProblems.map((problem, index, arr) => {
                    const isSelected = tempConcerns.includes(problem.id);
                    return (
                      <div key={problem.id}>
                        <button 
                          onClick={() => {
                            if (navigator.vibrate) navigator.vibrate(10);
                            toggleTempConcern(problem.id);
                          }}
                          className="w-full h-12 px-4 flex items-center justify-between active:bg-surface-secondary transition-colors text-left"
                        >
                          <div className="flex items-center flex-1">
                            <span className="text-[20px] mr-3">{problem.icon}</span>
                            <span className="font-sans font-medium text-[14px] text-text-primary">{t(`problems.${problem.id}` as any)}</span>
                          </div>
                          <div className={clsx(
                            "w-5 h-5 rounded-full border flex items-center justify-center transition-colors",
                            isSelected ? "bg-primary border-primary" : "border-border-main"
                          )}>
                            {isSelected && <Check size={12} className="text-white" />}
                          </div>
                        </button>
                        {index < arr.length - 1 && <div className="h-[1px] bg-border-light ml-11" />}
                      </div>
                    );
                  })}
                  {filteredProblems.length === 0 && (
                    <div className="p-6 text-center text-text-tertiary font-sans text-[14px]">
                      {t('profile.nothingFound')}
                    </div>
                  )}
                </div>
              </div>

              <div className="absolute bottom-0 left-0 right-0 p-4 bg-background/90 backdrop-blur-sm border-t border-border-light pb-safe">
                <button 
                  onClick={saveProblems}
                  className="w-full h-[52px] bg-primary text-white rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform shadow-sm"
                >
                  {t('profile.done')} ({tempConcerns.length})
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Leaving App Confirmation Modal */}
      <AnimatePresence>
        {leavingAppOpen && (
          <>
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setLeavingAppOpen(false)}
              className="fixed inset-0 bg-black/40 z-[70] backdrop-blur-[2px]"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="fixed top-1/2 left-8 right-8 -translate-y-1/2 bg-surface rounded-3xl z-[80] p-6 shadow-xl text-center"
            >
              <h3 className="font-sans font-semibold text-[20px] text-text-primary mb-2">Оформление Premium</h3>
              <p className="font-sans text-[14px] text-text-secondary mb-4">
                Напишите разработчику в Telegram для активации подписки. Пожалуйста, скопируйте шаблон ниже.
              </p>
              
              <div className="bg-[#F5F5F0] rounded-xl p-3 mb-6 text-left border border-border-light relative group cursor-pointer"
                   onClick={() => {
                     const text = `Привет! Хочу оформить Premium подписку на INCI Analyzer.\nМой email: ${profile.email || 'укажите_ваш_email'}`;
                     navigator.clipboard.writeText(text);
                     addToast("Шаблон скопирован!", "success");
                     if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                   }}>
                <p className="font-sans text-[13px] text-text-primary whitespace-pre-wrap font-mono">
                  Привет! Хочу оформить Premium подписку на INCI Analyzer.
                  Мой email: {profile.email || 'укажите_ваш_email'}
                </p>
                <div className="absolute top-2 right-2 text-text-tertiary group-active:text-primary transition-colors">
                  <FileText size={16} />
                </div>
              </div>
              
              <div className="flex gap-3">
                <button 
                  onClick={() => {
                    if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                    setLeavingAppOpen(false);
                  }}
                  className="flex-1 h-[52px] bg-surface-secondary text-text-primary rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform"
                >
                  Отмена
                </button>
                <button 
                  onClick={() => {
                    if (profile.haptics && navigator.vibrate) navigator.vibrate(10);
                    setLeavingAppOpen(false);
                    window.open('https://t.me/your_telegram_username', '_blank');
                  }}
                  className="flex-1 h-[52px] bg-[#2AABEE] text-white rounded-2xl font-sans font-semibold text-[16px] active:scale-95 transition-transform flex items-center justify-center gap-2"
                >
                  <MessageSquare size={18} />
                  Telegram
                </button>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

    </div>
  );
}

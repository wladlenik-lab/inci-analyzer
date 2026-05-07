import React, { useState, useEffect } from 'react';
import { useAppStore } from '../../store/appStore';
import { CosmeticBagItem } from '../../types';
import { spiritAIService, type PersonalizedAdvice } from '../../services/spiritAIService';
import { 
  User, 
  Target, 
  Calendar, 
  Sun, 
  Cloud, 
  Snowflake, 
  Heart,
  Clock,
  Sparkles,
  X,
  ChevronDown,
  ChevronUp
} from 'lucide-react';

interface PersonalizedAdviceProps {
  isVisible: boolean;
  onClose: () => void;
}

export function PersonalizedAdvice({ isVisible, onClose }: PersonalizedAdviceProps) {
  const { cosmeticBag } = useAppStore();
  const [advice, setAdvice] = useState<PersonalizedAdvice | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [expandedSection, setExpandedSection] = useState<string | null>('optimizations');
  const [skinType, setSkinType] = useState('');
  const [concerns, setConcerns] = useState<string[]>([]);

  const availableConcerns = [
    'Сухость', 'Жирность', 'Комбинированная', 'Чувствительность',
    'Акне', 'Пигментация', 'Морщины', 'Тусклый цвет',
    'Расширенные поры', 'Темные круги', 'Потеря упругости'
  ];

  useEffect(() => {
    if (isVisible && cosmeticBag.length > 0) {
      loadAdvice();
    }
  }, [isVisible, cosmeticBag]);

  const loadAdvice = async () => {
    setIsLoading(true);
    try {
      const result = await spiritAIService.getPersonalizedAdvice(
        cosmeticBag, 
        skinType || undefined, 
        concerns.length > 0 ? concerns : undefined
      );
      setAdvice(result);
    } catch (error) {
      console.error('Failed to load personalized advice:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleConcern = (concern: string) => {
    setConcerns(prev => 
      prev.includes(concern) 
        ? prev.filter(c => c !== concern)
        : [...prev, concern]
    );
  };

  const toggleSection = (section: string) => {
    setExpandedSection(expandedSection === section ? null : section);
  };

  const getSeasonIcon = (season: string) => {
    switch (season.toLowerCase()) {
      case 'зима':
        return <Snowflake className="w-4 h-4 text-blue-500" />;
      case 'весна':
        return <Sparkles className="w-4 h-4 text-green-500" />;
      case 'лето':
        return <Sun className="w-4 h-4 text-yellow-500" />;
      case 'осень':
        return <Cloud className="w-4 h-4 text-orange-500" />;
      default:
        return <Calendar className="w-4 h-4 text-gray-500" />;
    }
  };

  if (!isVisible) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="px-6 py-4 border-b border-border-main sticky top-0 bg-white">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-full bg-linear-to-br from-pink-500 to-purple-500 text-white flex items-center justify-center">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-primary">Персональные советы</h2>
                <p className="text-sm text-text-tertiary">AI рекомендации для вашей кожи</p>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 text-text-tertiary hover:text-secondary transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {isLoading ? (
          <div className="py-12 text-center">
            <div className="w-16 h-16 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-4" />
            <p className="text-secondary font-medium">AI анализирует ваши потребности...</p>
            <p className="text-xs text-text-tertiary mt-2">Создаем персонализированные рекомендации</p>
          </div>
        ) : (
          <div className="p-6 space-y-6">
            {/* Personalization Options */}
            <div className="bg-surface rounded-xl p-4 border border-border-main">
              <h3 className="font-semibold text-primary mb-4">Настройте анализ под себя</h3>
              
              {/* Skin Type */}
              <div className="mb-4">
                <label className="block text-sm font-medium text-primary mb-2">Тип кожи (опционально)</label>
                <select
                  value={skinType}
                  onChange={(e) => setSkinType(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-border-main focus:outline-none focus:border-primary"
                >
                  <option value="">Не указан</option>
                  <option value="Сухая">Сухая</option>
                  <option value="Жирная">Жирная</option>
                  <option value="Комбинированная">Комбинированная</option>
                  <option value="Нормальная">Нормальная</option>
                  <option value="Чувствительная">Чувствительная</option>
                </select>
              </div>

              {/* Concerns */}
              <div>
                <label className="block text-sm font-medium text-primary mb-2">Проблемы кожи (выберите несколько)</label>
                <div className="flex flex-wrap gap-2">
                  {availableConcerns.map((concern) => (
                    <button
                      key={concern}
                      onClick={() => toggleConcern(concern)}
                      className={`px-3 py-1 rounded-full text-sm transition-colors ${
                        concerns.includes(concern)
                          ? 'bg-primary text-white'
                          : 'bg-[#F5F1ED] text-[#8B7355] hover:bg-[#E8E0D8]'
                      }`}
                    >
                      {concern}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={loadAdvice}
                className="w-full mt-4 py-2 rounded-lg bg-primary text-white font-medium hover:bg-primary-dark transition-colors"
              >
                Обновить рекомендации
              </button>
            </div>

            {advice && (
              <>
                {/* Skin Type & Concerns */}
                {(advice.skinType || advice.concerns.length > 0) && (
                  <div className="bg-linear-to-r from-purple-50 to-pink-50 rounded-xl p-4">
                    <h3 className="font-semibold text-primary mb-3">Ваш профиль кожи</h3>
                    {advice.skinType && (
                      <div className="mb-2">
                        <span className="text-sm font-medium text-text-tertiary">Тип кожи:</span>
                        <span className="ml-2 text-sm font-medium text-purple-900">{advice.skinType}</span>
                      </div>
                    )}
                    {advice.concerns.length > 0 && (
                      <div>
                        <span className="text-sm font-medium text-text-tertiary">Основные проблемы:</span>
                        <div className="flex flex-wrap gap-1 mt-1">
                          {advice.concerns.map((concern, index) => (
                            <span key={index} className="text-xs bg-purple-100 text-purple-800 px-2 py-1 rounded">
                              {concern}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Goals */}
                {advice.goals.length > 0 && (
                  <div>
                    <button
                      onClick={() => toggleSection('goals')}
                      className="w-full flex items-center justify-between p-4 bg-surface rounded-xl border border-border-main hover:bg-[#FAF8F5] transition-colors"
                    >
                      <div className="flex items-center space-x-3">
                        <Target className="w-5 h-5 text-green-500" />
                        <h3 className="font-semibold text-primary">Рекомендуемые цели</h3>
                        <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full">
                          {advice.goals.length}
                        </span>
                      </div>
                      {expandedSection === 'goals' ? (
                        <ChevronUp className="w-5 h-5 text-text-tertiary" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-text-tertiary" />
                      )}
                    </button>

                    {expandedSection === 'goals' && (
                      <div className="mt-3 space-y-2">
                        {advice.goals.map((goal, index) => (
                          <div key={index} className="flex items-center space-x-3 p-3 bg-green-50 rounded-lg">
                            <Target className="w-4 h-4 text-green-600 shrink-0" />
                            <p className="text-sm text-green-800">{goal}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Routine Optimizations */}
                {advice.routineOptimizations.length > 0 && (
                  <div>
                    <button
                      onClick={() => toggleSection('optimizations')}
                      className="w-full flex items-center justify-between p-4 bg-surface rounded-xl border border-border-main hover:bg-[#FAF8F5] transition-colors"
                    >
                      <div className="flex items-center space-x-3">
                        <Clock className="w-5 h-5 text-blue-500" />
                        <h3 className="font-semibold text-primary">Оптимизация рутин</h3>
                        <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
                          {advice.routineOptimizations.length}
                        </span>
                      </div>
                      {expandedSection === 'optimizations' ? (
                        <ChevronUp className="w-5 h-5 text-text-tertiary" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-text-tertiary" />
                      )}
                    </button>

                    {expandedSection === 'optimizations' && (
                      <div className="mt-3 space-y-3">
                        {advice.routineOptimizations.map((opt, index) => (
                          <div key={index} className="bg-surface rounded-xl p-4 border border-border-main">
                            <div className="flex items-center justify-between mb-2">
                              <h4 className="font-medium text-primary">{opt.timing}</h4>
                              <span className="text-xs text-text-tertiary">{opt.frequency}</span>
                            </div>
                            <div className="flex flex-wrap gap-1">
                              {opt.products.map((product, pIndex) => (
                                <span key={pIndex} className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">
                                  {product}
                                </span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Lifestyle Tips */}
                {advice.lifestyleTips.length > 0 && (
                  <div>
                    <button
                      onClick={() => toggleSection('lifestyle')}
                      className="w-full flex items-center justify-between p-4 bg-surface rounded-xl border border-border-main hover:bg-[#FAF8F5] transition-colors"
                    >
                      <div className="flex items-center space-x-3">
                        <Heart className="w-5 h-5 text-red-500" />
                        <h3 className="font-semibold text-primary">Советы по образу жизни</h3>
                        <span className="text-xs bg-red-100 text-red-800 px-2 py-1 rounded-full">
                          {advice.lifestyleTips.length}
                        </span>
                      </div>
                      {expandedSection === 'lifestyle' ? (
                        <ChevronUp className="w-5 h-5 text-text-tertiary" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-text-tertiary" />
                      )}
                    </button>

                    {expandedSection === 'lifestyle' && (
                      <div className="mt-3 space-y-2">
                        {advice.lifestyleTips.map((tip, index) => (
                          <div key={index} className="flex items-center space-x-3 p-3 bg-red-50 rounded-lg">
                            <Heart className="w-4 h-4 text-red-600 shrink-0" />
                            <p className="text-sm text-red-800">{tip}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Seasonal Adjustments */}
                {advice.seasonalAdjustments.length > 0 && (
                  <div>
                    <button
                      onClick={() => toggleSection('seasonal')}
                      className="w-full flex items-center justify-between p-4 bg-surface rounded-xl border border-border-main hover:bg-[#FAF8F5] transition-colors"
                    >
                      <div className="flex items-center space-x-3">
                        <Calendar className="w-5 h-5 text-orange-500" />
                        <h3 className="font-semibold text-primary">Сезонные корректировки</h3>
                        <span className="text-xs bg-orange-100 text-orange-800 px-2 py-1 rounded-full">
                          {advice.seasonalAdjustments.length}
                        </span>
                      </div>
                      {expandedSection === 'seasonal' ? (
                        <ChevronUp className="w-5 h-5 text-text-tertiary" />
                      ) : (
                        <ChevronDown className="w-5 h-5 text-text-tertiary" />
                      )}
                    </button>

                    {expandedSection === 'seasonal' && (
                      <div className="mt-3 space-y-3">
                        {advice.seasonalAdjustments.map((adj, index) => (
                          <div key={index} className="bg-surface rounded-xl p-4 border border-border-main">
                            <div className="flex items-center space-x-3 mb-3">
                              {getSeasonIcon(adj.season)}
                              <h4 className="font-medium text-primary">{adj.season}</h4>
                            </div>
                            <div className="space-y-2">
                              {adj.changes.map((change, cIndex) => (
                                <div key={cIndex} className="flex items-center space-x-2">
                                  <div className="w-1.5 h-1.5 bg-orange-500 rounded-full" />
                                  <p className="text-sm text-text-tertiary">{change}</p>
                                </div>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

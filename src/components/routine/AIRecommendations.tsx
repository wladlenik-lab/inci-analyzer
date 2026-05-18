import React, { useState, useEffect, useMemo } from 'react';
import { useAppStore } from '../../store';
import { ProductType, RoutineType } from '../../types';
import { spiritAIService, AIRecommendation, RoutineAnalysis } from '../../services/spiritAIService';
import { 
  Brain, 
  AlertTriangle, 
  CheckCircle, 
  Info, 
  Lightbulb, 
  Clock, 
  Shuffle,
  Plus,
  X,
  ChevronDown,
  ChevronUp,
  Sparkles
} from 'lucide-react';

interface AIRecommendationsProps {
  routineType: RoutineType;
  isVisible: boolean;
  onClose: () => void;
}

export function AIRecommendations({ routineType, isVisible, onClose }: AIRecommendationsProps) {
  const { cosmeticBag } = useAppStore();
  const [analysis, setAnalysis] = useState<RoutineAnalysis | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [expandedSection, setExpandedSection] = useState<string | null>('recommendations');
  const [applyingRecommendation, setApplyingRecommendation] = useState<string | null>(null);

  const routineProducts = useMemo(
    () =>
      cosmeticBag.filter(
        item => item.timeOfDay === routineType || item.timeOfDay === 'both'
      ),
    [cosmeticBag, routineType],
  );

  useEffect(() => {
    if (isVisible && routineProducts.length > 0) {
      loadAnalysis();
    }
  }, [isVisible, routineProducts, routineType]);

  const loadAnalysis = async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const result = await spiritAIService.analyzeRoutine(routineProducts, routineType);
      setAnalysis(result);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Не удалось загрузить AI анализ';
      setErrorMessage(
        message === 'AI service unavailable'
          ? 'AI-сервис недоступен локально. Запустите Ollama или добавьте GROQ_API_KEYS в .env.'
          : message,
      );
    } finally {
      setIsLoading(false);
    }
  };

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case 'critical':
        return <AlertTriangle className="w-4 h-4 text-red-500" />;
      case 'warning':
        return <AlertTriangle className="w-4 h-4 text-orange-500" />;
      case 'info':
        return <Info className="w-4 h-4 text-blue-500" />;
      case 'success':
        return <CheckCircle className="w-4 h-4 text-green-500" />;
      default:
        return <Info className="w-4 h-4 text-gray-500" />;
    }
  };

  const getRecommendationIcon = (type: string) => {
    switch (type) {
      case 'conflict':
        return <AlertTriangle className="w-5 h-5 text-red-500" />;
      case 'synergy':
        return <Sparkles className="w-5 h-5 text-purple-500" />;
      case 'missing_step':
        return <Plus className="w-5 h-5 text-blue-500" />;
      case 'timing':
        return <Clock className="w-5 h-5 text-orange-500" />;
      case 'order':
        return <Shuffle className="w-5 h-5 text-green-500" />;
      default:
        return <Lightbulb className="w-5 h-5 text-yellow-500" />;
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-600';
    if (score >= 60) return 'text-yellow-600';
    return 'text-red-600';
  };

  const getScoreBgColor = (score: number) => {
    if (score >= 80) return 'bg-green-100';
    if (score >= 60) return 'bg-yellow-100';
    return 'bg-red-100';
  };

  const toggleSection = (section: string) => {
    setExpandedSection(expandedSection === section ? null : section);
  };

  const bagProductTypes: ProductType[] = [
    'cleanser',
    'toner',
    'serum',
    'cream',
    'mask',
    'spf',
    'eye_cream',
    'essence',
    'ampoule',
    'other',
  ];

  const normalizeBagProductType = (raw?: string): ProductType => {
    if (raw && bagProductTypes.includes(raw as ProductType)) {
      return raw as ProductType;
    }
    return 'other';
  };

  const applyRecommendation = async (recommendation: AIRecommendation) => {
    const action = recommendation.action;
    if (!action) {
      useAppStore.getState().addToast('Для этой рекомендации нет действия', 'warning');
      return;
    }

    setApplyingRecommendation(recommendation.id);
    try {
      const {
        addToCosmeticBag,
        removeFromCosmeticBag,
        moveItemTimeOfDay,
        updateCosmeticBag,
        addToast,
      } = useAppStore.getState();

      switch (action.type) {
        case 'add_product': {
          const pt = normalizeBagProductType(action.productType);
          const timing =
            action.newTiming === 'am' || action.newTiming === 'pm'
              ? action.newTiming
              : routineType;
          addToCosmeticBag({
            id: crypto.randomUUID(),
            name: recommendation.title.slice(0, 120),
            productType: pt,
            ingredients: [],
            addedAt: new Date().toISOString(),
            timeOfDay: timing,
            position: routineProducts.length,
          });
          addToast('В косметичку добавлен слот под рекомендованный продукт', 'success');
          break;
        }
        case 'remove_product': {
          if (!action.productId) {
            addToast('Не указан продукт для удаления', 'warning');
            break;
          }
          removeFromCosmeticBag(action.productId);
          addToast('Продукт убран из косметички', 'success');
          break;
        }
        case 'change_timing': {
          if (!action.productId || !action.newTiming) {
            addToast('Недостаточно данных для смены времени применения', 'warning');
            break;
          }
          moveItemTimeOfDay(action.productId, action.newTiming);
          addToast('Время применения обновлено', 'success');
          break;
        }
        case 'reorder': {
          const order = analysis?.optimalOrder;
          if (!order?.length) {
            addToast('Нет данных для перестановки порядка', 'warning');
            break;
          }
          order.forEach((name, index) => {
            const item = routineProducts.find((p) => p.name === name);
            if (item) {
              updateCosmeticBag(item.id, { position: index });
            }
          });
          addToast('Порядок продуктов обновлён по рекомендации AI', 'success');
          break;
        }
        default:
          addToast('Тип действия пока не поддерживается', 'info');
      }
    } finally {
      setApplyingRecommendation(null);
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
              <div className="w-10 h-10 rounded-full bg-linear-to-br from-purple-500 to-pink-500 text-white flex items-center justify-center">
                <Brain className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-primary">AI Анализ рутины</h2>
                <p className="text-sm text-text-tertiary">
                  {routineType === 'am' ? 'Утренний' : 'Вечерний'} уход
                </p>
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
            <p className="text-secondary font-medium">AI анализирует вашу рутину...</p>
            <p className="text-xs text-text-tertiary mt-2">Это может занять несколько секунд</p>
          </div>
        ) : errorMessage ? (
          <div className="py-12 px-6 text-center">
            <AlertTriangle className="w-16 h-16 text-orange-500 mx-auto mb-4" />
            <p className="text-secondary font-medium">AI анализ сейчас недоступен</p>
            <p className="text-sm text-text-tertiary mt-2">{errorMessage}</p>
          </div>
        ) : analysis ? (
          <div className="p-6 space-y-6">
            {/* Overall Score */}
            <div className={`${getScoreBgColor(analysis.overallScore)} rounded-xl p-4`}>
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-primary mb-1">Общая оценка рутины</h3>
                  <p className="text-sm text-text-tertiary">На основе анализа продуктов и их сочетания</p>
                </div>
                <div className={`text-3xl font-bold ${getScoreColor(analysis.overallScore)}`}>
                  {analysis.overallScore}%
                </div>
              </div>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-3 gap-4">
              <div className="bg-green-50 rounded-lg p-3 text-center">
                <CheckCircle className="w-5 h-5 text-green-600 mx-auto mb-1" />
                <div className="text-lg font-semibold text-green-900">{analysis.strengths.length}</div>
                <div className="text-xs text-green-700">Сильные стороны</div>
              </div>
              <div className="bg-orange-50 rounded-lg p-3 text-center">
                <AlertTriangle className="w-5 h-5 text-orange-600 mx-auto mb-1" />
                <div className="text-lg font-semibold text-orange-900">{analysis.concerns.length}</div>
                <div className="text-xs text-orange-700">На что обратить внимание</div>
              </div>
              <div className="bg-blue-50 rounded-lg p-3 text-center">
                <Lightbulb className="w-5 h-5 text-blue-600 mx-auto mb-1" />
                <div className="text-lg font-semibold text-blue-900">{analysis.recommendations.length}</div>
                <div className="text-xs text-blue-700">Рекомендации</div>
              </div>
            </div>

            {/* Recommendations */}
            {analysis.recommendations.length > 0 && (
              <div>
                <button
                  onClick={() => toggleSection('recommendations')}
                  className="w-full flex items-center justify-between p-4 bg-surface rounded-xl border border-border-main hover:bg-[#FAF8F5] transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <Lightbulb className="w-5 h-5 text-yellow-500" />
                    <h3 className="font-semibold text-primary">Рекомендации AI</h3>
                    <span className="text-xs bg-yellow-100 text-yellow-800 px-2 py-1 rounded-full">
                      {analysis.recommendations.length}
                    </span>
                  </div>
                  {expandedSection === 'recommendations' ? (
                    <ChevronUp className="w-5 h-5 text-text-tertiary" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-text-tertiary" />
                  )}
                </button>

                {expandedSection === 'recommendations' && (
                  <div className="mt-3 space-y-3">
                    {analysis.recommendations.map((rec) => (
                      <div key={rec.id} className="bg-surface rounded-xl p-4 border border-border-main">
                        <div className="flex items-start space-x-3">
                          {getRecommendationIcon(rec.type)}
                          <div className="flex-1">
                            <div className="flex items-center space-x-2 mb-2">
                              <h4 className="font-medium text-primary">{rec.title}</h4>
                              {getSeverityIcon(rec.severity)}
                            </div>
                            <p className="text-sm text-text-tertiary mb-3">{rec.description}</p>
                            
                            {rec.products && rec.products.length > 0 && (
                              <div className="mb-3">
                                <p className="text-xs font-medium text-text-tertiary mb-1">Затронутые продукты:</p>
                                <div className="flex flex-wrap gap-1">
                                  {rec.products.map((product, index) => (
                                    <span key={index} className="text-xs bg-[#F5F1ED] text-[#8B7355] px-2 py-1 rounded">
                                      {product}
                                    </span>
                                  ))}
                                </div>
                              </div>
                            )}

                            <div className="bg-blue-50 rounded-lg p-3 mb-3">
                              <p className="text-sm font-medium text-blue-900 mb-1">Рекомендация:</p>
                              <p className="text-sm text-blue-700">{rec.recommendation}</p>
                            </div>

                            {rec.action && (
                              <button
                                onClick={() => applyRecommendation(rec)}
                                disabled={applyingRecommendation === rec.id}
                                className="w-full py-2 rounded-lg bg-primary text-white text-sm font-medium disabled:opacity-50 hover:bg-primary-dark transition-colors"
                              >
                                {applyingRecommendation === rec.id ? 'Применяется...' : 'Применить рекомендацию'}
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Strengths */}
            {analysis.strengths.length > 0 && (
              <div>
                <button
                  onClick={() => toggleSection('strengths')}
                  className="w-full flex items-center justify-between p-4 bg-surface rounded-xl border border-border-main hover:bg-[#FAF8F5] transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <CheckCircle className="w-5 h-5 text-green-500" />
                    <h3 className="font-semibold text-primary">Сильные стороны</h3>
                    <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full">
                      {analysis.strengths.length}
                    </span>
                  </div>
                  {expandedSection === 'strengths' ? (
                    <ChevronUp className="w-5 h-5 text-text-tertiary" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-text-tertiary" />
                  )}
                </button>

                {expandedSection === 'strengths' && (
                  <div className="mt-3 space-y-2">
                    {analysis.strengths.map((strength, index) => (
                      <div key={index} className="flex items-center space-x-3 p-3 bg-green-50 rounded-lg">
                        <CheckCircle className="w-4 h-4 text-green-600 shrink-0" />
                        <p className="text-sm text-green-800">{strength}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Concerns */}
            {analysis.concerns.length > 0 && (
              <div>
                <button
                  onClick={() => toggleSection('concerns')}
                  className="w-full flex items-center justify-between p-4 bg-surface rounded-xl border border-border-main hover:bg-[#FAF8F5] transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <AlertTriangle className="w-5 h-5 text-orange-500" />
                    <h3 className="font-semibold text-primary">На что обратить внимание</h3>
                    <span className="text-xs bg-orange-100 text-orange-800 px-2 py-1 rounded-full">
                      {analysis.concerns.length}
                    </span>
                  </div>
                  {expandedSection === 'concerns' ? (
                    <ChevronUp className="w-5 h-5 text-text-tertiary" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-text-tertiary" />
                  )}
                </button>

                {expandedSection === 'concerns' && (
                  <div className="mt-3 space-y-2">
                    {analysis.concerns.map((concern, index) => (
                      <div key={index} className="flex items-center space-x-3 p-3 bg-orange-50 rounded-lg">
                        <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0" />
                        <p className="text-sm text-orange-800">{concern}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Missing Steps */}
            {analysis.missingSteps.length > 0 && (
              <div>
                <button
                  onClick={() => toggleSection('missing')}
                  className="w-full flex items-center justify-between p-4 bg-surface rounded-xl border border-border-main hover:bg-[#FAF8F5] transition-colors"
                >
                  <div className="flex items-center space-x-3">
                    <Plus className="w-5 h-5 text-blue-500" />
                    <h3 className="font-semibold text-primary">Пропущенные шаги</h3>
                    <span className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full">
                      {analysis.missingSteps.length}
                    </span>
                  </div>
                  {expandedSection === 'missing' ? (
                    <ChevronUp className="w-5 h-5 text-text-tertiary" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-text-tertiary" />
                  )}
                </button>

                {expandedSection === 'missing' && (
                  <div className="mt-3 space-y-3">
                    {analysis.missingSteps.map((step, index) => (
                      <div key={index} className="bg-surface rounded-xl p-4 border border-border-main">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="font-medium text-primary capitalize">{step.step}</h4>
                          <span className={`text-xs px-2 py-1 rounded-full ${
                            step.importance === 'critical' ? 'bg-red-100 text-red-800' :
                            step.importance === 'recommended' ? 'bg-yellow-100 text-yellow-800' :
                            'bg-gray-100 text-gray-800'
                          }`}>
                            {step.importance === 'critical' ? 'Критично' :
                             step.importance === 'recommended' ? 'Рекомендуется' : 'Опционально'}
                          </span>
                        </div>
                        <p className="text-sm text-text-tertiary">{step.reason}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="py-12 text-center">
            <Brain className="w-16 h-16 text-text-tertiary mx-auto mb-4" />
            <p className="text-secondary font-medium">Нет данных для анализа</p>
            <p className="text-sm text-text-tertiary mt-2">Добавьте продукты в рутину для получения AI рекомендаций</p>
          </div>
        )}
      </div>
    </div>
  );
}

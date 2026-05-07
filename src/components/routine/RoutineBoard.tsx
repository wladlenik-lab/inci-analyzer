import React, { useState, useRef } from 'react';
import { useAppStore } from '../../store/appStore';
import { CosmeticBagItem, ProductType, RoutineType } from '../../types';
import { Sun, Moon, Plus, Clock, ChevronRight, Edit, Trash2, GripVertical, Brain } from 'lucide-react';
import { EditProductModal } from './EditProductModal';
import { AIRecommendations } from './AIRecommendations';

const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  cleanser: 'Очищение',
  toner: 'Тонер',
  serum: 'Сыворотка',
  essence: 'Эссенция',
  ampoule: 'Ампула',
  cream: 'Крем',
  eye_cream: 'Крем для глаз',
  mask: 'Маска',
  spf: 'SPF',
  other: 'Другое',
};

const ROUTINE_ORDER: Record<ProductType, number> = {
  cleanser: 1,
  toner: 2,
  essence: 3,
  ampoule: 4,
  serum: 5,
  eye_cream: 6,
  mask: 7,
  cream: 8,
  spf: 9,
  other: 10,
};

interface RoutineBoardProps {
  routineType: RoutineType;
  onAddProduct: () => void;
}

export function RoutineBoard({ routineType, onAddProduct }: RoutineBoardProps) {
  const { cosmeticBag, removeFromCosmeticBag, updateCosmeticBag } = useAppStore();
  const [draggedItem, setDraggedItem] = useState<CosmeticBagItem | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [editingItem, setEditingItem] = useState<CosmeticBagItem | null>(null);
  const [showAIRecommendations, setShowAIRecommendations] = useState(false);
  const dragCounter = useRef(0);

  // Filter products for current routine
  const routineProducts = cosmeticBag
    .filter(item => item.timeOfDay === routineType || item.timeOfDay === 'both')
    .sort((a, b) => (a.position || ROUTINE_ORDER[a.productType]) - (b.position || ROUTINE_ORDER[b.productType]));

  const handleDragStart = (e: React.DragEvent, item: CosmeticBagItem) => {
    setDraggedItem(item);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/html', e.currentTarget.outerHTML);
  };

  const handleDragEnd = () => {
    setDraggedItem(null);
    setDragOverIndex(null);
    dragCounter.current = 0;
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    
    if (draggedItem) {
      setDragOverIndex(index);
    }
  };

  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    dragCounter.current++;
  };

  const handleDragLeave = (e: React.DragEvent) => {
    dragCounter.current--;
    if (dragCounter.current === 0) {
      setDragOverIndex(null);
    }
  };

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    dragCounter.current = 0;
    setDragOverIndex(null);

    if (!draggedItem) return;

    const draggedIndex = routineProducts.findIndex(item => item.id === draggedItem.id);
    if (draggedIndex === dropIndex) return;

    // Reorder products
    const newProducts = [...routineProducts];
    newProducts.splice(draggedIndex, 1);
    newProducts.splice(dropIndex, 0, draggedItem);

    // Update positions in store
    newProducts.forEach((item, index) => {
      updateCosmeticBag(item.id, { position: index });
    });
  };

  const getWaitTime = (index: number, totalProducts: number): string => {
    if (index === 0) return '0 мин';
    
    // Typical wait times between product types
    const waitTimes: Record<ProductType, number> = {
      cleanser: 0,
      toner: 1,
      essence: 2,
      ampoule: 2,
      serum: 3,
      eye_cream: 2,
      mask: 5,
      cream: 2,
      spf: 5,
      other: 2,
    };

    const currentProduct = routineProducts[index];
    const waitTime = currentProduct ? waitTimes[currentProduct.productType] || 2 : 2;
    
    return `${waitTime} мин`;
  };

  const isLastProduct = (index: number) => index === routineProducts.length - 1;

  return (
    <div className="flex-1 flex flex-col bg-background">
      {/* Header */}
      <div className="px-4 py-4 bg-surface border-b border-border-main shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className={`w-10 h-10 rounded-full bg-linear-to-br ${
              routineType === 'am' 
                ? 'from-yellow-400 to-orange-500' 
                : 'from-indigo-400 to-purple-600'
            } text-white flex items-center justify-center`}>
              {routineType === 'am' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="text-lg font-semibold text-primary">
                {routineType === 'am' ? 'Утренний уход' : 'Вечерний уход'}
              </h2>
              <p className="text-sm text-text-tertiary">
                {routineProducts.length} {routineProducts.length === 1 ? 'продукт' : routineProducts.length < 5 ? 'продукта' : 'продуктов'}
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            {routineProducts.length > 0 && (
              <button
                onClick={() => setShowAIRecommendations(true)}
                className="p-2 bg-linear-to-br from-purple-500 to-pink-500 text-white rounded-lg hover:from-purple-600 hover:to-pink-600 transition-all duration-200 shadow-sm"
                title="AI рекомендации"
              >
                <Brain className="w-5 h-5" />
              </button>
            )}
            <button
              onClick={onAddProduct}
              className="p-2 bg-primary text-white rounded-lg hover:bg-primary-dark transition-colors shadow-sm"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Timeline */}
      <div className="flex-1 overflow-y-auto">
        {routineProducts.length === 0 ? (
          <div className="text-center py-12 px-4">
            <div className={`w-24 h-24 rounded-full bg-linear-to-br flex items-center justify-center mx-auto mb-6 shadow-lg ${
              routineType === 'am' 
                ? 'from-yellow-100 to-orange-100' 
                : 'from-indigo-100 to-purple-100'
            }`}>
              {routineType === 'am' ? (
                <Sun className="w-10 h-10 text-yellow-600" />
              ) : (
                <Moon className="w-10 h-10 text-indigo-600" />
              )}
            </div>
            <h3 className="text-secondary font-semibold text-lg mb-2">
              {routineType === 'am' ? 'Начните утро правильно' : 'Завершите день заботой'}
            </h3>
            <p className="text-sm text-text-tertiary mb-6">
              Добавьте продукты для создания идеальной рутины
            </p>
            <button
              onClick={onAddProduct}
              className="px-6 py-3 rounded-xl bg-primary text-white font-medium shadow-lg hover:shadow-xl transition-all duration-200"
            >
              <Plus className="w-5 h-5 inline mr-2" />
              Добавить продукт
            </button>
          </div>
        ) : (
          <div className="p-4 space-y-4">
            {routineProducts.map((item, index) => (
              <div key={item.id} className="relative">
                {/* Timeline connection */}
                {index < routineProducts.length - 1 && (
                  <div className="absolute left-6 top-12 bottom-0 w-0.5 bg-border-main" />
                )}

                {/* Product card */}
                <div
                  draggable
                  onDragStart={(e) => handleDragStart(e, item)}
                  onDragEnd={handleDragEnd}
                  onDragOver={(e) => handleDragOver(e, index)}
                  onDragEnter={handleDragEnter}
                  onDragLeave={handleDragLeave}
                  onDrop={(e) => handleDrop(e, index)}
                  className={`relative bg-surface rounded-xl p-4 border border-border-main shadow-sm hover:shadow-md transition-all duration-200 cursor-move ${
                    dragOverIndex === index ? 'ring-2 ring-primary ring-opacity-50' : ''
                  } ${draggedItem?.id === item.id ? 'opacity-50' : ''}`}
                >
                  {/* Drag handle */}
                  <div className="absolute left-2 top-1/2 -translate-y-1/2 text-text-tertiary hover:text-primary transition-colors">
                    <GripVertical className="w-4 h-4" />
                  </div>

                  <div className="flex items-center pl-6">
                    {/* Step number */}
                    <div className="w-8 h-8 rounded-full bg-linear-to-br from-primary to-primary-dark text-white flex items-center justify-center font-bold text-sm mr-4 shrink-0 shadow-sm">
                      {index + 1}
                    </div>

                    {/* Product info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs text-primary font-medium uppercase bg-[#F5F1ED] px-2 py-0.5 rounded">
                          {PRODUCT_TYPE_LABELS[item.productType]}
                        </span>
                        {item.timeOfDay === 'both' && (
                          <span className="text-xs text-text-tertiary bg-[#FAF8F5] px-2 py-0.5 rounded">
                            Также в {routineType === 'am' ? 'вечернем' : 'утреннем'} уходе
                          </span>
                        )}
                      </div>
                      <h3 className="font-semibold text-primary text-base">{item.name}</h3>
                      
                      {/* Wait time */}
                      {!isLastProduct(index) && (
                        <div className="flex items-center mt-2 text-xs text-text-tertiary">
                          <Clock className="w-3 h-3 mr-1" />
                          <span>Подождать {getWaitTime(index, routineProducts.length)}</span>
                        </div>
                      )}
                    </div>

                    {/* Actions */}
                    <div className="flex items-center space-x-1 shrink-0 ml-3">
                      <button
                        onClick={() => setEditingItem(item)}
                        className="p-2 text-text-tertiary hover:text-primary hover:bg-[#F5F1ED] rounded-lg transition-all duration-200"
                        title="Редактировать продукт"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => removeFromCosmeticBag(item.id)}
                        className="p-2 text-text-tertiary hover:text-red-500 hover:bg-red-50 rounded-lg transition-all duration-200"
                        title="Удалить продукт"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Next step indicator */}
                {!isLastProduct(index) && (
                  <div className="flex items-center justify-center mt-2">
                    <ChevronRight className="w-4 h-4 text-border-main" />
                    <span className="text-xs text-text-tertiary ml-1">
                      Через {getWaitTime(index, routineProducts.length)}
                    </span>
                  </div>
                )}
              </div>
            ))}

            {/* Add more button */}
            <button
              onClick={onAddProduct}
              className="w-full py-3.5 rounded-xl flex items-center justify-center space-x-2 font-medium bg-[#F5F1ED] text-[#8B7355] hover:bg-[#E8E0D8] border border-border-main hover:border-primary transition-all duration-200 shadow-sm hover:shadow-md"
            >
              <Plus className="w-5 h-5" />
              <span>Добавить ещё</span>
            </button>
          </div>
        )}
      </div>

      {/* Edit Modal */}
      {editingItem && (
        <EditProductModal 
          product={editingItem} 
          onClose={() => setEditingItem(null)} 
        />
      )}

      {/* AI Recommendations Modal */}
      <AIRecommendations
        routineType={routineType}
        isVisible={showAIRecommendations}
        onClose={() => setShowAIRecommendations(false)}
      />
    </div>
  );
}

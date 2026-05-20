import React, { useState } from "react";
import { useAppStore } from "../store";
import { Sparkles, Plus, User, Sun, Moon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import type { RoutineType } from "../types";
import { RoutineBoard, AddProductModal as AddProductModalComponent, PersonalizedAdvice } from "../components/routine";

export function CosmeticBagScreen() {
  const { cosmeticBag } = useAppStore();
  const navigate = useNavigate();
  const [showAddModal, setShowAddModal] = useState<RoutineType | null>(null);
  const [activeTab, setActiveTab] = useState<RoutineType>('am');
  const [showPersonalizedAdvice, setShowPersonalizedAdvice] = useState(false);

  // Count products for each routine
  const amCount = cosmeticBag.filter(item => item.timeOfDay === 'am' || item.timeOfDay === 'both').length;
  const pmCount = cosmeticBag.filter(item => item.timeOfDay === 'pm' || item.timeOfDay === 'both').length;

  const handleAnalyze = () => {
    if (cosmeticBag.length === 0) {
      alert('Добавьте хотя бы один продукт в косметичку');
      return;
    }
    navigate('/cosmeticbag-result');
  };

  return (
    <div className="flex-1 flex flex-col bg-background">
      {/* Header */}
      <div className="px-4 py-4 bg-surface border-b border-border-main shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-serif font-bold text-[22px] text-text-primary">Моя косметичка</h1>
            <p className="font-sans text-[13px] text-text-secondary mt-1">
              Утренний и вечерний уход
            </p>
          </div>
          <div className="flex items-center space-x-3">
            {cosmeticBag.length > 0 && (
              <button
                onClick={() => setShowPersonalizedAdvice(true)}
                className="p-2.5 bg-primary text-text-on-primary rounded-xl active:scale-95 transition-transform shadow-sm"
                title="Персональные советы"
              >
                <User size={18} />
              </button>
            )}
            <div className="text-xs text-text-on-primary bg-primary px-3 py-1.5 rounded-full font-medium shadow-sm">
              {cosmeticBag.length} продуктов
            </div>
          </div>
        </div>
      </div>

      {/* AM/PM Tabs */}
      <div className="flex bg-surface border-b border-border-main">
        <button
          onClick={() => setActiveTab('am')}
          className={`flex-1 py-3 flex items-center justify-center space-x-2 transition-colors ${
            activeTab === 'am'
              ? 'text-primary border-b-2 border-primary bg-primary-light'
              : 'text-text-tertiary hover:bg-surface-secondary'
          }`}
        >
          <Sun size={16} className={activeTab === 'am' ? 'text-primary' : 'text-text-tertiary'} />
          <span className="font-sans font-medium text-[14px]">Утро</span>
          <span className="text-xs bg-surface-secondary text-text-secondary px-2 py-0.5 rounded-full font-sans">{amCount}</span>
        </button>
        <button
          onClick={() => setActiveTab('pm')}
          className={`flex-1 py-3 flex items-center justify-center space-x-2 transition-colors ${
            activeTab === 'pm'
              ? 'text-primary border-b-2 border-primary bg-primary-light'
              : 'text-text-tertiary hover:bg-surface-secondary'
          }`}
        >
          <Moon size={16} className={activeTab === 'pm' ? 'text-primary' : 'text-text-tertiary'} />
          <span className="font-sans font-medium text-[14px]">Вечер</span>
          <span className="text-xs bg-surface-secondary text-text-secondary px-2 py-0.5 rounded-full font-sans">{pmCount}</span>
        </button>
      </div>

      {/* Routine Board */}
      <RoutineBoard 
        routineType={activeTab} 
        onAddProduct={() => setShowAddModal(activeTab)} 
      />

      {/* Bottom Actions */}
      <div className="px-4 py-4 pb-24 bg-surface border-t border-border-main">
        {/* Analyze Button */}
        {cosmeticBag.length > 0 && (
          <button
            onClick={handleAnalyze}
            className="w-full py-4 rounded-xl flex items-center justify-center space-x-2 font-medium bg-primary text-white hover:bg-primary-dark shadow-lg hover:shadow-xl transition-all duration-200"
          >
            <Sparkles className="w-5 h-5" />
            <span>Анализировать косметичку</span>
            <Plus className="w-5 h-5 rotate-45" />
          </button>
        )}
      </div>

      {/* Add Product Modal */}
      {showAddModal && (
        <AddProductModalComponent 
          routineType={showAddModal} 
          onClose={() => setShowAddModal(null)} 
        />
      )}

      {/* Personalized Advice Modal */}
      <PersonalizedAdvice
        isVisible={showPersonalizedAdvice}
        onClose={() => setShowPersonalizedAdvice(false)}
      />
    </div>
  );
}

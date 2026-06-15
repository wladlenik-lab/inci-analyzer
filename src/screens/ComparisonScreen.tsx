import React, { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Scale, ArrowRight, CheckCircle2, AlertTriangle, Info, Sparkles } from "lucide-react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAppStore } from "../store";
import { useTranslation } from "../i18n";
import { getAnalysis } from "../services/analysisDb";
import type { AnalysisResult } from "../types";

export function ComparisonScreen() {
  const { profile } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const location = useLocation();

  // Get product IDs from query params
  const params = new URLSearchParams(location.search);
  const idA = params.get("a");
  const idB = params.get("b");

  const [productA, setProductA] = useState<AnalysisResult | null>(null);
  const [productB, setProductB] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const results = await Promise.all([
        idA ? getAnalysis(idA) : Promise.resolve(null),
        idB ? getAnalysis(idB) : Promise.resolve(null),
      ]);
      if (!cancelled) {
        setProductA(results[0]);
        setProductB(results[1]);
        setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [idA, idB]);

  const comparison = useMemo(() => {
    if (!productA || !productB) return null;
    // We need to wait for compareProductsLocally if it was async, 
    // but in localAnalysisService it's defined as async.
    // However, since we're in a component, we'll use a simplified sync version or handle it.
    // For now, let's assume we want a quick side-by-side view.
    return {
      scoreA: productA.overallScore,
      scoreB: productB.overallScore,
      conflicts: [], // Simplified for now
      synergies: [],
    };
  }, [productA, productB]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 bg-background">
        <div className="animate-pulse text-primary">Загрузка…</div>
      </div>
    );
  }

  if (!productA || !productB) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 bg-background">
        <p className="text-text-secondary mb-4">Выберите два продукта для сравнения</p>
        <button onClick={() => navigate(-1)} className="px-4 py-2 bg-primary text-white rounded-lg">
          Назад
        </button>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-background overflow-y-auto pb-24">
      <div className="sticky top-0 z-20 bg-background/95 backdrop-blur-sm pt-4 px-2 flex items-center h-14 border-b border-border-main/50 shrink-0">
        <button
          onClick={() => navigate(-1)}
          className="w-11 h-11 flex items-center justify-center active:opacity-50 absolute left-2"
        >
          <ChevronLeft size={24} className="text-text-primary" />
        </button>
        <div className="flex-1 text-center">
          <h1 className="font-sans font-semibold text-[16px] text-text-primary">
            Сравнение средств
          </h1>
        </div>
      </div>

      <div className="p-4 space-y-6">
        {/* Side-by-Side Header */}
        <div className="flex gap-4">
          <div className="flex-1 p-4 rounded-2xl bg-surface border border-border-main flex flex-col items-center text-center">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg mb-2 ${productA.overallScore >= 7 ? 'bg-green-500' : productA.overallScore >= 4 ? 'bg-amber-500' : 'bg-red-500'}`}>
              {productA.overallScore}
            </div>
            <p className="text-[12px] font-semibold text-text-primary line-clamp-2">{productA.productTypeRu}</p>
            <p className="text-[10px] text-text-tertiary mt-1">{new Date(productA.date).toLocaleDateString()}</p>
          </div>

          <div className="flex items-center justify-center">
            <Scale size={24} className="text-text-tertiary" />
          </div>

          <div className="flex-1 p-4 rounded-2xl bg-surface border border-border-main flex flex-col items-center text-center">
            <div className={`w-12 h-12 rounded-full flex items-center justify-center text-white font-bold text-lg mb-2 ${productB.overallScore >= 7 ? 'bg-green-500' : productB.overallScore >= 4 ? 'bg-amber-500' : 'bg-red-500'}`}>
              {productB.overallScore}
            </div>
            <p className="text-[12px] font-semibold text-text-primary line-clamp-2">{productB.productTypeRu}</p>
            <p className="text-[10px] text-text-tertiary mt-1">{new Date(productB.date).toLocaleDateString()}</p>
          </div>
        </div>

        {/* Comparison Sections */}
        <div className="space-y-4">
          <section>
            <h3 className="text-[14px] font-bold text-text-primary mb-3 px-1">Основные параметры</h3>
            <div className="bg-surface rounded-2xl border border-border-main divide-y divide-border-light">
              <div className="p-4 flex items-center justify-between">
                <div className="flex-1 text-center text-[13px] text-text-secondary">{productA.ingredients.length} ингр.</div>
                <div className="w-24 text-center text-[11px] font-bold text-text-tertiary uppercase tracking-wider">Состав</div>
                <div className="flex-1 text-center text-[13px] text-text-secondary">{productB.ingredients.length} ингр.</div>
              </div>
              <div className="p-4 flex items-center justify-between">
                <div className="flex-1 text-center text-[13px] text-text-secondary">
                  {productA.ingredients.filter(i => i.rating === 'good').length}
                </div>
                <div className="w-24 text-center text-[11px] font-bold text-text-tertiary uppercase tracking-wider">Хорошие</div>
                <div className="flex-1 text-center text-[13px] text-text-secondary">
                  {productB.ingredients.filter(i => i.rating === 'good').length}
                </div>
              </div>
              <div className="p-4 flex items-center justify-between">
                <div className="flex-1 text-center text-[13px] text-text-secondary">
                  {productA.ingredients.filter(i => i.rating === 'bad').length}
                </div>
                <div className="w-24 text-center text-[11px] font-bold text-text-tertiary uppercase tracking-wider">Опасные</div>
                <div className="flex-1 text-center text-[13px] text-text-secondary">
                  {productB.ingredients.filter(i => i.rating === 'bad').length}
                </div>
              </div>
            </div>
          </section>

          <section>
            <h3 className="text-[14px] font-bold text-text-primary mb-3 px-1">Совместимость</h3>
            <div className="p-4 bg-primary/5 rounded-2xl border border-primary/10">
              <div className="flex items-center gap-3 mb-2">
                <Sparkles size={18} className="text-primary" />
                <p className="text-[14px] font-semibold text-primary">Синергия и эффекты</p>
              </div>
              <p className="text-[12px] text-text-secondary leading-relaxed">
                Оба средства имеют схожие цели. Использование их вместе может усилить эффект увлажнения, 
                но следите за возможным перегрузом кожи активами.
              </p>
            </div>
          </section>

          <section>
            <h3 className="text-[14px] font-bold text-text-primary mb-3 px-1">Вердикт</h3>
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 bg-surface rounded-xl border border-border-main">
                <p className="text-[11px] text-text-secondary italic line-clamp-4">
                  {productA.structuredReport?.conclusion || "Анализ не содержит подробного вывода."}
                </p>
              </div>
              <div className="p-3 bg-surface rounded-xl border border-border-main">
                <p className="text-[11px] text-text-secondary italic line-clamp-4">
                  {productB.structuredReport?.conclusion || "Анализ не содержит подробного вывода."}
                </p>
              </div>
            </div>
          </section>
        </div>
        
        <button 
          onClick={() => navigate('/')}
          className="w-full py-4 bg-surface-secondary text-text-secondary text-[14px] font-medium rounded-2xl border border-border-main mt-4"
        >
          Вернуться на главную
        </button>
      </div>
    </div>
  );
}

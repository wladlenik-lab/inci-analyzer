import React, { useState, useEffect } from 'react';
import { Star } from 'lucide-react';
import { getProductRating, rateProduct } from '../../services/ratingService';
import { useAppStore } from '../../store';
import { useTranslation } from '../../i18n';
import type { ProductRating } from '../../types';

interface ProductRatingSectionProps {
  productId: string;
}

export function ProductRatingSection({ productId }: ProductRatingSectionProps) {
  const { profile, addToast, isAuthenticated } = useAppStore();
  const { t } = useTranslation(profile.language);
  const [rating, setRating] = useState<ProductRating | null>(null);
  const [hoveredRating, setHoveredRating] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    loadRating();
  }, [productId]);

  const loadRating = async () => {
    const data = await getProductRating(productId);
    setRating(data);
  };

  const handleRate = async (value: number) => {
    if (!isAuthenticated) {
      addToast(t('result.ratingAuthRequired') || 'Войдите, чтобы оставить оценку', 'info');
      return;
    }

    setIsSubmitting(true);
    const success = await rateProduct(productId, value);
    if (success) {
      addToast(t('result.ratingSaved') || 'Оценка сохранена!', 'success');
      await loadRating();
    } else {
      addToast(t('result.ratingError') || 'Ошибка сохранения оценки', 'error');
    }
    setIsSubmitting(false);
  };

  if (!rating) return null;

  return (
    <div className="px-4 pt-4">
      <div className="bg-surface rounded-2xl border border-border-main p-4">
        <div className="flex items-center justify-between mb-3">
          <h3 className="text-[14px] font-bold text-text-primary uppercase tracking-wide">
            {t('result.communityRating') || 'Рейтинг сообщества'}
          </h3>
          <div className="flex items-center gap-1">
            <Star size={14} className="text-amber-400 fill-amber-400" />
            <span className="text-[14px] font-bold text-text-primary">{rating.averageRating}</span>
            <span className="text-[12px] text-text-tertiary">({rating.totalVotes})</span>
          </div>
        </div>

        <div className="flex items-center justify-center gap-3 py-2">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              disabled={isSubmitting}
              onMouseEnter={() => setHoveredRating(star)}
              onMouseLeave={() => setHoveredRating(null)}
              onClick={() => handleRate(star)}
              className="p-1 transition-transform active:scale-90"
            >
              <Star
                size={32}
                className={`transition-colors ${
                  (hoveredRating !== null ? star <= hoveredRating : star <= (rating.userVote || 0))
                    ? 'text-amber-400 fill-amber-400'
                    : 'text-text-tertiary/20'
                }`}
              />
            </button>
          ))}
        </div>
        
        <p className="text-center text-[11px] text-text-tertiary mt-2">
          {rating.userVote 
            ? (t('result.yourRating') || 'Ваша оценка: ') + rating.userVote
            : (t('result.ratePrompt') || 'Оцените этот продукт')}
        </p>
      </div>
    </div>
  );
}

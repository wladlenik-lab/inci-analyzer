/**
 * ProductDetailSheet — карточка средства поверх списка, на весь экран.
 *
 * Поверх, а не переходом: закрыл — и ты на том же месте выдачи. Но уход ОТСЮДА
 * (ингредиент, разбор, замена) кладёт в историю адрес карточки, поэтому «назад»
 * возвращает в неё, а не в начало списка.
 */
import { AnimatePresence, motion } from 'motion/react';
import { useNavigate } from 'react-router';
import type { GoalResult } from '../../services/match/goalEngine';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { ProductCard, type ProductCardProps } from './ProductCard';

interface ProductDetailSheetProps extends Omit<ProductCardProps, 'result' | 'onBack' | 'onOpen'> {
  result: GoalResult | null;
  onClose: () => void;
}

export function ProductDetailSheet({ result, onClose, ...card }: ProductDetailSheetProps) {
  const navigate = useNavigate();
  const product = result?.product ?? null;
  // Карточка держит клики: Escape обязан из неё вести.
  const dialogRef = useDialogA11y<HTMLDivElement>(!!product, onClose);

  const open = (path: string) => {
    if (!product) return;
    navigate(`/product/${encodeURIComponent(product.i)}`);
    navigate(path);
  };

  return (
    <AnimatePresence>
      {result && product && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-x-0 top-0 bottom-(--tabbar-h) z-[120] flex justify-center bg-black/60"
          onClick={(event: React.MouseEvent) => {
            if (event.target === event.currentTarget) onClose();
          }}
        >
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-label={product.n}
            tabIndex={-1}
            className="h-full w-full max-w-xl outline-none"
            data-testid="match-product-sheet"
          >
            <ProductCard key={product.i} result={result} onBack={onClose} onOpen={open} {...card} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

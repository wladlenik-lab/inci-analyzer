import { ArrowRight, Plus, X } from 'lucide-react';
import { useTranslation } from '../../i18n';
import type { MatchProduct } from '../../services/match/types';
import { useAppStore } from '../../store';
import { Thumb } from '../ui';

/** Выбранное для сравнения: пара фото и кнопка. С одним средством ждёт второе. */
export function CompareBar({
  products,
  onRemove,
  onOpen,
}: {
  products: MatchProduct[];
  onRemove: (id: string) => void;
  onOpen: () => void;
}) {
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const ready = products.length === 2;
  return (
    <div
      data-testid="compare-bar"
      className="bg-surface border-border-main fixed bottom-[calc(var(--tabbar-h)+12px)] left-1/2 z-[45] flex -translate-x-1/2 items-center gap-2 rounded-full border p-1.5 shadow-lg"
    >
      {products.map((product) => (
        <button
          key={product.i}
          type="button"
          aria-label={`${t('match.compare.remove')}: ${product.n}`}
          onClick={() => onRemove(product.i)}
          className="relative shrink-0 [&>span]:rounded-full"
        >
          <Thumb
            size="sm"
            src={product.img}
            name={product.n}
            brand={product.b}
            category={product.c[0]}
          />
          <X
            size={16}
            aria-hidden
            className="bg-text-primary text-surface absolute -top-0.5 -right-0.5 rounded-full p-0.5"
          />
        </button>
      ))}
      {ready ? (
        <button
          type="button"
          data-testid="match-open-compare"
          onClick={onOpen}
          className="bg-primary text-text-on-primary flex h-12 items-center gap-2 rounded-full px-5 text-[15px] font-semibold whitespace-nowrap"
        >
          {t('match.results.compare')}
          <ArrowRight size={17} aria-hidden />
        </button>
      ) : (
        <span className="text-text-secondary flex h-12 items-center gap-2 pr-4 pl-1 text-[14px] whitespace-nowrap">
          <Plus size={16} aria-hidden />
          {t('match.compare.second')}
        </span>
      )}
    </div>
  );
}

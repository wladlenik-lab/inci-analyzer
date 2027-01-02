import { useEffect, useState } from 'react';
import { EyeOff, FileText, Megaphone, Package } from 'lucide-react';
import { fetchNotice, shouldShowNotice } from '../../services/appNotice';
import { loadAdminArticles } from '../../services/articles/articleAdmin';
import { fetchOverrides } from '../../services/match/catalogOverrides';
import { loadProductDb } from '../../services/match/productDb';
import { StatCard } from './AdminSharedUi';
import type { AdminTab, AdminTranslate } from './adminTypes';

interface Content {
  products: number | null;
  photos: number;
  articles: number | null;
  edited: number;
  hidden: number | null;
  notice: string | null;
}

/** Сколько чего лежит в приложении. Источник молчит — прочерк, а не ноль. */
async function readContent(): Promise<Content> {
  const [db, articles, overrides, notice] = await Promise.all([
    loadProductDb().catch(() => null),
    loadAdminArticles().catch(() => null),
    fetchOverrides(),
    fetchNotice(),
  ]);
  const products = db?.products ?? [];
  return {
    products: db ? products.length : null,
    photos: db
      ? Math.round((products.filter((product) => product.img).length / products.length) * 100)
      : 0,
    articles:
      articles?.articles.filter(({ state }) => state === 'bundled' || state === 'published')
        .length ?? null,
    edited: articles?.articles.filter(({ state }) => state !== 'bundled').length ?? 0,
    hidden: overrides?.filter(({ hidden }) => hidden).length ?? null,
    notice: shouldShowNotice(notice) ? notice.textRu : null,
  };
}

export function AdminContent({
  refreshKey,
  onOpen,
  t,
}: {
  refreshKey: number;
  onOpen: (tab: AdminTab) => void;
  t: AdminTranslate;
}) {
  const [content, setContent] = useState<Content | null>(null);
  useEffect(() => {
    let alive = true;
    void readContent().then((loaded) => alive && setContent(loaded));
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  return (
    <section aria-label={t('admin.contentTitle')}>
      <h2 className="text-text-primary mb-2 text-[15px] font-bold">{t('admin.contentTitle')}</h2>
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
        <StatCard
          id="catalog"
          icon={<Package size={14} />}
          label={t('admin.contentProducts')}
          value={content?.products ?? null}
          note={content ? t('admin.contentPhotos', { percent: content.photos }) : undefined}
          onClick={() => onOpen('products')}
        />
        <StatCard
          id="articles"
          icon={<FileText size={14} />}
          label={t('admin.contentArticles')}
          value={content?.articles ?? null}
          note={content ? t('admin.contentEdited', { count: content.edited }) : undefined}
          onClick={() => onOpen('articles')}
        />
        <StatCard
          id="hidden"
          icon={<EyeOff size={14} />}
          label={t('admin.contentHidden')}
          value={content?.hidden ?? null}
          onClick={() => onOpen('products')}
        />
      </div>
      {content?.notice && (
        <button
          type="button"
          onClick={() => onOpen('notice')}
          className="bg-tile-peach text-text-primary mt-2.5 flex min-h-12 w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-left text-[13px]"
        >
          <Megaphone size={16} className="text-primary shrink-0" aria-hidden />
          <span className="min-w-0 flex-1">
            <span className="text-text-secondary block text-[12px]">{t('admin.noticeLive')}</span>
            <span className="line-clamp-2">{content.notice}</span>
          </span>
        </button>
      )}
    </section>
  );
}

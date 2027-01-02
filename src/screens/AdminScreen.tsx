import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { BackButton } from '../components/ui';
import { useShallow } from 'zustand/react/shallow';
import { RefreshCw } from 'lucide-react';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { supabase } from '../lib/supabase';
import { loadCosingData } from '../services/cosingLoader';
import { resolveIngredientsByNamesSync } from '../services/ingredientDbService';
import { pickCuratedQueueNames } from '../services/queueRecheck';
import curationPriority from '../data/curation-priority.json';
import { PublishKnowledgeModal } from './PublishKnowledgeModal';
import { fetchStats } from './admin/adminApi';
import {
  ADMIN_TABS,
  classifySourceError,
  type AdminTab,
  type ErrorGroup,
  type ProductQueueItem,
  type ServerStats,
  type SourceKey,
  type Sources,
  type SourceState,
  type UnknownIngredient,
} from './admin/adminTypes';
import { AdminArticlesTab } from './admin/AdminArticlesTab';
import { AdminCurationTab } from './admin/AdminCurationTab';
import { AdminErrorsTab } from './admin/AdminErrorsTab';
import { AdminNoticeTab } from './admin/AdminNoticeTab';
import { AdminOverviewTab } from './admin/AdminOverviewTab';
import { AdminProductsTab } from './admin/AdminProductsTab';
import { AdminQueueTab } from './admin/AdminQueueTab';
import { AdminUsersTab } from './admin/AdminUsersTab';

/**
 * Оболочка админки: вкладки, очереди и счётчики на вкладках. «Пользователи»
 * сами листают базу, поэтому грузят данные внутри себя.
 */
export function AdminScreen() {
  const { profile, account, addToast } = useAppStore(
    useShallow((s) => ({ profile: s.profile, account: s.account, addToast: s.addToast })),
  );
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();
  const isAdmin = account?.isAdmin === true;

  const [stats, setStats] = useState<ServerStats | null>(null);
  const [unknownIngredients, setUnknownIngredients] = useState<UnknownIngredient[]>([]);
  const [productQueue, setProductQueue] = useState<ProductQueueItem[]>([]);
  const [errorGroups, setErrorGroups] = useState<ErrorGroup[]>([]);
  const [sources, setSources] = useState<Sources>({});
  const [refreshing, setRefreshing] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [productSearch, setProductSearch] = useState('');
  const [curationSearch, setCurationSearch] = useState('');
  const [showSkipped, setShowSkipped] = useState(false);
  /** Имена, которые уже отдают expert-запись: это не работа, а мусор в очереди. */
  const [coveredNames, setCoveredNames] = useState<Set<string>>(new Set());
  const [publishList, setPublishList] = useState<UnknownIngredient[]>([]);
  const publishTarget = publishList[0] ?? null;

  // Вкладка живёт в адресе: её переживают F5, «назад» и пересланная ссылка.
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab') as AdminTab;
  const activeTab: AdminTab = ADMIN_TABS.includes(tabParam) ? tabParam : 'overview';
  const setActiveTab = (id: AdminTab) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', id);
        return next;
      },
      { replace: true },
    );

  // На телефоне лента вкладок прокручивается: активная должна быть видна целиком.
  // Двигаем саму ленту: scrollIntoView прокручивал бы заодно всю страницу.
  const stripRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const strip = stripRef.current;
    const tab = strip?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!strip || !tab) return;
    const stripBox = strip.getBoundingClientRect();
    const tabBox = tab.getBoundingClientRect();
    strip.scrollLeft += tabBox.left + tabBox.width / 2 - (stripBox.left + stripBox.width / 2);
  }, [activeTab]);

  /** Прочитать список через админ-RPC и честно отметить, если источника нет. */
  const readList = useCallback(
    async (key: SourceKey, rpc: string, params: Record<string, unknown>) => {
      const { data, error } = await supabase.rpc(rpc, params);
      const state: SourceState = error ? classifySourceError(error) : 'ok';
      setSources((prev) => ({ ...prev, [key]: state }));
      return error ? [] : ((data ?? []) as Array<Record<string, unknown>>);
    },
    [],
  );

  const refresh = useCallback(async () => {
    setRefreshing(true);
    const [statsResult, queue, products, errors] = await Promise.all([
      fetchStats(),
      readList('queue', 'admin_list_verification_queue', { p_limit: 500 }),
      readList('products', 'admin_list_product_queue', { p_limit: 500 }),
      readList('errors', 'admin_list_error_logs', { p_limit: 50, p_since_days: 30 }),
    ]);
    setSources((prev) => ({ ...prev, stats: statsResult.state }));
    setStats(statsResult.state === 'ok' ? statsResult.data : null);
    setUnknownIngredients(
      queue.map((r) => ({
        name: String(r.name),
        count: Number(r.count ?? 0),
        example: (r.example as string) ?? undefined,
        status: (r.status as string) ?? undefined,
        reason: (r.reason as string) ?? undefined,
      })),
    );
    setProductQueue(
      products.map((r) => ({
        query: String(r.query),
        brand: (r.brand as string) ?? null,
        count: Number(r.count ?? 0),
        last_seen: String(r.last_seen ?? ''),
      })),
    );
    setErrorGroups(
      errors.map((r) => ({
        fingerprint: String(r.fingerprint ?? ''),
        message: String(r.message ?? ''),
        occurrences: Number(r.occurrences ?? 0),
        distinct_users: Number(r.distinct_users ?? 0),
        last_seen: String(r.last_seen ?? ''),
        sample_stack: (r.sample_stack as string) ?? null,
        sample_url: (r.sample_url as string) ?? null,
      })),
    );
    setRefreshing(false);
  }, [readList]);

  useEffect(() => {
    if (!isAdmin) {
      navigate('/', { replace: true });
      return;
    }
    void refresh();
  }, [isAdmin, navigate, refresh]);

  /**
   * Какие строки очереди уже покрыты базой. Реестр (5,6 МБ) грузим только когда
   * админ открыл очередь; не загрузился — бейджей «покрыто» нет, врать нельзя.
   */
  useEffect(() => {
    if (activeTab !== 'ingredients' || unknownIngredients.length === 0) return;
    let cancelled = false;
    loadCosingData()
      .then(() => {
        const names = unknownIngredients.map((i) => i.name);
        const covered = pickCuratedQueueNames(names, resolveIngredientsByNamesSync);
        if (!cancelled) setCoveredNames(new Set(covered));
      })
      .catch(() => {
        if (!cancelled) setCoveredNames(new Set());
      });
    return () => {
      cancelled = true;
    };
  }, [activeTab, unknownIngredients]);

  /** Число на вкладке — объём работы: поиск внутри очереди его не меняет. */
  const queuePending = useMemo(
    () =>
      unknownIngredients.filter(
        (i) => (showSkipped || i.status !== 'skipped') && !coveredNames.has(i.name),
      ).length,
    [unknownIngredients, showSkipped, coveredNames],
  );

  const visibleProductQueue = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return productQueue;
    return productQueue.filter(
      (i) => i.query.toLowerCase().includes(q) || (i.brand ?? '').toLowerCase().includes(q),
    );
  }, [productQueue, productSearch]);

  const curationItems = useMemo(() => {
    const q = curationSearch.trim().toLowerCase();
    return q
      ? curationPriority.items.filter((i) => i.name.toLowerCase().includes(q))
      : curationPriority.items;
  }, [curationSearch]);

  /** Средство внесли в каталог или осознанно отвергли. */
  const removeProductEntry = async (query: string) => {
    const { error } = await supabase.rpc('admin_remove_product_entry', { p_query: query });
    if (error) {
      addToast(t('admin.removeFailed'), 'error');
      return;
    }
    setProductQueue((prev) => prev.filter((q) => q.query !== query));
    addToast(t('admin.productQueueRemoved'), 'success');
  };

  const purgeOldErrors = async () => {
    const { data, error } = await supabase.rpc('admin_purge_error_logs', { p_before_days: 30 });
    if (error) {
      addToast(t('admin.removeFailed'), 'error');
      return;
    }
    addToast(t('admin.errorsPurged', { count: Number(data ?? 0) }), 'success');
    void refresh();
  };

  const formatDate = useCallback(
    (iso: string) => {
      const date = new Date(iso);
      if (Number.isNaN(date.getTime())) return '—';
      return date.toLocaleDateString(profile.language === 'ru' ? 'ru-RU' : 'en-GB');
    },
    [profile.language],
  );

  if (!isAdmin) return null;

  const tabs: Array<{ id: AdminTab; label: string; badge?: number }> = [
    { id: 'overview', label: t('admin.tabOverview') },
    { id: 'articles', label: t('admin.tabArticles') },
    { id: 'products', label: t('admin.tabProducts'), badge: productQueue.length },
    { id: 'users', label: t('admin.users') },
    { id: 'ingredients', label: t('admin.verification'), badge: queuePending },
    { id: 'curation', label: t('admin.curation') },
    { id: 'notice', label: t('admin.tabNotice') },
    { id: 'errors', label: t('admin.tabErrors'), badge: errorGroups.length },
  ];

  return (
    <div className="bg-background flex min-h-0 flex-1 flex-col lg:flex-row">
      <header className="bg-surface pt-safe border-border-light shrink-0 border-b lg:w-64 lg:border-r lg:border-b-0">
        <div className="flex items-center gap-2 px-3 py-2.5">
          <BackButton onClick={() => navigate('/profile')} label={t('admin.back')} />
          <h1 className="text-text-primary min-w-0 flex-1 truncate text-[18px] font-bold lg:text-[16px]">
            {t('admin.title')}
          </h1>
          <button
            type="button"
            onClick={() => {
              setRefreshKey((k) => k + 1);
              void refresh();
            }}
            aria-label={t('admin.refresh')}
            disabled={refreshing}
            className="text-text-secondary hover:bg-surface-secondary flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors disabled:opacity-50"
          >
            <RefreshCw size={18} className={refreshing ? 'animate-spin' : undefined} />
          </button>
        </div>
        <nav
          ref={stripRef}
          data-testid="admin-tab-strip"
          aria-label={t('admin.title')}
          className="flex gap-1 overflow-x-auto px-3 pb-2 [scrollbar-width:none] lg:flex-col lg:overflow-visible lg:pb-4"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              data-testid={`admin-tab-${tab.id}`}
              aria-pressed={activeTab === tab.id}
              className={`flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-3 text-[14px] font-semibold whitespace-nowrap transition-colors lg:justify-between ${
                activeTab === tab.id
                  ? 'bg-primary-light text-primary'
                  : 'text-text-secondary hover:bg-surface-secondary'
              }`}
            >
              {tab.label}
              {tab.badge ? (
                <span className="bg-surface-secondary text-text-primary rounded-full px-1.5 py-0.5 text-[11px] tabular-nums">
                  {tab.badge}
                </span>
              ) : null}
            </button>
          ))}
        </nav>
      </header>

      <main className="min-h-0 flex-1 overflow-y-auto p-4 pb-10">
        <div className="mx-auto max-w-4xl">
          {activeTab === 'overview' && (
            <AdminOverviewTab
              stats={stats}
              state={sources.stats ?? 'ok'}
              refreshKey={refreshKey}
              onOpen={setActiveTab}
              t={t}
            />
          )}
          {activeTab === 'users' && (
            <AdminUsersTab
              refreshKey={refreshKey}
              t={t}
              formatDate={formatDate}
              addToast={addToast}
            />
          )}
          {activeTab === 'ingredients' && (
            <AdminQueueTab
              items={unknownIngredients}
              onItemsChange={setUnknownIngredients}
              coveredNames={coveredNames}
              pending={queuePending}
              showSkipped={showSkipped}
              onShowSkippedChange={setShowSkipped}
              onPublish={setPublishList}
              sources={sources}
              addToast={addToast}
              t={t}
            />
          )}
          {activeTab === 'curation' && (
            <AdminCurationTab
              coveragePercent={curationPriority.frequencyWeightedExpertCoverage}
              curationSearch={curationSearch}
              onCurationSearchChange={setCurationSearch}
              curationItems={curationItems}
              onPublish={setPublishList}
              t={t}
            />
          )}
          {activeTab === 'products' && (
            <AdminProductsTab
              sources={sources}
              productSearch={productSearch}
              onProductSearchChange={setProductSearch}
              productQueue={productQueue}
              visibleProductQueue={visibleProductQueue}
              onRemoveProductEntry={removeProductEntry}
              addToast={addToast}
              t={t}
            />
          )}
          {activeTab === 'articles' && (
            <AdminArticlesTab refreshKey={refreshKey} t={t} addToast={addToast} />
          )}
          {activeTab === 'notice' && <AdminNoticeTab t={t} addToast={addToast} />}
          {activeTab === 'errors' && (
            <AdminErrorsTab
              sources={sources}
              errorGroups={errorGroups}
              formatDate={formatDate}
              onPurgeOldErrors={purgeOldErrors}
              t={t}
            />
          )}
        </div>
      </main>

      {publishTarget && (
        <PublishKnowledgeModal
          // FE-04: key по имени — форма каждой записи начинается с чистого
          // состояния (иначе префилл предыдущего ингредиента протекал в следующий).
          key={publishTarget.name}
          name={publishTarget.name}
          example={publishTarget.example}
          language={profile.language}
          onClose={() => setPublishList([])}
          onPublished={() => {
            // Автопереход к следующей записи в проходе.
            const rest = publishList.slice(1);
            setUnknownIngredients((prev) => prev.filter((i) => i.name !== publishTarget.name));
            setPublishList(rest);
            if (rest.length === 0) addToast(t('admin.queueDone'), 'success');
          }}
        />
      )}
    </div>
  );
}

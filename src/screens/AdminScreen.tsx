import React, { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { supabase } from '../lib/supabase';
import { PublishKnowledgeModal } from './PublishKnowledgeModal';
import { getIngredientFamilyDossier } from '../services/ingredientFamilyDossiers';
import curationPriority from '../data/curation-priority.json';
import {
  Users,
  FlaskConical,
  TrendingUp,
  Crown,
  ArrowLeft,
  Shield,
  Mail,
  Calendar,
  Search,
  CheckCircle,
  Activity,
  AlertCircle,
  Database,
  ArrowRight,
  Trash2,
  BookPlus,
} from 'lucide-react';

interface AdminUser {
  id: string;
  email: string;
  created_at: string;
  is_premium: boolean;
  is_admin: boolean;
  auth_provider: string;
}

interface AdminStats {
  totalUsers: number;
  /** `null` = сервер этих данных не имеет, а не «нуль событий». */
  totalAnalyses: number | null;
  premiumUsers: number;
  todayAnalyses: number | null;
}

/** Сколько профилей реально возвращает `admin_list_users` (p_limit). */
const USER_LIST_LIMIT = 100;

interface UnknownIngredient {
  name: string;
  count: number;
  example?: string;
  status?: string;
  /** 'unknown' — имени нет в реестре; 'thin' — есть, но без экспертных данных. */
  reason?: string;
}

/** Строка очереди СРЕДСТВ (миграция 013): чего не хватает каталогу. */
interface ProductQueueItem {
  query: string;
  brand: string | null;
  count: number;
  last_seen: string;
}

export function AdminScreen() {
  const { profile, account, addToast } = useAppStore();
  const { t, tt } = useTranslation(profile.language);
  const navigate = useNavigate();

  const [stats, setStats] = useState<AdminStats>({
    totalUsers: 0,
    totalAnalyses: null,
    premiumUsers: 0,
    todayAnalyses: null,
  });
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [unknownIngredients, setUnknownIngredients] = useState<UnknownIngredient[]>([]);
  const [productQueue, setProductQueue] = useState<ProductQueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'users' | 'ingredients' | 'curation' | 'products'>(
    'users',
  );
  // Фаза 14: выборочная обработка очереди (галочки, по 1–2 за раз).
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showSkipped, setShowSkipped] = useState(false);
  const [publishList, setPublishList] = useState<UnknownIngredient[]>([]);
  const publishTarget = publishList[0] ?? null;

  useEffect(() => {
    if (!account?.isAdmin) {
      navigate('/', { replace: true });
      return;
    }
    fetchDashboardData();
  }, [account, navigate]);

  const fetchDashboardData = async () => {
    setLoading(true);
    setError(null);
    try {
      // RPC с SECURITY DEFINER: проверка is_admin выполняется на стороне БД
      // (миграция 004). Обычный SELECT всех профилей блокируется RLS.
      const { data: profilesData, error: profilesError } = await supabase.rpc('admin_list_users', {
        p_limit: 100,
      });

      if (profilesError) throw profilesError;

      const userList: AdminUser[] = (profilesData || []).map(
        (p: {
          user_id: string;
          email?: string | null;
          created_at: string;
          is_premium?: boolean | null;
          is_admin?: boolean | null;
          auth_provider?: string | null;
        }) => ({
          id: p.user_id,
          email: p.email || '—',
          created_at: p.created_at,
          is_premium: !!p.is_premium,
          is_admin: !!p.is_admin,
          auth_provider: p.auth_provider || 'email',
        }),
      );

      setUsers(userList);

      // Stats
      const totalUsers = userList.length;
      const premiumUsers = userList.filter((u) => u.is_premium).length;

      // Анализы живут в IndexedDB на устройстве человека, на сервере их счётчика
      // нет. Раньше сюда писался голый `0` — и панель показывала «0 анализов»
      // там, где она ничего не знает. `null` читается как «нет данных», ноль
      // читается как «никто ничего не разбирал»: это разные утверждения.
      const totalAnalyses: number | null = null;
      const todayAnalyses: number | null = null;

      setStats({
        totalUsers,
        totalAnalyses,
        premiumUsers,
        todayAnalyses,
      });

      // Очередь верификации (шаг 12): реальные данные через admin-RPC.
      // Ошибка чтения не роняет весь дашборд — очередь просто пустая.
      try {
        const { data: queueData } = await supabase.rpc('admin_list_verification_queue', {
          p_limit: 100,
        });
        setUnknownIngredients(
          (
            (queueData ?? []) as Array<{
              name: string;
              count: number;
              example?: string;
              status?: string;
              reason?: string;
            }>
          ).map((r) => ({
            name: r.name,
            count: r.count,
            example: r.example,
            status: r.status,
            reason: r.reason,
          })),
        );
      } catch {
        setUnknownIngredients([]);
      }

      // Очередь средств (миграция 013): отдельный спрос каталога, который раньше
      // не собирался вовсе — пополнять «Мэтч» было нечем, кроме как вслепую.
      try {
        const { data: productData } = await supabase.rpc('admin_list_product_queue', {
          p_limit: 100,
        });
        setProductQueue(
          (
            (productData ?? []) as Array<{
              query: string;
              brand: string | null;
              count: number;
              last_seen: string;
            }>
          ).map((r) => ({
            query: r.query,
            brand: r.brand ?? null,
            count: r.count,
            last_seen: r.last_seen,
          })),
        );
      } catch {
        setProductQueue([]);
      }
    } catch {
      setError('Failed to load admin data. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  /** Удалить обработанную запись из очереди верификации и обновить список. */
  const removeQueueEntry = async (name: string) => {
    const { error } = await supabase.rpc('admin_remove_verification_entry', { p_name: name });
    if (error) {
      setError('Failed to remove entry. Please try again.');
      return;
    }
    setUnknownIngredients((prev) => prev.filter((i) => i.name !== name));
  };

  /** Убрать из очереди средство, которое админ уже внёс в каталог (или осознанно отверг). */
  const removeProductEntry = async (query: string) => {
    const { error } = await supabase.rpc('admin_remove_product_entry', { p_query: query });
    if (error) {
      setError('Failed to remove entry. Please try again.');
      return;
    }
    setProductQueue((prev) => prev.filter((q) => q.query !== query));
    addToast(t('admin.productQueueRemoved'), 'success');
  };

  // ── Фаза 14: выборочная верификация ─────────────────────────────────────
  /** Живая подсказка из семейного досье (вычисляется при рендере, без снимков). */
  const familyHint = (name: string): string | null => {
    const d = getIngredientFamilyDossier(name);
    if (!d) return null;
    const p = d.overlay.pregnancySafe;
    const preg =
      p === true
        ? t('admin.hintPregnancySafe')
        : p === false
          ? t('admin.hintPregnancyUnsafe')
          : t('admin.hintPregnancyUnknown');
    const com =
      d.overlay.comedogenic !== undefined
        ? ` · ${t('admin.hintComedogenic')}: ${d.overlay.comedogenic}`
        : '';
    return `${d.displayNameRu} · ${preg}${com}`;
  };

  const toggleSelect = (name: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  };

  const visibleQueue = showSkipped
    ? unknownIngredients
    : unknownIngredients.filter((i) => i.status !== 'skipped');

  /** «Верифицировать следующее»: отмеченные, иначе все pending; по 1–2 за проход. */
  const startVerification = () => {
    const pool =
      selected.size > 0
        ? visibleQueue.filter((i) => selected.has(i.name))
        : visibleQueue.filter((i) => i.status !== 'skipped');
    if (pool.length === 0) {
      addToast(t('admin.queueDone'), 'info');
      return;
    }
    setPublishList(pool);
  };

  const skipSelected = async () => {
    for (const name of selected) {
      await supabase.rpc('admin_set_queue_status', { p_name: name, p_status: 'skipped' });
    }
    setUnknownIngredients((prev) =>
      prev.map((i) => (selected.has(i.name) ? { ...i, status: 'skipped' } : i)),
    );
    setSelected(new Set());
  };

  const deleteSelected = async () => {
    for (const name of selected) {
      await supabase.rpc('admin_remove_verification_entry', { p_name: name });
    }
    setUnknownIngredients((prev) => prev.filter((i) => !selected.has(i.name)));
    setSelected(new Set());
  };

  const togglePremium = async (userId: string, currentStatus: boolean) => {
    try {
      // RPC с SECURITY DEFINER — единственный легальный путь смены is_premium
      // (RLS и триггер prevent_privilege_escalation блокируют прямой UPDATE).
      const { error } = await supabase.rpc('admin_toggle_premium', {
        p_user_id: userId,
        p_is_premium: !currentStatus,
      });
      if (error) throw error;
      const next = users.map((u) => (u.id === userId ? { ...u, is_premium: !currentStatus } : u));
      setUsers(next);
      // Админ-аудит 12.08.2026: счётчик Premium должен обновляться сразу.
      setStats((s) => ({
        ...s,
        premiumUsers: next.filter((u) => u.is_premium).length,
      }));
    } catch {
      setError('Failed to update user. Please try again.');
    }
  };

  const filteredUsers = useMemo(() => {
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(searchQuery.toLowerCase()) || u.id.includes(searchQuery),
    );
  }, [users, searchQuery]);

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString('ru-RU');
  };

  if (loading) {
    return (
      <div className="bg-background flex flex-1 items-center justify-center">
        <div className="text-primary animate-pulse font-medium">{t('admin.loading')}</div>
      </div>
    );
  }

  return (
    <div className="bg-background flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/* Header */}
      <div className="bg-surface pt-safe border-border-light shrink-0 border-b px-4 pb-4">
        <div className="mb-4 flex items-center justify-between pt-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/profile')}
              className="bg-surface-secondary hover:bg-primary-light flex h-9 w-9 items-center justify-center rounded-xl transition-colors"
            >
              <ArrowLeft size={18} className="text-text-secondary" />
            </button>
            <div>
              <h1 className="text-text-primary flex items-center gap-2 font-serif text-[22px] font-bold">
                <Shield size={22} className="text-primary" />
                {t('admin.title')}
              </h1>
              <p className="text-text-tertiary text-[12px]">{t('admin.subtitle')}</p>
            </div>
          </div>
          <button
            onClick={fetchDashboardData}
            className="bg-surface-secondary hover:bg-primary-light flex h-9 w-9 items-center justify-center rounded-xl transition-colors active:scale-90"
          >
            <Activity size={18} className="text-text-secondary" />
          </button>
        </div>

        {/* Tabs */}
        <div className="bg-surface-secondary flex rounded-xl p-1">
          <button
            onClick={() => setActiveTab('users')}
            className={`flex-1 rounded-lg py-2 text-[13px] font-bold transition-all ${
              activeTab === 'users' ? 'bg-surface text-primary shadow-sm' : 'text-text-tertiary'
            }`}
          >
            {t('admin.users')}
          </button>
          <button
            onClick={() => setActiveTab('ingredients')}
            className={`flex-1 rounded-lg py-2 text-[13px] font-bold transition-all ${
              activeTab === 'ingredients'
                ? 'bg-surface text-primary shadow-sm'
                : 'text-text-tertiary'
            }`}
          >
            {tt('admin.verification', 'Верификация')}
          </button>
          <button
            onClick={() => setActiveTab('curation')}
            className={`flex-1 rounded-lg py-2 text-[13px] font-bold transition-all ${
              activeTab === 'curation' ? 'bg-surface text-primary shadow-sm' : 'text-text-tertiary'
            }`}
          >
            {tt('admin.curation', 'Приоритет')}
          </button>
          <button
            onClick={() => setActiveTab('products')}
            data-testid="admin-tab-products"
            className={`flex-1 rounded-lg py-2 text-[13px] font-bold transition-all ${
              activeTab === 'products' ? 'bg-surface text-primary shadow-sm' : 'text-text-tertiary'
            }`}
          >
            {t('admin.tabProducts')}
            {productQueue.length > 0 && (
              <span className="bg-primary text-text-on-primary ml-1 rounded-full px-1.5 py-0.5 text-[10px]">
                {productQueue.length}
              </span>
            )}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-status-bad/10 border-status-bad/20 text-status-bad mx-4 mt-3 rounded-xl border p-3 text-[13px]">
          {error}
        </div>
      )}

      <div className="flex-1 space-y-6 overflow-y-auto p-4">
        {activeTab === 'users' ? (
          <>
            {/* Stats Cards */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-surface border-border-light rounded-2xl border p-4 shadow-xs">
                <div className="mb-2 flex items-center gap-2">
                  <Users size={16} className="text-primary" />
                  <span className="text-text-tertiary text-[11px] font-medium tracking-wide uppercase">
                    {t('admin.users')}
                  </span>
                </div>
                <div className="text-text-primary text-[24px] font-bold">
                  {/* RPC отдаёт последние 100 профилей: «100» как «всего» —
                      обещание, которого мы не делали бы при 500 клиентах. */}
                  {stats.totalUsers >= USER_LIST_LIMIT ? `${stats.totalUsers}+` : stats.totalUsers}
                </div>
              </div>
              <div className="bg-surface border-border-light rounded-2xl border p-4 shadow-xs">
                <div className="mb-2 flex items-center gap-2">
                  <FlaskConical size={16} className="text-primary" />
                  <span className="text-text-tertiary text-[11px] font-medium tracking-wide uppercase">
                    {t('admin.analyses')}
                  </span>
                </div>
                <div className="text-text-primary text-[24px] font-bold">
                  {stats.totalAnalyses ?? '—'}
                </div>
              </div>
              <div className="bg-surface border-border-light rounded-2xl border p-4 shadow-xs">
                <div className="mb-2 flex items-center gap-2">
                  <Crown size={16} className="text-amber-500" />
                  <span className="text-text-tertiary text-[11px] font-medium tracking-wide uppercase">
                    {t('admin.premium')}
                  </span>
                </div>
                <div className="text-text-primary text-[24px] font-bold">{stats.premiumUsers}</div>
              </div>
              <div className="bg-surface border-border-light rounded-2xl border p-4 shadow-xs">
                <div className="mb-2 flex items-center gap-2">
                  <TrendingUp size={16} className="text-status-good" />
                  <span className="text-text-tertiary text-[11px] font-medium tracking-wide uppercase">
                    {t('admin.today')}
                  </span>
                </div>
                <div className="text-text-primary text-[24px] font-bold">
                  {stats.todayAnalyses ?? '—'}
                </div>
              </div>
            </div>

            {/* Search */}
            <div className="space-y-4">
              <div className="relative">
                <Search
                  size={16}
                  className="text-text-tertiary absolute top-1/2 left-3 -translate-y-1/2"
                />
                <input
                  type="text"
                  placeholder={t('admin.searchPlaceholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary/50 focus:ring-primary/10 w-full rounded-xl border py-3 pr-4 pl-9 text-[14px] transition-all focus:ring-2 focus:outline-none"
                />
              </div>

              {/* Users Table */}
              <div className="bg-surface border-border-light overflow-hidden rounded-2xl border">
                <div className="border-border-light bg-surface-secondary/50 border-b px-4 py-3">
                  <span className="text-text-primary text-[13px] font-semibold">
                    {t('admin.users')}
                  </span>
                  <span className="text-text-tertiary ml-2 text-[11px]">
                    ({filteredUsers.length})
                  </span>
                </div>
                <div className="divide-border-light divide-y">
                  {filteredUsers.length === 0 ? (
                    <div className="text-text-tertiary px-4 py-8 text-center text-[13px]">
                      {t('admin.noUsersFound')}
                    </div>
                  ) : (
                    filteredUsers.map((user) => (
                      <div
                        key={user.id}
                        className="hover:bg-surface-secondary/30 flex items-center justify-between px-4 py-4 transition-colors"
                      >
                        <div className="min-w-0 flex-1 pr-4">
                          <div className="flex items-center gap-2">
                            <Mail size={12} className="text-text-tertiary shrink-0" />
                            <span className="text-text-primary truncate text-[13px] font-medium">
                              {user.email}
                            </span>
                            {user.is_admin && (
                              <Shield size={12} className="text-primary shrink-0" />
                            )}
                          </div>
                          <div className="mt-1 flex items-center gap-3">
                            <span className="text-text-tertiary flex items-center gap-1 text-[10px]">
                              <Calendar size={10} />
                              {formatDate(user.created_at)}
                            </span>
                            <span className="bg-surface-secondary text-text-tertiary rounded-md px-1.5 py-0.5 text-[10px] uppercase">
                              {user.auth_provider}
                            </span>
                          </div>
                        </div>
                        <button
                          onClick={() => togglePremium(user.id, user.is_premium)}
                          className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-all ${
                            user.is_premium
                              ? 'border border-amber-200 bg-amber-50 text-amber-700'
                              : 'bg-surface-secondary text-text-tertiary border-border-main hover:border-primary/30 border'
                          }`}
                        >
                          {user.is_premium ? (
                            <>
                              <Crown size={12} /> {t('admin.premium')}
                            </>
                          ) : (
                            <>
                              <CheckCircle size={12} /> {t('admin.free')}
                            </>
                          )}
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </>
        ) : activeTab === 'ingredients' ? (
          /* Verification Tab */
          <div className="space-y-4">
            <div className="bg-primary/5 border-primary/10 flex gap-3 rounded-2xl border p-4">
              <AlertCircle size={20} className="text-primary shrink-0" />
              <p className="text-text-secondary text-[13px] leading-relaxed">
                {tt(
                  'admin.verificationHint',
                  'Эти ингредиенты часто встречаются в составах пользователей, но отсутствуют в базе. Рекомендуется добавить их в первую очередь.',
                )}
              </p>
            </div>

            <div className="bg-surface border-border-light overflow-hidden rounded-2xl border shadow-xs">
              <div className="border-border-light bg-surface-secondary/50 flex flex-wrap items-center gap-2 border-b px-4 py-3">
                <Database size={16} className="text-primary" />
                <span className="text-text-primary text-[13px] font-bold">
                  {tt('admin.priorityQueue', 'Очередь верификации')}
                </span>
                <span className="text-text-tertiary text-[11px]">({visibleQueue.length})</span>
                <div className="ml-auto flex items-center gap-1.5">
                  <button
                    onClick={() => setShowSkipped((v) => !v)}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${
                      showSkipped
                        ? 'bg-primary border-primary text-white'
                        : 'bg-surface border-border-main text-text-tertiary'
                    }`}
                  >
                    {t('admin.queueShowSkipped')}
                  </button>
                  <button
                    onClick={startVerification}
                    className="bg-primary rounded-lg px-2 py-1 text-[11px] font-bold text-white transition-transform active:scale-95"
                  >
                    {t('admin.queueVerifyNext')}
                  </button>
                </div>
              </div>
              {selected.size > 0 && (
                <div className="border-border-light bg-primary/5 flex items-center gap-2 border-b px-4 py-2">
                  <span className="text-primary text-[11px] font-bold">{selected.size}</span>
                  <button
                    onClick={skipSelected}
                    className="border-border-main text-text-secondary hover:bg-surface-secondary rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors"
                  >
                    {t('admin.queueSkipSelected')}
                  </button>
                  <button
                    onClick={deleteSelected}
                    className="border-status-danger/30 text-status-danger hover:bg-status-danger/10 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors"
                  >
                    {t('admin.queueDeleteSelected')}
                  </button>
                </div>
              )}
              <div className="divide-border-light divide-y">
                {visibleQueue.length === 0 ? (
                  <div className="text-text-tertiary px-4 py-8 text-center text-[13px]">
                    {t('admin.verificationEmpty')}
                  </div>
                ) : (
                  visibleQueue.map((ing, idx) => {
                    const hint = familyHint(ing.name);
                    return (
                      <div
                        key={idx}
                        className="hover:bg-surface-secondary/30 flex items-start justify-between p-4 transition-colors"
                      >
                        <div className="flex min-w-0 items-start gap-2.5 pr-2">
                          <input
                            type="checkbox"
                            checked={selected.has(ing.name)}
                            onChange={() => toggleSelect(ing.name)}
                            aria-label={ing.name}
                            className="accent-primary mt-1 h-4 w-4 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-text-primary truncate text-[14px] font-medium">
                                {ing.name}
                              </span>
                              {ing.status === 'skipped' && (
                                <span className="bg-surface-secondary text-text-tertiary shrink-0 rounded-md px-1.5 py-0.5 text-[10px]">
                                  {t('admin.queueSkippedBadge')}
                                </span>
                              )}
                              {/* Причина постановки: чинить «нет в реестре» и
                                  «нет экспертных данных» — две разные работы. */}
                              {ing.reason === 'thin' && (
                                <span className="bg-primary-soft text-primary shrink-0 rounded-md px-1.5 py-0.5 text-[10px]">
                                  {t('admin.reasonThin')}
                                </span>
                              )}
                            </div>
                            <div className="text-text-tertiary mt-0.5 text-[11px]">
                              {tt('admin.occurrences', 'Встречается')}:{' '}
                              <span className="text-primary font-bold">{ing.count}</span>
                            </div>
                            {hint && (
                              <div className="text-text-secondary mt-0.5 truncate text-[11px]">
                                {hint}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center">
                          <button
                            onClick={() => setPublishList([ing])}
                            aria-label={tt('admin.publishToBase', 'Добавить в базу знаний')}
                            title={tt('admin.publishToBase', 'Добавить в базу знаний')}
                            className="text-text-tertiary hover:text-primary hover:bg-primary/10 rounded-lg p-2 transition-colors"
                          >
                            <BookPlus size={16} />
                          </button>
                          <button
                            onClick={() => removeQueueEntry(ing.name)}
                            aria-label={tt('admin.queueRemove', 'Удалить запись')}
                            className="text-text-tertiary hover:text-status-danger hover:bg-status-danger/10 rounded-lg p-2 transition-colors"
                          >
                            <Trash2 size={16} />
                          </button>
                          <button
                            onClick={() =>
                              window.open(
                                `https://www.google.com/search?q=${encodeURIComponent(ing.name + ' INCI cosmetic ingredient')}`,
                                '_blank',
                              )
                            }
                            className="text-primary hover:bg-primary/10 rounded-lg p-2 transition-colors"
                          >
                            <ArrowRight size={18} />
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <button
              onClick={() => {
                const list = unknownIngredients.map((i) => `${i.name} (${i.count})`).join('\n');
                navigator.clipboard
                  .writeText(list)
                  .then(() => addToast('Список скопирован', 'success'))
                  .catch(() => addToast('Не удалось скопировать', 'error'));
              }}
              className="bg-primary w-full rounded-2xl py-4 text-[15px] font-bold text-white shadow-sm transition-transform active:scale-[0.98]"
            >
              {tt('admin.exportQueue', 'Экспортировать список')}
            </button>
          </div>
        ) : activeTab === 'curation' ? (
          /* Curation Priority Tab (Волна 1) — топ по реальной встречаемости без экспертных данных */
          <div className="space-y-4">
            <div className="bg-primary/5 border-primary/10 flex gap-3 rounded-2xl border p-4">
              <TrendingUp size={20} className="text-primary shrink-0" />
              <p className="text-text-secondary text-[13px] leading-relaxed">
                {tt(
                  'admin.curationHint',
                  'Топ ингредиентов по реальной встречаемости в составах, у которых пока нет экспертных данных. Курирование повышает частотно-взвешенное покрытие.',
                )}
              </p>
            </div>

            <div className="bg-surface border-border-light rounded-2xl border p-4 shadow-xs">
              <div className="text-text-tertiary text-[11px] font-medium tracking-wide uppercase">
                {tt('admin.curationCoverage', 'Частотно-взвешенное экспертное покрытие')}
              </div>
              <div className="text-text-primary text-[24px] font-bold">
                {curationPriority.frequencyWeightedExpertCoverage}%
              </div>
            </div>

            <div className="bg-surface border-border-light overflow-hidden rounded-2xl border shadow-xs">
              <div className="border-border-light bg-surface-secondary/50 flex items-center gap-2 border-b px-4 py-3">
                <Database size={16} className="text-primary" />
                <span className="text-text-primary text-[13px] font-bold">
                  {tt('admin.curationTitle', 'Приоритет курирования')}
                </span>
                <span className="text-text-tertiary text-[11px]">
                  ({curationPriority.items.length})
                </span>
              </div>
              <div className="divide-border-light divide-y">
                {curationPriority.items.map((item) => (
                  <div
                    key={item.name}
                    className="hover:bg-surface-secondary/30 flex items-start justify-between p-4 transition-colors"
                  >
                    <div className="min-w-0 flex-1 pr-2">
                      <span className="text-text-primary truncate text-[14px] font-medium">
                        {item.name}
                      </span>
                      <div className="text-text-tertiary mt-0.5 text-[11px]">
                        {tt('admin.occurrences', 'Встречается')}:{' '}
                        <span className="text-primary font-bold">{item.count}</span>
                        {item.categories?.length ? ` · ${item.categories.join(', ')}` : ''}
                      </div>
                    </div>
                    <button
                      onClick={() => setPublishList([{ name: item.name, count: item.count }])}
                      aria-label={tt('admin.publishToBase', 'Курировать')}
                      title={tt('admin.publishToBase', 'Курировать')}
                      className="text-text-tertiary hover:text-primary hover:bg-primary/10 rounded-lg p-2 transition-colors"
                    >
                      <BookPlus size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /*
           * Очередь СРЕДСТВ (миграция 013). Фидбек 07.10.2026 был прямо про это:
           * «не может предложить нормальное средство, а пишет, что не нашёл».
           * Пока админ не видит, чего именно искали и не нашли, каталог
           * пополняется вслепую — этот список и есть очередь на наполнение.
           */
          <div className="space-y-4">
            <div className="bg-primary/5 border-primary/10 flex gap-3 rounded-2xl border p-4">
              <Search size={20} className="text-primary shrink-0" />
              <p className="text-text-secondary text-[13px] leading-relaxed">
                {t('admin.productQueueNote')}
              </p>
            </div>

            <div className="bg-surface border-border-light overflow-hidden rounded-2xl border shadow-xs">
              <div className="border-border-light bg-surface-secondary/50 flex items-center gap-2 border-b px-4 py-3">
                <Database size={16} className="text-primary" />
                <span className="text-text-primary text-[13px] font-bold">
                  {t('admin.productQueueTitle')}
                </span>
                <span className="text-text-tertiary text-[11px]">({productQueue.length})</span>
              </div>
              <div className="divide-border-light divide-y">
                {productQueue.length === 0 ? (
                  <div className="text-text-tertiary px-4 py-8 text-center text-[13px]">
                    {t('admin.productQueueEmpty')}
                  </div>
                ) : (
                  productQueue.map((item) => (
                    <div
                      key={item.query}
                      data-testid={`admin-product-entry-${item.query}`}
                      className="hover:bg-surface-secondary/30 flex items-start justify-between p-4 transition-colors"
                    >
                      <div className="min-w-0 flex-1 pr-2">
                        <span className="text-text-primary truncate text-[14px] font-medium">
                          {item.query}
                        </span>
                        <div className="text-text-tertiary mt-0.5 text-[11px]">
                          {t('admin.productQueueSeen', { count: item.count })}
                          {item.brand
                            ? ` · ${t('admin.productQueueBrand', { brand: item.brand })}`
                            : ''}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {/* Ищем средство по его же названию — решение о наполнении
                            принимается на живой выдаче, а не вслепую. */}
                        <button
                          onClick={() =>
                            window.open(
                              `https://www.google.com/search?q=${encodeURIComponent(item.query + ' косметика')}`,
                              '_blank',
                            )
                          }
                          className="text-primary hover:bg-primary/10 rounded-lg p-2 transition-colors"
                        >
                          <ArrowRight size={18} />
                        </button>
                        <button
                          onClick={() => removeProductEntry(item.query)}
                          aria-label={t('admin.productQueueRemove')}
                          className="text-text-tertiary hover:text-status-danger hover:bg-status-danger/10 rounded-lg p-2 transition-colors"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {publishTarget && (
        <PublishKnowledgeModal
          name={publishTarget.name}
          example={publishTarget.example}
          language={profile.language}
          onClose={() => setPublishList([])}
          onPublished={() => {
            // Фаза 14: автопереход к следующей записи в проходе (по 1–2).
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

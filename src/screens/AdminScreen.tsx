import React, { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useAppStore } from '../store';
import { useShallow } from 'zustand/react/shallow';
import { useTranslation } from '../i18n';
import { supabase } from '../lib/supabase';
import { PublishKnowledgeModal } from './PublishKnowledgeModal';
import { getIngredientFamilyDossier } from '../services/ingredientFamilyDossiers';
import { loadCosingData } from '../services/cosingLoader';
import { resolveIngredientsByNamesSync } from '../services/ingredientDbService';
import { pickCuratedQueueNames } from '../services/queueRecheck';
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
  Bug,
  RefreshCw,
  Share2,
  ShieldCheck,
} from 'lucide-react';

/**
 * Вкладки панели живут в URL (`/admin?tab=products`), а не в `useState`.
 *
 * Причина (проклик 18.10.2026): раньше админ, открывший «Средства» или «Ошибки»,
 * после F5 молча возвращался на «Пользователей» — а панель перегружается сама по
 * себе после части действий. Плюс вкладка не переживает «назад»/пересланную ссылку,
 * и два человека не могут обсуждать один и тот же экран.
 */
const ADMIN_TABS = ['users', 'ingredients', 'curation', 'products', 'errors'] as const;
type AdminTab = (typeof ADMIN_TABS)[number];

interface AdminUser {
  id: string;
  email: string;
  created_at: string;
  is_premium: boolean;
  is_admin: boolean;
  auth_provider: string;
}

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

/** Группа падений клиента (миграция 015): одно и то же сообщение приходит сотнями. */
interface ErrorGroup {
  fingerprint: string;
  message: string;
  occurrences: number;
  distinct_users: number;
  last_seen: string;
  sample_stack?: string | null;
  sample_url?: string | null;
}

/**
 * Состояние ИСТОЧНИКА данных, а не только «есть ли строки».
 *
 * Причина: панель молча подставляла пустой список на любую ошибку RPC, и
 * владелец не мог отличить «никто ничего не искал» от «в базе нет таблицы,
 * потому что миграция не применена». Прогон 15.10.2026 показал ровно этот
 * случай: `admin_list_product_queue` отсутствует (миграция 013 не применена),
 * а вкладка «Средства» утверждала «Пока никто не искал то, чего у нас нет».
 * Это ложь, и она стоила каталогу целого канала спроса.
 */
type SourceState = 'ok' | 'missing' | 'denied' | 'offline' | 'error';
type SourceKey = 'stats' | 'users' | 'queue' | 'products' | 'errors';
type Sources = Partial<Record<SourceKey, SourceState>>;

/** Сколько профилей реально возвращает `admin_list_users` (p_limit). */
const USER_LIST_LIMIT = 100;
/** Потолок p_limit у той же RPC — выше сервер не отдаёт (миграция 004). */
const USER_LIST_MAX = 500;

/**
 * Чем именно недоступен источник. Supabase отвечает разными кодами, и за
 * «нет функции», «нет прав» и «нет сети» отвечают разные действия — сводить их
 * к одному «ошибка загрузки» значит заставить админа гадать.
 */
function classifySourceError(error: unknown): SourceState {
  const e = (error ?? {}) as { code?: string; message?: string };
  const code = String(e.code ?? '');
  const msg = String(e.message ?? '').toLowerCase();
  // PGRST202 — нет функции, PGRST205 — нет таблицы, 42883 — нет функции в БД,
  // 42703 — нет колонки. Всё это один диагноз: схема отстала от кода.
  if (
    code === 'PGRST202' ||
    code === 'PGRST205' ||
    code === '42883' ||
    code === '42703' ||
    /could not find|does not exist|schema cache/.test(msg)
  ) {
    return 'missing';
  }
  if (code === '42501' || /admin access required|permission denied/.test(msg)) return 'denied';
  if (/failed to fetch|networkerror|network request failed/.test(msg)) return 'offline';
  return 'error';
}

/** Какая миграция стоит за отсутствующим источником — чтобы не искать её руками. */
const MIGRATION_FOR: Partial<Record<SourceKey, string>> = {
  products: '20261007000013_product_queue.sql',
  errors: '20261015000000_admin_error_logs_and_stats.sql',
  stats: '20261015000000_admin_error_logs_and_stats.sql',
};

export function AdminScreen() {
  const { profile, account, addToast } = useAppStore(
    useShallow((s) => ({
      profile: s.profile,
      account: s.account,
      addToast: s.addToast,
    })),
  );
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  const [serverStats, setServerStats] = useState<{
    totalUsers: number | null;
    premiumUsers: number | null;
    newUsers7d: number | null;
    admins: number | null;
    shared7d: number | null;
    queuePending: number | null;
    errors24h: number | null;
  }>({
    totalUsers: null,
    premiumUsers: null,
    newUsers7d: null,
    admins: null,
    shared7d: null,
    queuePending: null,
    errors24h: null,
  });
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [unknownIngredients, setUnknownIngredients] = useState<UnknownIngredient[]>([]);
  const [productQueue, setProductQueue] = useState<ProductQueueItem[]>([]);
  const [errorGroups, setErrorGroups] = useState<ErrorGroup[]>([]);
  const [sources, setSources] = useState<Sources>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [queueSearch, setQueueSearch] = useState('');
  const [productSearch, setProductSearch] = useState('');
  const [curationSearch, setCurationSearch] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab: AdminTab = ADMIN_TABS.includes(tabParam as AdminTab)
    ? (tabParam as AdminTab)
    : 'users';
  const setActiveTab = (id: AdminTab) =>
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set('tab', id);
        return next;
      },
      { replace: true },
    );
  /**
   * Лента вкладок на 320–390 px скроллится сама, и активная вкладка обязана
   * оказываться в поле зрения ЦЕЛИКОМ: иначе админ видит обрезанный край и не
   * понимает, на какой вкладке он сейчас (гейт e2e 18.10.2026: правый край
   * активной вкладки на 441 px при окне 390 px).
   *
   * Прокручиваем контейнер сами, а не через `scrollIntoView`: в реальном
   * браузере тот прошёл по всем родителям, а ленту не сдвинул ни на пиксель —
   * проверено замером, а не догадкой. У `scrollLeft` поведение одно: двигается
   * только лента, страница под админом не скачет.
   */
  const stripRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Partial<Record<AdminTab, HTMLButtonElement | null>>>({});
  useEffect(() => {
    const strip = stripRef.current;
    const tab = tabRefs.current[activeTab];
    if (!strip || !tab) return;
    const stripBox = strip.getBoundingClientRect();
    const tabBox = tab.getBoundingClientRect();
    // В jsdom оба прямоугольника нулевые → смещение 0 → прокрутки нет, тесты
    // не ломаются на том, чего у раннера нет.
    const delta = tabBox.left + tabBox.width / 2 - (stripBox.left + stripBox.width / 2);
    strip.scrollLeft += delta;
    // `loading` в зависимостях — не декорация: до конца загрузки вкладок в DOM
    // нет (экран отдаёт спиннер), и эффект с одними `[activeTab]` отработал бы
    // один раз на пустоте. Именно так и падал e2e-гейт: при заходе на
    // /admin?tab=errors лента осталась свёрнутой на «Пользователях».
  }, [activeTab, loading]);
  // Фаза 14: выборочная обработка очереди (галочки, по 1–2 за раз).
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [showSkipped, setShowSkipped] = useState(false);
  const [rechecking, setRechecking] = useState(false);
  /** Имена, которые уже отдают expert-запись: это не работа, а мусор в очереди. */
  const [coveredNames, setCoveredNames] = useState<Set<string>>(new Set());
  const [userLimit, setUserLimit] = useState(USER_LIST_LIMIT);
  const [publishList, setPublishList] = useState<UnknownIngredient[]>([]);
  const publishTarget = publishList[0] ?? null;

  const isAdmin = account?.isAdmin === true;

  /** Пометка источника: ok или конкретный вид недоступности. */
  const mark = (key: SourceKey, state: SourceState) =>
    setSources((prev) => ({ ...prev, [key]: state }));

  const fetchDashboardData = useCallback(async (opts?: { silent?: boolean; limit?: number }) => {
    const silent = opts?.silent ?? false;
    if (silent) setRefreshing(true);
    else setLoading(true);
    setError(null);

    // RPC с SECURITY DEFINER: проверка is_admin выполняется на стороне БД
    // (миграция 004). Обычный SELECT всех профилей блокируется RLS.
    const { data: profilesData, error: profilesError } = await supabase.rpc('admin_list_users', {
      p_limit: opts?.limit ?? USER_LIST_LIMIT,
    });

    if (profilesError) {
      // Один отказ авторизации значит «панель не для этого входа», а не «нет данных».
      mark('users', classifySourceError(profilesError));
      setError(t('admin.loadFailed'));
      setLoading(false);
      setRefreshing(false);
      return;
    }
    mark('users', 'ok');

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
    if (opts?.limit) setUserLimit(opts.limit);

    /**
     * Счётчики сервера. До миграции 015 панель держила две карточки вечно на
     * «—», потому что анализы живут в IndexedDB на устройстве человека и на
     * сервере их счётчика нет. Здесь — только то, что сервер правда знает:
     * профили, Premium, очередь верификации, рассшаренные разборы и число
     * клиентских падений за сутки.
     */
    const { data: statsRow, error: statsError } = await supabase.rpc('admin_dashboard_stats');
    if (statsError || !statsRow) {
      mark('stats', classifySourceError(statsError ?? 'missing'));
      // Честная просадка: считаем по тому, что удалось вытащить из списка.
      setServerStats({
        totalUsers: null,
        premiumUsers: userList.filter((u) => u.is_premium).length,
        newUsers7d: null,
        admins: null,
        shared7d: null,
        queuePending: null,
        errors24h: null,
      });
    } else {
      mark('stats', 'ok');
      // RPC TABLE-функция отдаёт массив из одной строки; пустой массив — это
      // «сервер ничего не знает», а не падение, поэтому разворачиваем осторожно.
      const raw = Array.isArray(statsRow) ? statsRow[0] : statsRow;
      const s = (raw ?? {}) as Record<string, unknown>;
      const num = (v: unknown) =>
        typeof v === 'number' || typeof v === 'string' ? Number(v) : null;
      setServerStats({
        totalUsers: num(s.total_users),
        premiumUsers: num(s.premium_users) ?? userList.filter((u) => u.is_premium).length,
        newUsers7d: num(s.new_users_7d),
        admins: num(s.admins),
        shared7d: num(s.shared_analyses_7d),
        queuePending: num(s.queue_pending),
        errors24h: num(s.error_events_24h),
      });
    }

    await Promise.all([readVerificationQueue(), readProductQueue(), readErrorGroups()]);

    setLoading(false);
    setRefreshing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * Вход и первичная загрузка. Зависимость — булево ПРАВО, а не объект
   * `account`: снапшот стора получает новый объект на любом изменении состояния,
   * и панель перезапускала бы загрузку на каждый клик (проверка 15.10.2026
   * ловила именно это: экран проваливался в «Загрузка админ-панели...» вместо
   * того чтобы просто сменить вкладку).
   */
  useEffect(() => {
    if (!isAdmin) {
      navigate('/', { replace: true });
      return;
    }
    void fetchDashboardData();
  }, [isAdmin, navigate, fetchDashboardData]);

  /** Очередь верификации (шаг 12): реальные данные через admin-RPC. */
  async function readVerificationQueue() {
    const { data, error } = await supabase.rpc('admin_list_verification_queue', {
      p_limit: 100,
    });
    if (error) {
      mark('queue', classifySourceError(error));
      setUnknownIngredients([]);
      return;
    }
    mark('queue', 'ok');
    setUnknownIngredients(
      (
        (data ?? []) as Array<{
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
  }

  /** Очередь средств (миграция 013): спрос каталога, который собирает «Мэтч». */
  async function readProductQueue() {
    const { data, error } = await supabase.rpc('admin_list_product_queue', { p_limit: 100 });
    if (error) {
      mark('products', classifySourceError(error));
      setProductQueue([]);
      return;
    }
    mark('products', 'ok');
    setProductQueue(
      (
        (data ?? []) as Array<{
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
  }

  /** Падения клиента (миграция 015): ErrorBoundary пишет их, пока мы читаем. */
  async function readErrorGroups() {
    const { data, error } = await supabase.rpc('admin_list_error_logs', {
      p_limit: 50,
      p_since_days: 30,
    });
    if (error) {
      mark('errors', classifySourceError(error));
      setErrorGroups([]);
      return;
    }
    mark('errors', 'ok');
    setErrorGroups(
      ((data ?? []) as Array<Record<string, unknown>>).map((r) => ({
        fingerprint: String(r.fingerprint ?? ''),
        message: String(r.message ?? ''),
        occurrences: Number(r.occurrences ?? 0),
        distinct_users: Number(r.distinct_users ?? 0),
        last_seen: String(r.last_seen ?? ''),
        sample_stack: (r.sample_stack as string) ?? null,
        sample_url: (r.sample_url as string) ?? null,
      })),
    );
  }

  /** Удалить обработанную запись из очереди верификации и обновить список. */
  const removeQueueEntry = async (name: string) => {
    const { error } = await supabase.rpc('admin_remove_verification_entry', { p_name: name });
    if (error) {
      setError(t('admin.removeFailed'));
      return;
    }
    setUnknownIngredients((prev) => prev.filter((i) => i.name !== name));
  };

  /** Убрать из очереди средство, которое админ уже внёс в каталог (или осознанно отверг). */
  const removeProductEntry = async (query: string) => {
    const { error } = await supabase.rpc('admin_remove_product_entry', { p_query: query });
    if (error) {
      setError(t('admin.removeFailed'));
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

  /** Поиск по очереди: при 44–100 записях без него админ листает список глазами. */
  const visibleQueue = useMemo(() => {
    const base = showSkipped
      ? unknownIngredients
      : unknownIngredients.filter((i) => i.status !== 'skipped');
    const q = queueSearch.trim().toLowerCase();
    return q ? base.filter((i) => i.name.toLowerCase().includes(q)) : base;
  }, [unknownIngredients, showSkipped, queueSearch]);

  /**
   * Покрытие очереди знаниями: строка, чья запись уже expert, — не работа.
   * Считаем при открытии вкладки (5,6-МБ реестр грузится только админу и только
   * когда он действительно смотрит очередь) и пересчитываем после удаления.
   * Если реестр не загрузился — бейджи не показываем: врать «покрыто» без
   * проверки нельзя.
   */
  useEffect(() => {
    if (activeTab !== 'ingredients' || unknownIngredients.length === 0) {
      setCoveredNames(new Set());
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        await loadCosingData();
        const covered = pickCuratedQueueNames(
          unknownIngredients.map((i) => i.name),
          resolveIngredientsByNamesSync,
        );
        if (!cancelled) setCoveredNames(new Set(covered));
      } catch {
        if (!cancelled) setCoveredNames(new Set());
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeTab, unknownIngredients]);

  /**
   * Счётчик НА ВКЛАДКЕ — это объём работы, а не то, что осталось в фильтре.
   * Иначе набранный поиск «retinol» превращал бы 44 в 1, и админ решал,
   * что очередь разобрана, хотя она просто свёрнута в одну строку.
   * Строки, уже покрытые базой, в объём работы не входят (23.10.2026: 45 строк
   * очереди при нуле реальных задач).
   */
  const queueBadge = useMemo(() => {
    const base = showSkipped
      ? unknownIngredients
      : unknownIngredients.filter((i) => i.status !== 'skipped');
    return base.filter((i) => !coveredNames.has(i.name)).length;
  }, [unknownIngredients, showSkipped, coveredNames]);

  /** Поиск по очереди СРЕДСТВ — тот же закон: заголовок считает видимое, вкладка — всё. */
  const visibleProductQueue = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return q
      ? productQueue.filter(
          (i) => i.query.toLowerCase().includes(q) || (i.brand ?? '').toLowerCase().includes(q),
        )
      : productQueue;
  }, [productQueue, productSearch]);

  const curationItems = useMemo(() => {
    const q = curationSearch.trim().toLowerCase();
    const items = curationPriority.items;
    return q ? items.filter((i) => i.name.toLowerCase().includes(q)) : items;
  }, [curationSearch]);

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
    // FE-04: ошибки RPC больше не игнорируются — локально помечаем только
    // реально пропущенные записи, остальное остаётся в очереди для повтора.
    const failed: string[] = [];
    const succeeded = new Set<string>();
    for (const name of selected) {
      const { error } = await supabase.rpc('admin_set_queue_status', {
        p_name: name,
        p_status: 'skipped',
      });
      if (error) failed.push(name);
      else succeeded.add(name);
    }
    setUnknownIngredients((prev) =>
      prev.map((i) => (succeeded.has(i.name) ? { ...i, status: 'skipped' } : i)),
    );
    setSelected(new Set());
    if (failed.length > 0) {
      addToast(t('admin.queueActionFailed', { count: failed.length }), 'error');
    }
  };

  const deleteSelected = async () => {
    // FE-04: удаляем из локального списка только подтверждённые сервером.
    const failed: string[] = [];
    const succeeded = new Set<string>();
    for (const name of selected) {
      const { error } = await supabase.rpc('admin_remove_verification_entry', { p_name: name });
      if (error) failed.push(name);
      else succeeded.add(name);
    }
    setUnknownIngredients((prev) => prev.filter((i) => !succeeded.has(i.name)));
    setSelected(new Set());
    if (failed.length > 0) {
      addToast(t('admin.queueActionFailed', { count: failed.length }), 'error');
    }
  };

  /**
   * «Перепроверить очередь»: строка, которая уже даёт expert-запись, — это не
   * работа, а мусор. Без такой сверки очередь копила устаревшие записи (45 строк
   * при нуле реальных задач, 23.10.2026). Проверка идёт на клиенте: знания
   * (оверлей + COSING) живут в бандле, в БД их нет — поэтому RPC получает
   * готовый список имён и удаляет только его.
   */
  const recheckQueue = async () => {
    if (rechecking || unknownIngredients.length === 0) return;
    setRechecking(true);
    try {
      await loadCosingData();
      const curated = pickCuratedQueueNames(
        unknownIngredients.map((i) => i.name),
        resolveIngredientsByNamesSync,
      );
      if (curated.length === 0) {
        addToast(t('admin.queueRecheckEmpty'), 'info');
        return;
      }
      const { data, error } = await supabase.rpc('admin_purge_verification_entries', {
        p_names: curated,
      });
      if (error) {
        setError(t('admin.removeFailed'));
        return;
      }
      const gone = new Set(curated);
      setUnknownIngredients((prev) => prev.filter((i) => !gone.has(i.name)));
      setSelected((prev) => new Set([...prev].filter((name) => !gone.has(name))));
      addToast(t('admin.queueRecheckDone', { count: Number(data ?? curated.length) }), 'success');
    } catch {
      // Без catch отказ загрузки реестра (offline / битый чанк) улетал
      // unhandled rejection'ом, а админ видел только «ничего не произошло».
      addToast(t('admin.removeFailed'), 'error');
    } finally {
      setRechecking(false);
    }
  };

  /**
   * Экспорт = ТО, ЧТО ВИДНО. Прежняя кнопка «Скопировать список» забирала все
   * строки включая скрытых «пропущенных», и список на экране расходился с
   * тем, что уезжало в буфер.
   */
  const copyVisibleQueue = () => {
    // На пустом списке буфер остаётся старым, а тост кричал «Список
    // скопирован». Кнопка блокируется ниже, но и здесь гвард — вызов из
    // теста/клавиатуры не должен рождать ложное подтверждение.
    if (visibleQueue.length === 0) return;
    const list = visibleQueue.map((i) => `${i.name} (${i.count})`).join('\n');
    navigator.clipboard
      .writeText(list)
      .then(() => addToast(t('admin.queueCopied'), 'success'))
      .catch(() => addToast(t('admin.queueCopyFailed'), 'error'));
  };

  const purgeOldErrors = async () => {
    const { data, error } = await supabase.rpc('admin_purge_error_logs', { p_before_days: 30 });
    if (error) {
      setError(t('admin.removeFailed'));
      return;
    }
    addToast(t('admin.errorsPurged', { count: Number(data ?? 0) }), 'success');
    void readErrorGroups();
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
      setServerStats((s) => ({
        ...s,
        premiumUsers: next.filter((u) => u.is_premium).length,
      }));
      // Смена прав без подтверждения — это «сработало или нет?», поэтому тост.
      addToast(t(currentStatus ? 'admin.premiumRevoked' : 'admin.premiumGranted'), 'success');
    } catch {
      setError(t('admin.updateFailed'));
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
    return d.toLocaleDateString(profile.language === 'ru' ? 'ru-RU' : 'en-GB');
  };

  /** Честное число: null = сервер этих данных не имеет, а не «нулъ событий». */
  const statNumber = (n: number | null) => (n === null ? '—' : String(n));

  /**
   * Баннер недоступного источника. Формулирует ДИАГНОЗ и следующий шаг, а не
   * просто «ошибка»: отсутствие функции — это «примените миграцию N», отсутствие
   * прав — «вы не админ», сеть — «повторите позже».
   */
  const SourceBanner = ({ source, rpc }: { source: SourceKey; rpc: string }) => {
    const state = sources[source];
    if (!state || state === 'ok') return null;
    const migration = MIGRATION_FOR[source];
    const text =
      state === 'missing'
        ? t('admin.sourceMissing') +
          (migration ? ` ${t('admin.sourceMigration', { migration })}` : '')
        : state === 'denied'
          ? t('admin.sourceDenied')
          : state === 'offline'
            ? t('admin.sourceOffline')
            : t('admin.sourceError');
    return (
      <div
        role="alert"
        data-testid={`admin-source-${source}`}
        className="border-status-danger/30 bg-status-danger-light text-status-danger flex gap-3 rounded-2xl border p-4"
      >
        <AlertCircle size={20} className="shrink-0" />
        <div className="min-w-0">
          <p className="text-[13px] leading-relaxed font-medium">{text}</p>
          <p className="text-text-tertiary mt-1 font-sans text-[11px] break-all">RPC: {rpc}</p>
        </div>
      </div>
    );
  };

  if (loading) {
    return (
      <div className="bg-background flex flex-1 items-center justify-center">
        <div className="text-primary animate-pulse font-medium">{t('admin.loading')}</div>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; badge?: number }> = [
    { id: 'users', label: t('admin.users') },
    { id: 'ingredients', label: t('admin.verification'), badge: queueBadge },
    { id: 'curation', label: t('admin.curation') },
    { id: 'products', label: t('admin.tabProducts'), badge: productQueue.length },
    { id: 'errors', label: t('admin.tabErrors'), badge: errorGroups.length },
  ];

  return (
    <div className="bg-background flex min-h-0 flex-1 flex-col overflow-y-auto">
      {/* Header */}
      <div className="bg-surface pt-safe border-border-light shrink-0 border-b px-4 pb-4">
        <div className="mb-4 flex items-center justify-between pt-3">
          <div className="flex min-w-0 items-center gap-3">
            <button
              onClick={() => navigate('/profile')}
              aria-label={t('admin.back')}
              title={t('admin.back')}
              className="bg-surface-secondary hover:bg-primary-light flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors"
            >
              <ArrowLeft size={18} className="text-text-secondary" />
            </button>
            <div className="min-w-0">
              <h1 className="text-text-primary flex items-center gap-2 font-serif text-[22px] font-bold">
                <Shield size={22} className="text-primary shrink-0" />
                {t('admin.title')}
              </h1>
              <p className="text-text-tertiary truncate text-[12px]">{t('admin.subtitle')}</p>
            </div>
          </div>
          <button
            onClick={() => fetchDashboardData({ silent: true })}
            aria-label={t('admin.refresh')}
            title={t('admin.refresh')}
            disabled={refreshing}
            className="bg-surface-secondary hover:bg-primary-light flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors active:scale-90 disabled:opacity-50"
          >
            <RefreshCw
              size={18}
              className={`text-text-secondary ${refreshing ? 'animate-spin' : ''}`}
            />
          </button>
        </div>

        {/* Tabs — пять вкладок не влезают в одну строку на 320px, поэтому strip со скроллом. */}
        <div
          ref={(el) => {
            stripRef.current = el;
          }}
          data-testid="admin-tab-strip"
          className="bg-surface-secondary -mx-1 flex gap-1 overflow-x-auto rounded-xl p-1"
        >
          {tabs.map((tab) => (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              onClick={() => setActiveTab(tab.id)}
              data-testid={tab.id === 'products' ? 'admin-tab-products' : `admin-tab-${tab.id}`}
              aria-pressed={activeTab === tab.id}
              className={`flex shrink-0 items-center gap-1 rounded-lg px-3 py-2 text-[13px] font-bold whitespace-nowrap transition-all ${
                activeTab === tab.id ? 'bg-surface text-primary shadow-sm' : 'text-text-tertiary'
              }`}
            >
              {tab.label}
              {tab.badge ? (
                <span className="bg-primary text-text-on-primary rounded-full px-1.5 py-0.5 text-[10px]">
                  {tab.badge}
                </span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="border-status-danger/30 bg-status-danger-light text-status-danger mx-4 mt-3 rounded-xl border p-3 text-[13px]">
          {error}
        </div>
      )}

      <div className="flex-1 space-y-6 overflow-y-auto p-4">
        {activeTab === 'users' ? (
          <>
            {/* Stats Cards — только то, что сервер действительно знает. */}
            <div className="grid grid-cols-2 gap-3">
              <StatCard
                icon={<Users size={16} className="text-primary" />}
                label={t('admin.users')}
                value={statNumber(serverStats.totalUsers ?? users.length)}
                note={
                  serverStats.newUsers7d !== null
                    ? t('admin.newUsers7d', { count: serverStats.newUsers7d })
                    : undefined
                }
              />
              <StatCard
                icon={<Crown size={16} className="text-amber-500" />}
                label={t('admin.premium')}
                value={statNumber(serverStats.premiumUsers)}
              />
              <StatCard
                id="admins"
                icon={<ShieldCheck size={16} className="text-primary" />}
                label={t('admin.statsAdmins')}
                value={statNumber(serverStats.admins)}
                note={t('admin.statsAdminsNote')}
              />
              <StatCard
                id="shared7d"
                icon={<Share2 size={16} className="text-primary" />}
                label={t('admin.statsShared7d')}
                value={statNumber(serverStats.shared7d)}
                note={t('admin.statsShared7dNote')}
              />
              <StatCard
                icon={<FlaskConical size={16} className="text-primary" />}
                label={t('admin.statsQueue')}
                value={statNumber(serverStats.queuePending)}
                note={t('admin.statsQueueNote')}
              />
              <button
                type="button"
                onClick={() => setActiveTab('errors')}
                className="bg-surface border-border-light hover:border-primary/40 rounded-2xl border p-4 text-left shadow-xs transition-colors"
              >
                <div className="mb-2 flex items-center gap-2">
                  <Bug size={16} className="text-status-danger" />
                  <span className="text-text-tertiary text-[11px] font-medium tracking-wide uppercase">
                    {t('admin.statsErrors24h')}
                  </span>
                </div>
                <div className="text-text-primary text-[24px] font-bold">
                  {statNumber(serverStats.errors24h)}
                </div>
                <div className="text-primary mt-1 font-sans text-[11px]">
                  {t('admin.tabErrors')} →
                </div>
              </button>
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
                  {/*
                    RPC отдаёт последние N профилей: без этой строки «2» в
                    карточке и «показано 2 из 137» выглядят одинаково.
                  */}
                  {serverStats.totalUsers !== null && users.length < serverStats.totalUsers && (
                    <span className="text-text-tertiary mt-0.5 block text-[11px]">
                      {t('admin.listTruncated', {
                        shown: users.length,
                        total: serverStats.totalUsers,
                      })}
                    </span>
                  )}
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

              {/*
                Пагинации у RPC нет, но есть p_limit до 500 — «показать ещё»
                честнее, чем молча хранить админа в пределах первых ста строк.
              */}
              {users.length >= userLimit && userLimit < USER_LIST_MAX && (
                <button
                  onClick={() =>
                    fetchDashboardData({
                      silent: true,
                      limit: Math.min(userLimit * 3, USER_LIST_MAX),
                    })
                  }
                  className="border-border-main text-text-secondary hover:bg-surface-secondary w-full rounded-2xl border py-3 text-[13px] font-bold transition-colors"
                >
                  {t('admin.loadMore', { max: USER_LIST_MAX })}
                </button>
              )}
            </div>
          </>
        ) : activeTab === 'ingredients' ? (
          /* Verification Tab */
          <div className="space-y-4">
            <SourceBanner source="queue" rpc="admin_list_verification_queue" />
            <div className="bg-primary/5 border-primary/10 flex gap-3 rounded-2xl border p-4">
              <AlertCircle size={20} className="text-primary shrink-0" />
              <p className="text-text-secondary text-[13px] leading-relaxed">
                {t('admin.verificationHint')}
              </p>
            </div>

            <div className="relative">
              <Search
                size={16}
                className="text-text-tertiary absolute top-1/2 left-3 -translate-y-1/2"
              />
              <input
                type="text"
                value={queueSearch}
                onChange={(e) => setQueueSearch(e.target.value)}
                placeholder={t('admin.queueSearch')}
                className="bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary/50 w-full rounded-xl border py-2.5 pr-4 pl-9 text-[13px] focus:outline-none"
              />
            </div>

            <div className="bg-surface border-border-light overflow-hidden rounded-2xl border shadow-xs">
              <div className="border-border-light bg-surface-secondary/50 flex flex-wrap items-center gap-2 border-b px-4 py-3">
                <Database size={16} className="text-primary" />
                <span className="text-text-primary text-[13px] font-bold">
                  {t('admin.priorityQueue')}
                </span>
                <span className="text-text-tertiary text-[11px]">
                  ({visibleQueue.length}
                  {queueSearch.trim() && queueBadge !== visibleQueue.length
                    ? ` / ${queueBadge}`
                    : ''}
                  )
                </span>
                <div className="ml-auto flex items-center gap-1.5">
                  <button
                    onClick={recheckQueue}
                    disabled={rechecking || unknownIngredients.length === 0}
                    className="border-border-main text-text-secondary hover:bg-surface-secondary flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors disabled:opacity-40"
                  >
                    <RefreshCw size={12} className={rechecking ? 'animate-spin' : undefined} />
                    {rechecking ? t('admin.queueRechecking') : t('admin.queueRecheck')}
                  </button>
                  <button
                    onClick={() => setShowSkipped((v) => !v)}
                    aria-pressed={showSkipped}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${
                      showSkipped
                        ? 'bg-primary border-primary text-text-on-primary'
                        : 'bg-surface border-border-main text-text-tertiary'
                    }`}
                  >
                    {t('admin.queueShowSkipped')}
                  </button>
                  <button
                    onClick={startVerification}
                    className="bg-primary text-text-on-primary rounded-lg px-2 py-1 text-[11px] font-bold transition-transform active:scale-95"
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
              {unknownIngredients.length > 0 && queueBadge === 0 && (
                <div className="border-border-light bg-primary/5 text-text-secondary border-b px-4 py-2 text-[11px]">
                  {t('admin.queueAllCovered')}
                </div>
              )}
              <div className="divide-border-light divide-y">
                {visibleQueue.length === 0 ? (
                  <div className="text-text-tertiary px-4 py-8 text-center text-[13px]">
                    {queueSearch ? t('admin.queueNoMatches') : t('admin.verificationEmpty')}
                  </div>
                ) : (
                  visibleQueue.map((ing) => {
                    const hint = familyHint(ing.name);
                    return (
                      <div
                        key={ing.name}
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
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-text-primary min-w-0 truncate text-[14px] font-medium">
                                {ing.name}
                              </span>
                              {coveredNames.has(ing.name) && (
                                <span className="bg-primary/10 text-primary shrink-0 rounded-md px-1.5 py-0.5 text-[10px]">
                                  {t('admin.queueCoveredBadge')}
                                </span>
                              )}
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
                              {ing.reason === 'unknown' && (
                                <span className="bg-surface-secondary text-text-tertiary shrink-0 rounded-md px-1.5 py-0.5 text-[10px]">
                                  {t('admin.reasonUnknown')}
                                </span>
                              )}
                            </div>
                            <div className="text-text-tertiary mt-0.5 text-[11px]">
                              {t('admin.occurrences')}:{' '}
                              <span className="text-primary font-bold">{ing.count}</span>
                            </div>
                            {hint && (
                              <div className="text-text-secondary mt-0.5 truncate text-[11px]">
                                {hint}
                              </div>
                            )}
                            {ing.example && (
                              <div className="text-text-tertiary mt-0.5 truncate text-[10px]">
                                INCI: {ing.example}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="flex shrink-0 items-center">
                          <button
                            onClick={() => setPublishList([ing])}
                            aria-label={t('admin.publishToBase')}
                            title={t('admin.publishToBase')}
                            className="text-text-tertiary hover:text-primary hover:bg-primary/10 rounded-lg p-2 transition-colors"
                          >
                            <BookPlus size={16} />
                          </button>
                          <button
                            onClick={() => removeQueueEntry(ing.name)}
                            aria-label={t('admin.queueRemove')}
                            title={t('admin.queueRemove')}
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
                            aria-label={t('admin.searchWeb')}
                            title={t('admin.searchWeb')}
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
              onClick={copyVisibleQueue}
              disabled={visibleQueue.length === 0}
              className="bg-primary disabled:bg-surface-secondary disabled:text-text-tertiary text-text-on-primary w-full rounded-2xl py-4 text-[15px] font-bold shadow-sm transition-transform active:scale-[0.98] disabled:shadow-none"
            >
              {t('admin.exportQueue')}
            </button>
          </div>
        ) : activeTab === 'curation' ? (
          /* Curation Priority Tab (Волна 1) — топ по реальной встречаемости без экспертных данных */
          <div className="space-y-4">
            <div className="bg-primary/5 border-primary/10 flex gap-3 rounded-2xl border p-4">
              <TrendingUp size={20} className="text-primary shrink-0" />
              <p className="text-text-secondary text-[13px] leading-relaxed">
                {t('admin.curationHint')}
              </p>
            </div>

            <div className="bg-surface border-border-light rounded-2xl border p-4 shadow-xs">
              <div className="text-text-tertiary text-[11px] font-medium tracking-wide uppercase">
                {t('admin.curationCoverage')}
              </div>
              <div className="text-text-primary text-[24px] font-bold">
                {curationPriority.frequencyWeightedExpertCoverage}%
              </div>
              {/*
                Это снимок из JSON, а не живые данные: без пометки «обновить»
                в шапке выглядит как актуальное покрытие, и админ принимает
                решения по устаревшему отчёту.
              */}
              <p className="text-text-tertiary mt-1 font-sans text-[10px] leading-relaxed">
                {t('admin.curationSnapshot')}
              </p>
            </div>

            <div className="relative">
              <Search
                size={16}
                className="text-text-tertiary absolute top-1/2 left-3 -translate-y-1/2"
              />
              <input
                type="text"
                value={curationSearch}
                onChange={(e) => setCurationSearch(e.target.value)}
                placeholder={t('admin.curationSearch')}
                className="bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary/50 w-full rounded-xl border py-2.5 pr-4 pl-9 text-[13px] focus:outline-none"
              />
            </div>

            <div className="bg-surface border-border-light overflow-hidden rounded-2xl border shadow-xs">
              <div className="border-border-light bg-surface-secondary/50 flex items-center gap-2 border-b px-4 py-3">
                <Database size={16} className="text-primary" />
                <span className="text-text-primary text-[13px] font-bold">
                  {t('admin.curationTitle')}
                </span>
                <span className="text-text-tertiary text-[11px]">({curationItems.length})</span>
              </div>
              <div className="divide-border-light divide-y">
                {curationItems.map((item) => (
                  <div
                    key={item.name}
                    className="hover:bg-surface-secondary/30 flex items-start justify-between gap-2 p-4 transition-colors"
                  >
                    {/* min-w-0 обязателен: без него truncate у inline-span не
                        работает, и длинные INCI-имена наползают на кнопку. */}
                    <div className="min-w-0 flex-1">
                      <span className="text-text-primary block truncate text-[14px] font-medium">
                        {item.name}
                      </span>
                      <div className="text-text-tertiary mt-0.5 truncate text-[11px]">
                        {t('admin.occurrences')}:{' '}
                        <span className="text-primary font-bold">{item.count}</span>
                        {item.categories?.length ? ` · ${item.categories.join(', ')}` : ''}
                        {` · ${t('admin.weightedPop')}: ${item.weightedPop}`}
                      </div>
                      <div className="text-text-tertiary text-[10px]">
                        {t('admin.evidenceTier')}: {item.evidenceTier}
                      </div>
                    </div>
                    <button
                      onClick={() => setPublishList([{ name: item.name, count: item.count }])}
                      aria-label={t('admin.publishToBase')}
                      title={t('admin.publishToBase')}
                      className="text-text-tertiary hover:text-primary hover:bg-primary/10 shrink-0 rounded-lg p-2 transition-colors"
                    >
                      <BookPlus size={16} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : activeTab === 'products' ? (
          /*
           * Очередь СРЕДСТВ (миграция 013). Фидбек 07.10.2026 был прямо про это:
           * «не может предложить нормальное средство, а пишет, что не нашёл».
           * Пока админ не видит, чего именно искали и не нашли, каталог
           * пополняется вслепую — этот список и есть очередь на наполнение.
           */
          <div className="space-y-4">
            <SourceBanner source="products" rpc="admin_list_product_queue" />
            <div className="bg-primary/5 border-primary/10 flex gap-3 rounded-2xl border p-4">
              <Search size={20} className="text-primary shrink-0" />
              <p className="text-text-secondary text-[13px] leading-relaxed">
                {t('admin.productQueueNote')}
              </p>
            </div>

            {/* Очередь средств выросла до десятков строк: без поиска админ
                листает её глазами и не может проверить, вносил ли уже это
                средство в каталог. */}
            <div className="relative">
              <Search
                size={16}
                className="text-text-tertiary absolute top-1/2 left-3 -translate-y-1/2"
              />
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder={t('admin.productQueueSearch')}
                aria-label={t('admin.productQueueSearch')}
                className="bg-surface border-border-main text-text-primary placeholder:text-text-tertiary focus:border-primary/50 w-full rounded-xl border py-2.5 pr-4 pl-9 text-[13px] focus:outline-none"
              />
            </div>

            <div className="bg-surface border-border-light overflow-hidden rounded-2xl border shadow-xs">
              <div className="border-border-light bg-surface-secondary/50 flex items-center gap-2 border-b px-4 py-3">
                <Database size={16} className="text-primary" />
                <span className="text-text-primary text-[13px] font-bold">
                  {t('admin.productQueueTitle')}
                </span>
                <span className="text-text-tertiary text-[11px]">
                  ({visibleProductQueue.length}
                  {productSearch.trim() && productQueue.length !== visibleProductQueue.length
                    ? ` / ${productQueue.length}`
                    : ''}
                  )
                </span>
              </div>
              <div className="divide-border-light divide-y">
                {visibleProductQueue.length === 0 ? (
                  <div className="text-text-tertiary px-4 py-8 text-center text-[13px]">
                    {sources.products && sources.products !== 'ok'
                      ? t('admin.productQueueUnavailable')
                      : productSearch.trim()
                        ? t('admin.queueNoMatches')
                        : t('admin.productQueueEmpty')}
                  </div>
                ) : (
                  visibleProductQueue.map((item) => (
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
                          aria-label={t('admin.searchWeb')}
                          title={t('admin.searchWeb')}
                          className="text-primary hover:bg-primary/10 rounded-lg p-2 transition-colors"
                        >
                          <ArrowRight size={18} />
                        </button>
                        <button
                          onClick={() => removeProductEntry(item.query)}
                          aria-label={t('admin.productQueueRemove')}
                          title={t('admin.productQueueRemove')}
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
        ) : (
          /*
           * Падения клиента (миграция 015). ErrorBoundary пишет каждую ошибку в
           * public.error_logs с 11.08.2026, но прочитать их было нечем: у
           * таблицы только INSERT-политика. Collector собирал данные в пустоту.
           */
          <div className="space-y-4">
            <SourceBanner source="errors" rpc="admin_list_error_logs" />
            <div className="bg-primary/5 border-primary/10 flex gap-3 rounded-2xl border p-4">
              <Bug size={20} className="text-primary shrink-0" />
              <p className="text-text-secondary text-[13px] leading-relaxed">
                {t('admin.errorsHint')}
              </p>
            </div>

            <div className="bg-surface border-border-light overflow-hidden rounded-2xl border shadow-xs">
              <div className="border-border-light bg-surface-secondary/50 flex items-center gap-2 border-b px-4 py-3">
                <Activity size={16} className="text-primary" />
                <span className="text-text-primary text-[13px] font-bold">
                  {t('admin.errorsTitle')}
                </span>
                <span className="text-text-tertiary text-[11px]">({errorGroups.length})</span>
                {errorGroups.length > 0 && (
                  <button
                    onClick={purgeOldErrors}
                    className="border-border-main text-text-tertiary hover:text-status-danger ml-auto rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors"
                  >
                    {t('admin.errorsPurge')}
                  </button>
                )}
              </div>
              <div className="divide-border-light divide-y">
                {errorGroups.length === 0 ? (
                  <div className="text-text-tertiary px-4 py-8 text-center text-[13px]">
                    {sources.errors && sources.errors !== 'ok'
                      ? t('admin.errorsUnavailable')
                      : t('admin.errorsEmpty')}
                  </div>
                ) : (
                  errorGroups.map((g) => (
                    <div key={g.fingerprint} className="p-4">
                      <div className="text-text-primary text-[13px] leading-snug font-medium">
                        {g.message}
                      </div>
                      <div className="text-text-tertiary mt-1 text-[11px]">
                        {t('admin.errorsSeen', { count: g.occurrences, users: g.distinct_users })}
                        {g.last_seen ? ` · ${formatDate(g.last_seen)}` : ''}
                      </div>
                      {g.sample_url && (
                        <div className="text-text-tertiary mt-0.5 truncate text-[10px]">
                          {g.sample_url}
                        </div>
                      )}
                      {g.sample_stack && (
                        <details className="mt-2">
                          <summary className="text-text-tertiary cursor-pointer text-[11px]">
                            stack
                          </summary>
                          <pre className="bg-surface-secondary text-text-secondary mt-1 max-h-40 overflow-auto rounded-lg p-2 text-[10px] break-all whitespace-pre-wrap">
                            {g.sample_stack}
                          </pre>
                        </details>
                      )}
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
          // FE-04: key по имени — форма каждой записи начинается с чистого
          // состояния (иначе префилл предыдущего ингредиента протекал в следующий).
          key={publishTarget.name}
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

/** Карточка счётчика: значение и, если нужно, честная подпись к нему. */
function StatCard({
  icon,
  label,
  value,
  note,
  id,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  note?: string;
  /** Тестам нужно само число, а не подпись: `id` даёт стабильный testid. */
  id?: string;
}) {
  return (
    <div className="bg-surface border-border-light rounded-2xl border p-4 shadow-xs">
      <div className="mb-2 flex items-center gap-2">
        {icon}
        <span className="text-text-tertiary text-[11px] font-medium tracking-wide uppercase">
          {label}
        </span>
      </div>
      <div
        className="text-text-primary text-[24px] font-bold"
        data-testid={id ? `admin-stat-${id}` : undefined}
      >
        {value}
      </div>
      {note && <div className="text-text-tertiary mt-1 font-sans text-[10px]">{note}</div>}
    </div>
  );
}

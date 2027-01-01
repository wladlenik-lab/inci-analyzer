import { useEffect, useState } from 'react';
import {
  Bug,
  CheckCircle2,
  ChevronRight,
  FlaskConical,
  PackageSearch,
  Send,
  Share2,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { loadProductDb } from '../../services/match/productDb';
import { fetchDaily, fetchTopProducts } from './adminApi';
import { AdminContent } from './AdminContent';
import { SourceBanner, StatCard } from './AdminSharedUi';
import { DailyBars } from './DailyBars';
import type { AdminTab, AdminTranslate, DailyPoint, ServerStats, SourceState } from './adminTypes';

const DAYS = 14;
const TOP_DAYS = 30;

/**
 * Обзор отвечает на два вопроса: «что требует меня прямо сейчас» и «как дела».
 * Поэтому сначала список дел со ссылками, потом числа.
 */
export function AdminOverviewTab({
  stats,
  state,
  refreshKey,
  onOpen,
  t,
}: {
  stats: ServerStats | null;
  state: SourceState;
  /** Меняется при «Обновить»: графики и журнал перечитываются вместе с числами. */
  refreshKey: number;
  onOpen: (tab: AdminTab) => void;
  t: AdminTranslate;
}) {
  const [daily, setDaily] = useState<DailyPoint[]>([]);
  const [top, setTop] = useState<Array<{ key: string; name: string; score: number }>>([]);

  useEffect(() => {
    let alive = true;
    void fetchDaily(DAYS).then((r) => alive && r.state === 'ok' && setDaily(r.data));
    void readTopProducts().then((rows) => alive && setTop(rows));
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  const todo = [
    { tab: 'errors', n: stats?.errors24h, icon: Bug, label: 'admin.todoErrors' },
    {
      tab: 'products',
      n: stats?.productsPending,
      icon: PackageSearch,
      label: 'admin.todoProducts',
    },
    { tab: 'ingredients', n: stats?.queuePending, icon: FlaskConical, label: 'admin.todoQueue' },
  ].filter((item) => (item.n ?? 0) > 0) as Array<{
    tab: AdminTab;
    n: number;
    icon: typeof Bug;
    label: string;
  }>;

  const value = (key: keyof ServerStats) => stats?.[key] ?? null;
  const shortDay = (day: string) => day.slice(8, 10) + '.' + day.slice(5, 7);
  const signups = daily.reduce((acc, p) => acc + p.signups, 0);

  return (
    <div className="space-y-5">
      <SourceBanner source="stats" rpc="admin_dashboard_stats" sources={{ stats: state }} t={t} />

      {stats && (
        <section aria-label={t('admin.todoTitle')}>
          <h2 className="text-text-primary mb-2 text-[15px] font-bold">{t('admin.todoTitle')}</h2>
          {todo.length === 0 ? (
            <p className="bg-status-good-light text-status-good flex items-center gap-2 rounded-2xl px-4 py-3 text-[14px] font-medium">
              <CheckCircle2 size={18} /> {t('admin.todoEmpty')}
            </p>
          ) : (
            <ul className="bg-surface border-border-light divide-border-light divide-y overflow-hidden rounded-2xl border">
              {todo.map(({ tab, n, icon: Icon, label }) => (
                <li key={tab}>
                  <button
                    type="button"
                    onClick={() => onOpen(tab)}
                    className="hover:bg-surface-secondary/40 flex min-h-13 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors"
                  >
                    <Icon size={18} className="text-text-tertiary shrink-0" />
                    <span className="text-text-primary min-w-0 flex-1 text-[14px]">{t(label)}</span>
                    <span className="text-text-primary text-[15px] font-bold tabular-nums">
                      {n}
                    </span>
                    <ChevronRight size={16} className="text-text-tertiary shrink-0" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        <StatCard
          id="users"
          icon={<Users size={14} />}
          label={t('admin.users')}
          value={value('totalUsers')}
          note={
            value('newUsers7d') === null
              ? undefined
              : t('admin.newUsers7d', { count: value('newUsers7d') })
          }
          onClick={() => onOpen('users')}
        />
        <StatCard
          id="active7d"
          icon={<Send size={14} />}
          label={t('admin.statsActive')}
          value={value('activeUsers7d')}
          note={
            value('telegramUsers') === null
              ? undefined
              : t('admin.statsFromTelegram', { count: value('telegramUsers') })
          }
        />
        <StatCard
          id="shared7d"
          icon={<Share2 size={14} />}
          label={t('admin.statsShared7d')}
          value={value('shared7d')}
        />
        <StatCard
          id="admins"
          icon={<ShieldCheck size={14} />}
          label={t('admin.statsAdmins')}
          value={value('admins')}
        />
      </section>

      <AdminContent refreshKey={refreshKey} onOpen={onOpen} t={t} />

      <section className="grid items-start gap-2.5 lg:grid-cols-2">
        {daily.length > 0 && (
          <DailyBars
            title={t('admin.chartSignups', { days: DAYS })}
            total={`+${signups}`}
            points={daily.map((p) => ({ day: p.day, value: p.signups }))}
            formatDay={shortDay}
          />
        )}
        {top.length > 0 && (
          <div className="bg-surface border-border-light rounded-2xl border p-4">
            <h2 className="text-text-secondary text-[13px] font-semibold">
              {t('admin.topProducts', { days: TOP_DAYS })}
            </h2>
            <ol className="mt-3 space-y-2.5">
              {top.map((p) => (
                <li key={p.key}>
                  <span className="text-text-primary block truncate text-[13px]">{p.name}</span>
                  <span className="bg-surface-secondary mt-1 block h-1.5 rounded-full">
                    <span
                      className="bg-primary block h-full rounded-full"
                      style={{ width: `${Math.max(3, p.score * 100)}%` }}
                    />
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
    </div>
  );
}

/** Топ отклика с названиями: в базе лежат только обезличенные ключи карточек. */
async function readTopProducts() {
  const result = await fetchTopProducts(TOP_DAYS);
  if (result.state !== 'ok' || result.data.length === 0) return [];
  const db = await loadProductDb().catch(() => null);
  const names = new Map(db?.products.map((p) => [p.i.toLowerCase(), `${p.b} — ${p.n}`]));
  return result.data.slice(0, 7).map((p) => ({
    key: p.productKey,
    name: names.get(p.productKey) ?? p.productKey,
    score: p.score,
  }));
}

import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Users,
  Crown,
  BarChart3,
  Database,
  UserPlus,
  Activity,
  ExternalLink,
  AlertCircle,
  RefreshCw,
  Droplet,
} from 'lucide-react';
import clsx from 'clsx';
import { getSystemStats } from '../services/adminApi';
import type { SystemStats, AuditLogEntry, TimeseriesPoint } from '../types';

// ── Helpers ───────────────────────────────────────────────────────────────────

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function actionBadgeClass(action: string) {
  if (action.includes('grant') || action.includes('unblock')) return 'bg-green-100 text-green-700';
  if (action.includes('revoke') || action.includes('block')) return 'bg-red-100 text-red-700';
  return 'bg-gray-100 text-gray-700';
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatCard({
  icon,
  label,
  value,
  sub,
  colorClass = 'text-blue-600',
  bgClass = 'bg-blue-50',
}: {
  icon: React.ReactNode;
  label: string;
  value: string | number;
  sub?: string;
  colorClass?: string;
  bgClass?: string;
}) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 flex items-center gap-4">
      <div className={clsx('p-3 rounded-xl', bgClass)}>
        <span className={colorClass}>{icon}</span>
      </div>
      <div>
        <p className="text-sm text-gray-500">{label}</p>
        <p className="text-2xl font-bold text-gray-900">{value}</p>
        {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
      </div>
    </div>
  );
}

// ── Charts ────────────────────────────────────────────────────────────────────

/**
 * Tiny dependency-free sparkline.
 *
 * We deliberately avoid pulling a chart library — the dashboard only
 * needs one shape (a 30-day bucketed count) so a stateless SVG with a
 * `polyline` is plenty.  The series is normalised so the highest bucket
 * touches the top of the viewport and zeroed series degrade gracefully
 * to a flat baseline.
 */
function Sparkline({
  series,
  colorClass,
  ariaLabel,
}: {
  series: TimeseriesPoint[];
  colorClass: string;
  ariaLabel: string;
}) {
  const W = 320;
  const H = 60;
  const PAD = 2;

  if (series.length === 0) {
    return <div className="h-[60px] text-xs text-gray-400 flex items-center justify-center">No data.</div>;
  }

  const max = Math.max(...series.map((p) => p.count), 1);
  const stepX = (W - PAD * 2) / Math.max(series.length - 1, 1);

  const points = series
    .map((p, i) => {
      const x = PAD + i * stepX;
      const y = H - PAD - (p.count / max) * (H - PAD * 2);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  // Last bucket is highlighted as a small dot so the user can read "today".
  const last = series[series.length - 1];
  const lastX = PAD + (series.length - 1) * stepX;
  const lastY = H - PAD - (last.count / max) * (H - PAD * 2);

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={ariaLabel}
      className="w-full h-[60px]"
      preserveAspectRatio="none"
    >
      <polyline
        points={points}
        fill="none"
        strokeWidth={1.5}
        className={colorClass}
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={lastX} cy={lastY} r={2.5} className={colorClass} fill="currentColor" />
    </svg>
  );
}

/**
 * Horizontal bar list for the skin-type distribution.  Each row is a
 * skin type with a percentage-width fill so the user can read both the
 * absolute count and the relative share at a glance.
 */
function SkinTypeBars({ distribution }: { distribution: Record<string, number> }) {
  const entries = Object.entries(distribution).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((s, [, n]) => s + n, 0);

  if (total === 0) {
    return (
      <p className="text-sm text-gray-400 py-4 text-center">
        No profiles with skin type recorded yet.
      </p>
    );
  }

  const COLOR: Record<string, string> = {
    oily: 'bg-amber-500',
    dry: 'bg-rose-400',
    combination: 'bg-violet-500',
    normal: 'bg-emerald-500',
    sensitive: 'bg-pink-500',
    unknown: 'bg-gray-300',
  };

  return (
    <ul className="space-y-2">
      {entries.map(([key, count]) => {
        const pct = total ? (count / total) * 100 : 0;
        return (
          <li key={key} className="text-sm">
            <div className="flex items-center justify-between mb-1">
              <span className="capitalize text-gray-700">{key.replace('_', ' ')}</span>
              <span className="text-xs text-gray-500 tabular-nums">
                {count.toLocaleString()} <span className="text-gray-400">({pct.toFixed(1)}%)</span>
              </span>
            </div>
            <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div
                className={clsx('h-full rounded-full', COLOR[key] ?? 'bg-blue-400')}
                style={{ width: `${pct.toFixed(1)}%` }}
              />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

function ActivityCard({
  title,
  icon,
  today,
  week,
}: {
  title: string;
  icon: React.ReactNode;
  today: number;
  week: number;
}) {
  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
      <div className="flex items-center gap-2 mb-4">
        <span className="text-gray-500">{icon}</span>
        <h3 className="font-semibold text-gray-800">{title}</h3>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="text-center p-3 bg-gray-50 rounded-lg">
          <p className="text-2xl font-bold text-gray-900">{today}</p>
          <p className="text-xs text-gray-500 mt-1">Today</p>
        </div>
        <div className="text-center p-3 bg-gray-50 rounded-lg">
          <p className="text-2xl font-bold text-gray-900">{week}</p>
          <p className="text-xs text-gray-500 mt-1">This week</p>
        </div>
      </div>
    </div>
  );
}

interface ExternalTool {
  name: string;
  url: string;
  description: string;
  color: string;
}

const EXTERNAL_TOOLS: ExternalTool[] = [
  { name: 'Grafana', url: 'http://127.0.0.1:3000', description: 'Metrics & dashboards', color: 'text-orange-600 bg-orange-50' },
  { name: 'pgAdmin', url: 'http://127.0.0.1:5050', description: 'PostgreSQL management', color: 'text-blue-600 bg-blue-50' },
  { name: 'Prometheus', url: 'http://127.0.0.1:9090', description: 'Metrics collection', color: 'text-red-600 bg-red-50' },
  { name: 'Redis Commander', url: 'http://127.0.0.1:8081', description: 'Redis GUI', color: 'text-green-600 bg-green-50' },
];

// ── Audit log mini-table ───────────────────────────────────────────────────────

function RecentAuditTable({ logs }: { logs: AuditLogEntry[] }) {
  if (logs.length === 0) {
    return <p className="text-sm text-gray-400 py-4 text-center">No recent audit events.</p>;
  }
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="border-b border-gray-100">
          <th className="text-left py-2 text-xs font-medium text-gray-500 uppercase tracking-wide">Action</th>
          <th className="text-left py-2 text-xs font-medium text-gray-500 uppercase tracking-wide">User</th>
          <th className="text-left py-2 text-xs font-medium text-gray-500 uppercase tracking-wide">IP</th>
          <th className="text-left py-2 text-xs font-medium text-gray-500 uppercase tracking-wide">Time</th>
        </tr>
      </thead>
      <tbody>
        {logs.map((log) => (
          <tr key={log.id} className="border-b border-gray-50 hover:bg-gray-50">
            <td className="py-2.5">
              <span className={clsx('px-2 py-0.5 rounded-full text-xs font-medium', actionBadgeClass(log.action))}>
                {log.action}
              </span>
            </td>
            <td className="py-2.5 text-gray-600">
              {log.target_user_id ? (
                <Link to={`/users/${log.target_user_id}`} className="text-blue-600 hover:underline">
                  #{log.target_user_id}
                </Link>
              ) : (
                <span className="text-gray-400">—</span>
              )}
            </td>
            <td className="py-2.5 text-gray-500 font-mono text-xs">{log.ip_address ?? '—'}</td>
            <td className="py-2.5 text-gray-500">{fmtDate(log.created_at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// ── Main Dashboard component ──────────────────────────────────────────────────

export default function Dashboard() {
  const { data, isLoading, isError, error, dataUpdatedAt, refetch } = useQuery<SystemStats, Error>({
    queryKey: ['stats'],
    queryFn: getSystemStats,
    refetchInterval: 30_000,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="spinner text-blue-600" />
        <span className="ml-3 text-gray-500">Loading dashboard…</span>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700">
        <AlertCircle size={20} />
        <span>{error?.message ?? 'Failed to load dashboard stats.'}</span>
      </div>
    );
  }

  const lastUpdated = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : null;

  return (
    <div className="space-y-6">
      {/* Page header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
          <p className="text-sm text-gray-500 mt-0.5">System overview – refreshes every 30 seconds</p>
        </div>
        <button
          onClick={() => void refetch()}
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 transition-colors"
        >
          <RefreshCw size={15} />
          {lastUpdated && <span className="text-xs">Updated {lastUpdated}</span>}
        </button>
      </div>

      {/* Stat cards row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          icon={<Users size={20} />}
          label="Total Users"
          value={data.users.total.toLocaleString()}
          sub={`${data.users.active_today} active today`}
          colorClass="text-blue-600"
          bgClass="bg-blue-50"
        />
        <StatCard
          icon={<Crown size={20} />}
          label="Premium Users"
          value={data.users.premium.toLocaleString()}
          sub={`${(data.users.premium_rate * 100).toFixed(1)}% of total`}
          colorClass="text-yellow-600"
          bgClass="bg-yellow-50"
        />
        <StatCard
          icon={<BarChart3 size={20} />}
          label="Analyses Today"
          value={data.analyses.today.toLocaleString()}
          sub={`${data.analyses.this_week.toLocaleString()} this week`}
          colorClass="text-purple-600"
          bgClass="bg-purple-50"
        />
        <StatCard
          icon={<Database size={20} />}
          label="Redis Memory"
          value={
            data.system.redis_memory_mb !== null
              ? `${data.system.redis_memory_mb.toFixed(1)} MB`
              : 'N/A'
          }
          sub="Current usage"
          colorClass="text-green-600"
          bgClass="bg-green-50"
        />
      </div>

      {/* Activity row */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ActivityCard
          title="New Users"
          icon={<UserPlus size={18} />}
          today={data.users.new_today}
          week={data.users.new_this_week}
        />
        <ActivityCard
          title="Analyses"
          icon={<Activity size={18} />}
          today={data.analyses.today}
          week={data.analyses.this_week}
        />
      </div>

      {/* Trends — last N days */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5 lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-800">
              Trends
              <span className="ml-2 text-xs font-normal text-gray-400">
                last {data.timeseries.days} days
              </span>
            </h2>
          </div>
          <div>
            <div className="flex items-center gap-2 text-sm text-gray-600 mb-1">
              <Activity size={14} className="text-purple-500" />
              <span>Analyses per day</span>
            </div>
            <Sparkline
              series={data.timeseries.analyses}
              colorClass="text-purple-500"
              ariaLabel={`Analyses per day, last ${data.timeseries.days} days`}
            />
          </div>
          <div>
            <div className="flex items-center gap-2 text-sm text-gray-600 mb-1">
              <UserPlus size={14} className="text-blue-500" />
              <span>Sign-ups per day</span>
            </div>
            <Sparkline
              series={data.timeseries.signups}
              colorClass="text-blue-500"
              ariaLabel={`Sign-ups per day, last ${data.timeseries.days} days`}
            />
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
          <div className="flex items-center gap-2 mb-4">
            <Droplet size={16} className="text-gray-500" />
            <h2 className="font-semibold text-gray-800">Skin types</h2>
          </div>
          <SkinTypeBars distribution={data.skin_type_distribution} />
        </div>
      </div>

      {/* Recent Audit Log */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-800">Recent Audit Events</h2>
          <Link to="/audit" className="text-sm text-blue-600 hover:text-blue-700 font-medium">
            View all →
          </Link>
        </div>
        <RecentAuditTable logs={data.recent_audit_logs.slice(0, 5)} />
      </div>

      {/* External tools */}
      <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-5">
        <h2 className="font-semibold text-gray-800 mb-4">External Tools</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {EXTERNAL_TOOLS.map((tool) => (
            <a
              key={tool.name}
              href={tool.url}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-between p-3 rounded-lg border border-gray-200 hover:border-gray-300 hover:shadow-sm transition group"
            >
              <div>
                <p className={clsx('text-sm font-medium px-2 py-0.5 rounded-full inline-block mb-1', tool.color)}>
                  {tool.name}
                </p>
                <p className="text-xs text-gray-500">{tool.description}</p>
              </div>
              <ExternalLink size={14} className="text-gray-400 group-hover:text-gray-600 shrink-0 ml-2" />
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}

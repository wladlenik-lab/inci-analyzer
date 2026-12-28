import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, Copy, Search, Shield } from 'lucide-react';
import { isTelegramServiceEmail } from '../../services/telegram';
import { searchUsers } from './adminApi';
import { FilterChips, SearchField, SourceBanner } from './AdminSharedUi';
import type { AdminTranslate, AdminUser, SourceState, UserFilter } from './adminTypes';

const FILTERS: UserFilter[] = ['all', 'telegram', 'email', 'admin'];
/** Как назвать человека: служебный адрес Telegram ничего не говорит. */
export function userTitle(user: Pick<AdminUser, 'email' | 'firstName' | 'telegramId' | 'id'>) {
  const email = isTelegramServiceEmail(user.email) ? '' : user.email;
  return user.firstName || email || (user.telegramId ? `Telegram ${user.telegramId}` : user.id);
}

export function AdminUsersTab({
  refreshKey,
  t,
  formatDate,
  addToast,
}: {
  /** Меняется при «Обновить»: список перечитывается, набранный поиск остаётся. */
  refreshKey: number;
  t: AdminTranslate;
  formatDate: (iso: string) => string;
  addToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<UserFilter>('all');
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [state, setState] = useState<SourceState | 'loading'>('loading');
  const [openId, setOpenId] = useState<string | null>(null);
  /** Ответ на старый запрос не должен затирать результат нового. */
  const requestId = useRef(0);

  const load = useCallback(
    async (offset: number) => {
      const id = ++requestId.current;
      setState('loading');
      const result = await searchUsers(query.trim(), filter, offset);
      if (id !== requestId.current) return;
      setState(result.state);
      if (result.state !== 'ok') return;
      setUsers((prev) => (offset === 0 ? result.data.rows : [...prev, ...result.data.rows]));
      setTotal((prev) => (offset > 0 && result.data.rows.length === 0 ? prev : result.data.total));
    },
    [query, filter],
  );

  useEffect(() => {
    const timer = setTimeout(() => void load(0), query ? 300 : 0);
    return () => clearTimeout(timer);
  }, [load, query, refreshKey]);

  const copyId = (id: string) =>
    navigator.clipboard
      .writeText(id)
      .then(() => addToast(t('admin.idCopied'), 'success'))
      .catch(() => addToast(t('admin.queueCopyFailed'), 'error'));

  return (
    <div className="space-y-3">
      <SourceBanner
        source="users"
        rpc="admin_search_users"
        sources={{ users: state === 'loading' ? 'ok' : state }}
        t={t}
      />
      <SearchField
        value={query}
        onChange={setQuery}
        label={t('admin.searchPlaceholder')}
        testId="admin-user-search"
      />
      <FilterChips
        options={FILTERS.map((id) => ({ id, label: t(`admin.filter_${id}`) }))}
        value={filter}
        onChange={setFilter}
      />

      <p className="text-text-tertiary px-1 font-sans text-[12px]" aria-live="polite">
        {state === 'loading' && users.length === 0
          ? t('admin.loadingList')
          : t('admin.shownOf', { shown: users.length, total })}
      </p>

      <ul
        className={`bg-surface border-border-light divide-border-light divide-y overflow-hidden rounded-2xl border transition-opacity ${
          state === 'loading' ? 'opacity-60' : ''
        }`}
      >
        {users.length === 0 && state === 'ok' && (
          <li className="text-text-tertiary px-4 py-10 text-center text-[13px]">
            <Search size={20} className="mx-auto mb-2 opacity-60" />
            {t('admin.noUsersFound')}
          </li>
        )}
        {users.map((user) => {
          const open = openId === user.id;
          const title = userTitle(user);
          return (
            <li key={user.id} data-testid="admin-user-row">
              <button
                type="button"
                onClick={() => setOpenId(open ? null : user.id)}
                aria-expanded={open}
                className="hover:bg-surface-secondary/40 flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left transition-colors"
              >
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5">
                    <span className="text-text-primary truncate text-[14px] font-semibold">
                      {title}
                    </span>
                    {user.isAdmin && (
                      <Shield size={13} className="text-primary shrink-0" aria-label="admin" />
                    )}
                  </span>
                  <span className="text-text-tertiary block truncate text-[12px]">
                    {user.telegramId
                      ? `Telegram ${user.telegramId}`
                      : user.email !== title
                        ? user.email
                        : t('admin.joined', { date: formatDate(user.createdAt) })}
                  </span>
                </span>
                <ChevronDown
                  size={16}
                  className={`text-text-tertiary shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
                />
              </button>

              {open && (
                <div className="bg-surface-subtle border-border-light space-y-3 border-t px-4 py-3">
                  <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[12px]">
                    <Fact label={t('admin.factJoined')} value={formatDate(user.createdAt)} />
                    {user.updatedAt && (
                      <Fact label={t('admin.factActive')} value={formatDate(user.updatedAt)} />
                    )}
                  </dl>
                  <button
                    type="button"
                    onClick={() => void copyId(user.id)}
                    className="text-text-tertiary hover:text-text-primary flex min-h-9 items-center gap-1.5 font-mono text-[11px] break-all"
                  >
                    <Copy size={12} className="shrink-0" /> {user.id}
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {users.length < total && (
        <button
          type="button"
          disabled={state === 'loading'}
          onClick={() => void load(users.length)}
          className="border-border-main text-text-secondary hover:bg-surface-secondary min-h-11 w-full rounded-2xl border text-[13px] font-semibold transition-colors disabled:opacity-50"
        >
          {t('admin.showMore')}
        </button>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-text-tertiary">{label}</dt>
      <dd className="text-text-primary font-medium">{value}</dd>
    </>
  );
}

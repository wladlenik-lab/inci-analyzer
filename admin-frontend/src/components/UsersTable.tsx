import { useState, useEffect, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  AlertCircle,
  Users,
  Crown,
  XCircle,
  X,
  Filter,
} from "lucide-react";
import clsx from "clsx";
import {
  getUsers,
  setPremium,
  bulkUserAction,
  type BulkUserAction,
  type BulkUserActionResult,
} from "../services/adminApi";
import type { AdminUser, PaginatedUsers } from "../types";

const PER_PAGE = 20;

type SortField = "email" | "created_at" | "is_premium";
type SortDir = "asc" | "desc";

const SKIN_TYPES = [
  "oily",
  "dry",
  "combination",
  "normal",
  "sensitive",
] as const;
const AUTH_PROVIDERS = ["email", "google", "apple", "telegram"] as const;

const BULK_ACTION_LABEL: Record<BulkUserAction, string> = {
  premium_grant: "Grant Premium",
  premium_revoke: "Revoke Premium",
  block: "Block",
  unblock: "Unblock",
};

function fmtDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function PremiumBadge({ value }: { value: boolean }) {
  return (
    <span
      className={clsx(
        "px-2 py-0.5 rounded-full text-xs font-medium",
        value ? "bg-yellow-100 text-yellow-700" : "bg-gray-100 text-gray-500",
      )}
    >
      {value ? "Premium" : "Free"}
    </span>
  );
}

function BlockedBadge({ value }: { value: boolean }) {
  if (!value) return null;
  return (
    <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
      Blocked
    </span>
  );
}

function ProviderBadge({ provider }: { provider: string }) {
  const colors: Record<string, string> = {
    google: "bg-blue-100 text-blue-700",
    apple: "bg-gray-100 text-gray-700",
    email: "bg-purple-100 text-purple-700",
  };
  return (
    <span
      className={clsx(
        "px-2 py-0.5 rounded-full text-xs font-medium capitalize",
        colors[provider.toLowerCase()] ?? "bg-gray-100 text-gray-600",
      )}
    >
      {provider}
    </span>
  );
}

function SortIcon({
  field,
  current,
  dir,
}: {
  field: SortField;
  current: SortField | null;
  dir: SortDir;
}) {
  if (current !== field)
    return <ChevronsUpDown size={14} className="text-gray-300" />;
  return dir === "asc" ? (
    <ChevronUp size={14} className="text-blue-500" />
  ) : (
    <ChevronDown size={14} className="text-blue-500" />
  );
}

/**
 * Modal that captures a justification before a bulk admin action runs.
 *
 * Centralised here so all four bulk actions share identical UX —
 * required reason, cancel-on-outside-click, disabled submit until the
 * reason is non-empty.  The modal is uncontrolled w.r.t. the action;
 * the caller decides which action it confirms.
 */
function BulkConfirmModal({
  action,
  count,
  onCancel,
  onConfirm,
  pending,
}: {
  action: BulkUserAction;
  count: number;
  onCancel: () => void;
  onConfirm: (reason: string, duration?: number) => void;
  pending: boolean;
}) {
  const [reason, setReason] = useState("");
  const [duration, setDuration] = useState(30);
  const isPremiumGrant = action === "premium_grant";
  const danger = action === "block" || action === "premium_revoke";

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-lg max-w-md w-full p-5 space-y-4">
        <div className="flex items-start justify-between">
          <h3 className="text-lg font-semibold text-gray-900">
            {BULK_ACTION_LABEL[action]} — {count} user{count === 1 ? "" : "s"}
          </h3>
          <button
            onClick={onCancel}
            className="text-gray-400 hover:text-gray-600"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-sm text-gray-600">
          The reason is recorded in the audit log alongside every affected
          user.
        </p>

        <label className="block">
          <span className="text-xs font-medium text-gray-600">Reason *</span>
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            autoFocus
            placeholder="Why is this action being taken?"
            className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </label>

        {isPremiumGrant && (
          <label className="block">
            <span className="text-xs font-medium text-gray-600">
              Duration (days)
            </span>
            <input
              type="number"
              min={1}
              max={365}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value) || 30)}
              className="mt-1 w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </label>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            onClick={onCancel}
            disabled={pending}
            className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={() =>
              onConfirm(reason.trim(), isPremiumGrant ? duration : undefined)
            }
            disabled={!reason.trim() || pending}
            className={clsx(
              "px-3 py-1.5 text-sm rounded-lg text-white font-medium disabled:opacity-50",
              danger
                ? "bg-red-600 hover:bg-red-700"
                : "bg-blue-600 hover:bg-blue-700",
            )}
          >
            {pending ? "Working…" : "Confirm"}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function UsersTable() {
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [premiumOnly, setPremiumOnly] = useState(false);
  const [blockedOnly, setBlockedOnly] = useState(false);
  // PR-M filters
  const [skinType, setSkinType] = useState<string>("");
  const [authProvider, setAuthProvider] = useState<string>("");
  const [createdAfter, setCreatedAfter] = useState<string>("");
  const [createdBefore, setCreatedBefore] = useState<string>("");

  const [page, setPage] = useState(1);
  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");

  // PR-M selection + bulk action state
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [pendingBulk, setPendingBulk] = useState<BulkUserAction | null>(null);
  const [lastBulkResult, setLastBulkResult] =
    useState<BulkUserActionResult | null>(null);

  // Debounce search input 300ms
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  // Reset page when filters change
  useEffect(() => {
    setPage(1);
  }, [
    premiumOnly,
    blockedOnly,
    skinType,
    authProvider,
    createdAfter,
    createdBefore,
  ]);

  const sortBy = sortField
    ? `${sortDir === "desc" ? "-" : ""}${sortField}`
    : undefined;

  const queryClient = useQueryClient();

  const grantPremiumMutation = useMutation({
    mutationFn: (userId: number) => setPremium(userId, "grant", 30, "Granted from Users list"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });

  const revokePremiumMutation = useMutation({
    mutationFn: (userId: number) => setPremium(userId, "revoke", undefined, "Revoked from Users list"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });

  const bulkMutation = useMutation({
    mutationFn: ({
      action,
      ids,
      reason,
      duration,
    }: {
      action: BulkUserAction;
      ids: number[];
      reason: string;
      duration?: number;
    }) => bulkUserAction(action, ids, reason, duration),
    onSuccess: (result) => {
      setLastBulkResult(result);
      setSelectedIds(new Set());
      setPendingBulk(null);
      queryClient.invalidateQueries({ queryKey: ["users"] });
    },
  });

  const { data, isLoading, isError, error } = useQuery<PaginatedUsers, Error>({
    queryKey: [
      "users",
      page,
      debouncedSearch,
      premiumOnly,
      blockedOnly,
      skinType,
      authProvider,
      createdAfter,
      createdBefore,
      sortBy,
    ],
    queryFn: () =>
      getUsers({
        page,
        per_page: PER_PAGE,
        search: debouncedSearch || undefined,
        premium_only: premiumOnly || undefined,
        blocked_only: blockedOnly || undefined,
        skin_type: skinType || undefined,
        auth_provider: authProvider || undefined,
        // ``<input type="date">`` returns ``YYYY-MM-DD``; the backend
        // accepts ISO strings and treats them as UTC when naive.
        created_after: createdAfter ? `${createdAfter}T00:00:00Z` : undefined,
        created_before: createdBefore ? `${createdBefore}T00:00:00Z` : undefined,
        sort_by: sortBy,
      }),
  });

  const handleSort = useCallback(
    (field: SortField) => {
      if (sortField === field) {
        setSortDir((d) => (d === "asc" ? "desc" : "asc"));
      } else {
        setSortField(field);
        setSortDir("asc");
      }
      setPage(1);
    },
    [sortField],
  );

  const totalPages = data ? Math.ceil(data.total / PER_PAGE) : 1;

  // Helpers for the row-selection UI ----------------------------------------
  const pageIds = useMemo(
    () => (data?.users ?? []).map((u) => u.id),
    [data],
  );
  const allOnPageSelected =
    pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));

  const toggleAllOnPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        for (const id of pageIds) next.delete(id);
      } else {
        for (const id of pageIds) next.add(id);
      }
      return next;
    });
  };

  const toggleOne = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const filtersActive = Boolean(
    debouncedSearch ||
      premiumOnly ||
      blockedOnly ||
      skinType ||
      authProvider ||
      createdAfter ||
      createdBefore,
  );

  const clearFilters = () => {
    setSearch("");
    setPremiumOnly(false);
    setBlockedOnly(false);
    setSkinType("");
    setAuthProvider("");
    setCreatedAfter("");
    setCreatedBefore("");
  };

  const thClass =
    "px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide select-none";
  const sortableTh = clsx(
    thClass,
    "cursor-pointer hover:bg-gray-100 transition-colors",
  );
  const filterSelectClass =
    "px-2 py-1.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent";

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Users</h1>
        <p className="text-sm text-gray-500 mt-0.5">
          {data ? `${data.total.toLocaleString()} total users` : "Loading…"}
        </p>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 bg-white rounded-xl border border-gray-200 shadow-sm p-4">
        {/* Search */}
        <div className="relative flex-1 min-w-52">
          <Search
            size={15}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by email…"
            className="w-full pl-8 pr-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        {/* Filters */}
        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={premiumOnly}
            onChange={(e) => setPremiumOnly(e.target.checked)}
            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          Premium only
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={blockedOnly}
            onChange={(e) => setBlockedOnly(e.target.checked)}
            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          Blocked only
        </label>

        <select
          value={skinType}
          onChange={(e) => setSkinType(e.target.value)}
          className={filterSelectClass}
          aria-label="Skin type filter"
        >
          <option value="">All skin types</option>
          {SKIN_TYPES.map((t) => (
            <option key={t} value={t} className="capitalize">
              {t}
            </option>
          ))}
        </select>

        <select
          value={authProvider}
          onChange={(e) => setAuthProvider(e.target.value)}
          className={filterSelectClass}
          aria-label="Auth provider filter"
        >
          <option value="">All providers</option>
          {AUTH_PROVIDERS.map((p) => (
            <option key={p} value={p} className="capitalize">
              {p}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-1.5 text-sm text-gray-600">
          <Filter size={14} className="text-gray-400" />
          <input
            type="date"
            value={createdAfter}
            onChange={(e) => setCreatedAfter(e.target.value)}
            className={filterSelectClass}
            aria-label="Created after"
          />
          <span className="text-gray-400">–</span>
          <input
            type="date"
            value={createdBefore}
            onChange={(e) => setCreatedBefore(e.target.value)}
            className={filterSelectClass}
            aria-label="Created before"
          />
        </div>

        {filtersActive && (
          <button
            onClick={clearFilters}
            className="text-xs text-gray-500 hover:text-gray-800 underline"
          >
            Clear filters
          </button>
        )}
      </div>

      {/* Bulk-action bar (PR-M) */}
      {selectedIds.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 bg-blue-50 border border-blue-200 rounded-xl p-3">
          <span className="text-sm text-blue-900">
            {selectedIds.size} selected
          </span>
          <button
            onClick={() => setPendingBulk("premium_grant")}
            className="px-2.5 py-1 bg-yellow-100 hover:bg-yellow-200 text-yellow-800 rounded-md text-xs font-medium"
          >
            Grant premium
          </button>
          <button
            onClick={() => setPendingBulk("premium_revoke")}
            className="px-2.5 py-1 bg-yellow-50 hover:bg-yellow-100 text-yellow-700 rounded-md text-xs font-medium"
          >
            Revoke premium
          </button>
          <button
            onClick={() => setPendingBulk("block")}
            className="px-2.5 py-1 bg-red-100 hover:bg-red-200 text-red-800 rounded-md text-xs font-medium"
          >
            Block
          </button>
          <button
            onClick={() => setPendingBulk("unblock")}
            className="px-2.5 py-1 bg-green-100 hover:bg-green-200 text-green-800 rounded-md text-xs font-medium"
          >
            Unblock
          </button>
          <button
            onClick={() => setSelectedIds(new Set())}
            className="ml-auto text-xs text-blue-900/70 hover:text-blue-900 underline"
          >
            Clear selection
          </button>
        </div>
      )}

      {/* Last bulk-action summary banner */}
      {lastBulkResult && (
        <div className="flex items-start justify-between gap-3 bg-gray-50 border border-gray-200 rounded-xl p-3 text-sm text-gray-700">
          <div>
            <span className="font-medium">
              {BULK_ACTION_LABEL[lastBulkResult.action]}:
            </span>{" "}
            {lastBulkResult.succeeded_count} succeeded
            {lastBulkResult.skipped_count > 0 && (
              <span>, {lastBulkResult.skipped_count} skipped</span>
            )}
            {lastBulkResult.not_found_count > 0 && (
              <span>, {lastBulkResult.not_found_count} not found</span>
            )}{" "}
            <span className="text-gray-500">
              ({lastBulkResult.requested} requested)
            </span>
          </div>
          <button
            onClick={() => setLastBulkResult(null)}
            className="text-gray-400 hover:text-gray-600"
            aria-label="Dismiss"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center h-48">
            <div className="spinner text-blue-600" />
            <span className="ml-3 text-gray-500">Loading users…</span>
          </div>
        ) : isError ? (
          <div className="flex items-center gap-3 p-6 text-red-700">
            <AlertCircle size={18} />
            <span>{error?.message ?? "Failed to load users."}</span>
          </div>
        ) : !data || data.users.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-400">
            <Users size={36} className="mb-2 opacity-50" />
            <p className="text-sm">No users found.</p>
            {filtersActive && (
              <p className="text-xs mt-1">
                Try adjusting your search or filters.
              </p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className={thClass} style={{ width: 32 }}>
                    <input
                      type="checkbox"
                      checked={allOnPageSelected}
                      onChange={toggleAllOnPage}
                      className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      aria-label="Select all on page"
                    />
                  </th>
                  <th className={thClass}>ID</th>
                  <th
                    className={sortableTh}
                    onClick={() => handleSort("email")}
                  >
                    <div className="flex items-center gap-1">
                      Email
                      <SortIcon
                        field="email"
                        current={sortField}
                        dir={sortDir}
                      />
                    </div>
                  </th>
                  <th className={thClass}>Provider</th>
                  <th
                    className={sortableTh}
                    onClick={() => handleSort("is_premium")}
                  >
                    <div className="flex items-center gap-1">
                      Plan
                      <SortIcon
                        field="is_premium"
                        current={sortField}
                        dir={sortDir}
                      />
                    </div>
                  </th>
                  <th className={thClass}>Status</th>
                  <th
                    className={sortableTh}
                    onClick={() => handleSort("created_at")}
                  >
                    <div className="flex items-center gap-1">
                      Created
                      <SortIcon
                        field="created_at"
                        current={sortField}
                        dir={sortDir}
                      />
                    </div>
                  </th>
                  <th className={thClass}>Last Active</th>
                  <th className={thClass}>Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.users.map((user: AdminUser) => {
                  const isSelected = selectedIds.has(user.id);
                  return (
                  <tr
                    key={user.id}
                    onClick={() => navigate(`/users/${user.id}`)}
                    className={clsx(
                      "cursor-pointer transition-colors",
                      isSelected ? "bg-blue-50" : "hover:bg-blue-50",
                    )}
                  >
                    <td
                      className="px-4 py-3"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleOne(user.id)}
                        className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        aria-label={`Select user ${user.id}`}
                      />
                    </td>
                    <td className="px-4 py-3 text-gray-400 font-mono text-xs">
                      {user.id}
                    </td>
                    <td className="px-4 py-3 font-medium text-gray-900 max-w-xs truncate">
                      {user.email}
                    </td>
                    <td className="px-4 py-3">
                      <ProviderBadge provider={user.auth_provider} />
                    </td>
                    <td className="px-4 py-3">
                      <PremiumBadge value={user.is_premium} />
                    </td>
                    <td className="px-4 py-3">
                      {user.is_blocked ? (
                        <BlockedBadge value={true} />
                      ) : (
                        <span className="text-green-600 text-xs font-medium">
                          Active
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {fmtDate(user.created_at)}
                    </td>
                    <td className="px-4 py-3 text-gray-500">
                      {fmtDate(user.last_active)}
                    </td>
                    <td
                      className="px-4 py-3 flex gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        onClick={() => navigate(`/users/${user.id}`)}
                        className="flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-md text-xs font-medium transition-colors"
                      >
                        <Eye size={13} />
                        View
                      </button>
                      {!user.is_premium ? (
                        <button
                          onClick={() => grantPremiumMutation.mutate(user.id)}
                          className="flex items-center gap-1 px-2.5 py-1 bg-yellow-50 hover:bg-yellow-100 text-yellow-700 rounded-md text-xs font-medium transition-colors"
                        >
                          <Crown size={13} />
                          Одобрить Premium
                        </button>
                      ) : (
                        <button
                          onClick={() => revokePremiumMutation.mutate(user.id)}
                          className="flex items-center gap-1 px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 rounded-md text-xs font-medium transition-colors"
                        >
                          <XCircle size={13} />
                          Отнять Premium
                        </button>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {data && totalPages > 1 && (
        <div className="flex items-center justify-between px-1">
          <p className="text-sm text-gray-500">
            Page {page} of {totalPages} &nbsp;·&nbsp;{" "}
            {data.total.toLocaleString()} users
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
              className="flex items-center gap-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              <ChevronLeft size={15} />
              Prev
            </button>
            <button
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="flex items-center gap-1 px-3 py-1.5 border border-gray-300 rounded-lg text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
            >
              Next
              <ChevronRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* Bulk-action confirmation modal (PR-M) */}
      {pendingBulk && (
        <BulkConfirmModal
          action={pendingBulk}
          count={selectedIds.size}
          pending={bulkMutation.isPending}
          onCancel={() => setPendingBulk(null)}
          onConfirm={(reason, duration) =>
            bulkMutation.mutate({
              action: pendingBulk,
              ids: Array.from(selectedIds),
              reason,
              duration,
            })
          }
        />
      )}
    </div>
  );
}

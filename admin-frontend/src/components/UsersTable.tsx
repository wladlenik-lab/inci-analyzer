import { useState, useEffect, useCallback } from "react";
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
} from "lucide-react";
import clsx from "clsx";
import { getUsers, setPremium } from "../services/adminApi";
import type { AdminUser, PaginatedUsers } from "../types";

const PER_PAGE = 20;

type SortField = "email" | "created_at" | "is_premium";
type SortDir = "asc" | "desc";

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

export default function UsersTable() {
  const navigate = useNavigate();

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [premiumOnly, setPremiumOnly] = useState(false);
  const [blockedOnly, setBlockedOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [sortField, setSortField] = useState<SortField | null>(null);
  const [sortDir, setSortDir] = useState<SortDir>("asc");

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
  }, [premiumOnly, blockedOnly]);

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

  const { data, isLoading, isError, error } = useQuery<PaginatedUsers, Error>({
    queryKey: [
      "users",
      page,
      debouncedSearch,
      premiumOnly,
      blockedOnly,
      sortBy,
    ],
    queryFn: () =>
      getUsers({
        page,
        per_page: PER_PAGE,
        search: debouncedSearch || undefined,
        premium_only: premiumOnly || undefined,
        blocked_only: blockedOnly || undefined,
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

  const thClass =
    "px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide select-none";
  const sortableTh = clsx(
    thClass,
    "cursor-pointer hover:bg-gray-100 transition-colors",
  );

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
      </div>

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
            {(debouncedSearch || premiumOnly || blockedOnly) && (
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
                {data.users.map((user: AdminUser) => (
                  <tr
                    key={user.id}
                    onClick={() => navigate(`/users/${user.id}`)}
                    className="hover:bg-blue-50 cursor-pointer transition-colors"
                  >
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
                ))}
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
    </div>
  );
}

import { useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ClipboardList,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import clsx from "clsx";
import { getAuditLogs } from "../services/adminApi";
import type { AuditLogEntry, PaginatedAuditLogs } from "../types";

const PER_PAGE = 25;

const ACTION_FILTERS = [
  { label: "All actions", value: "all" },
  { label: "Premium Grant", value: "premium_grant" },
  { label: "Premium Revoke", value: "premium_revoke" },
  { label: "Block", value: "block" },
  { label: "Unblock", value: "unblock" },
];

function fmtDate(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function ActionBadge({ action }: { action: string }) {
  function getStyle(a: string) {
    if (a.includes("grant") || a === "unblock")
      return "bg-green-100 text-green-700";
    if (a.includes("revoke") || a === "block") return "bg-red-100 text-red-700";
    if (a.includes("login")) return "bg-blue-100 text-blue-700";
    return "bg-gray-100 text-gray-600";
  }
  return (
    <span
      className={clsx(
        "px-2 py-0.5 rounded-full text-xs font-medium",
        getStyle(action),
      )}
    >
      {action}
    </span>
  );
}

function truncate(str: string, len = 16) {
  if (str.length <= len) return str;
  return str.slice(0, len) + "…";
}

export default function AuditLog() {
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState("all");

  const { data, isLoading, isError, error, dataUpdatedAt, refetch } = useQuery<
    PaginatedAuditLogs,
    Error
  >({
    queryKey: ["audit", page, actionFilter],
    queryFn: () =>
      getAuditLogs({
        page,
        per_page: PER_PAGE,
        action: actionFilter !== "all" ? actionFilter : undefined,
      }),
    refetchInterval: 60_000,
  });

  const totalPages = data ? Math.ceil(data.total / PER_PAGE) : 1;

  const lastUpdated = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : null;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Audit Log</h1>
          <p className="text-sm text-gray-500 mt-0.5">
            {data ? `${data.total.toLocaleString()} total entries` : "Loading…"}
            {" · "}Auto-refreshes every 60s
          </p>
        </div>
        <button
          onClick={() => void refetch()}
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 transition-colors"
        >
          <RefreshCw size={15} />
          {lastUpdated && (
            <span className="text-xs">Updated {lastUpdated}</span>
          )}
        </button>
      </div>

      {/* Filter toolbar */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <ClipboardList size={15} className="text-gray-400" />
            <span className="text-sm text-gray-700 font-medium">
              Filter by action:
            </span>
          </div>
          <select
            value={actionFilter}
            onChange={(e) => {
              setActionFilter(e.target.value);
              setPage(1);
            }}
            className="border border-gray-300 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            {ACTION_FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center h-48">
            <div className="spinner text-blue-600" />
            <span className="ml-3 text-gray-500">Loading audit logs…</span>
          </div>
        ) : isError ? (
          <div className="flex items-center gap-3 p-6 text-red-700">
            <AlertCircle size={18} />
            <span>{error?.message ?? "Failed to load audit logs."}</span>
          </div>
        ) : !data || data.logs.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-gray-400">
            <ClipboardList size={36} className="mb-2 opacity-50" />
            <p className="text-sm">No audit log entries found.</p>
            {actionFilter !== "all" && (
              <p className="text-xs mt-1">Try changing the action filter.</p>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                    ID
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                    Action
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                    Target User
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                    Admin JTI
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                    IP Address
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wide">
                    Timestamp
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {data.logs.map((log: AuditLogEntry) => (
                  <tr
                    key={log.id}
                    className="hover:bg-gray-50 transition-colors"
                  >
                    <td className="px-4 py-3 text-gray-400 font-mono text-xs">
                      {log.id}
                    </td>
                    <td className="px-4 py-3">
                      <ActionBadge action={log.action} />
                    </td>
                    <td className="px-4 py-3">
                      {log.target_user_id !== null ? (
                        <Link
                          to={`/users/${log.target_user_id}`}
                          className="text-blue-600 hover:text-blue-700 hover:underline font-medium"
                        >
                          #{log.target_user_id}
                        </Link>
                      ) : (
                        <span className="text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="font-mono text-xs text-gray-500 bg-gray-100 px-2 py-0.5 rounded"
                        title={log.admin_jti}
                      >
                        {truncate(log.admin_jti)}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-gray-500">
                      {log.ip_address ?? "—"}
                    </td>
                    <td className="px-4 py-3 text-gray-500 text-xs whitespace-nowrap">
                      {fmtDate(log.created_at)}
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
            {data.total.toLocaleString()} entries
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

import React, { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Crown,
  Ban,
  CheckCircle,
  Package,
  BarChart3,
  Clock,
  AlertCircle,
  User,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import clsx from 'clsx';
import { getUserDetail, setPremium, setBlock, deleteUser } from '../services/adminApi';
import type { AdminUserDetail } from '../types';
import PremiumModal from './PremiumModal';

function fmtDate(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function ProviderBadge({ provider }: { provider: string }) {
  const colors: Record<string, string> = {
    google: 'bg-blue-100 text-blue-700',
    apple: 'bg-gray-100 text-gray-700',
    email: 'bg-purple-100 text-purple-700',
  };
  return (
    <span
      className={clsx(
        'px-2.5 py-1 rounded-full text-xs font-medium capitalize',
        colors[provider.toLowerCase()] ?? 'bg-gray-100 text-gray-600'
      )}
    >
      {provider}
    </span>
  );
}

function StatCard({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 flex items-center gap-4">
      <div className="p-3 bg-gray-50 rounded-xl text-gray-500">{icon}</div>
      <div>
        <p className="text-sm text-gray-500">{label}</p>
        <p className="text-2xl font-bold text-gray-900">{value.toLocaleString()}</p>
      </div>
    </div>
  );
}

export default function UserDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const userId = Number(id);

  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteReason, setDeleteReason] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const { data: user, isLoading, isError, error } = useQuery<AdminUserDetail, Error>({
    queryKey: ['user', userId],
    queryFn: () => getUserDetail(userId),
    enabled: !isNaN(userId),
  });

  function invalidate() {
    void queryClient.invalidateQueries({ queryKey: ['user', userId] });
    void queryClient.invalidateQueries({ queryKey: ['users'] });
  }

  async function handleRevokePremium() {
    if (!confirm('Revoke premium from this user?')) return;
    setActionError(null);
    setActionSuccess(null);
    setActionLoading('revoke');
    try {
      await setPremium(userId, 'revoke');
      setActionSuccess('Premium revoked successfully.');
      invalidate();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to revoke premium.');
    } finally {
      setActionLoading(null);
    }
  }

  async function handleBlock() {
    if (!user) return;
    const action = user.is_blocked ? 'unblock' : 'block';
    const msg = action === 'block' ? 'Block this user?' : 'Unblock this user?';
    if (!confirm(msg)) return;
    setActionError(null);
    setActionSuccess(null);
    setActionLoading(action);
    try {
      await setBlock(userId, action);
      setActionSuccess(`User ${action}ed successfully.`);
      invalidate();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : `Failed to ${action} user.`);
    } finally {
      setActionLoading(null);
    }
  }

  async function handleDelete() {
    const reason = deleteReason.trim();
    if (!reason) {
      setActionError('A reason is required for account deletion.');
      return;
    }
    setActionError(null);
    setActionSuccess(null);
    setActionLoading('delete');
    try {
      await deleteUser(userId, reason);
      // Account row is gone — bounce back to the users list and let
      // react-query refetch.  We do not invalidate the per-user
      // query because the next read would 404.
      void queryClient.invalidateQueries({ queryKey: ['users'] });
      navigate('/users');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to delete user.');
      setActionLoading(null);
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="spinner text-blue-600" />
        <span className="ml-3 text-gray-500">Loading user…</span>
      </div>
    );
  }

  if (isError || !user) {
    return (
      <div className="space-y-4">
        <button
          onClick={() => navigate('/users')}
          className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 transition-colors"
        >
          <ArrowLeft size={15} />
          Back to Users
        </button>
        <div className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 rounded-xl text-red-700">
          <AlertCircle size={20} />
          <span>{error?.message ?? 'User not found.'}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Back */}
      <button
        onClick={() => navigate('/users')}
        className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800 transition-colors"
      >
        <ArrowLeft size={15} />
        Back to Users
      </button>

      {/* User header card */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center shrink-0">
              <User size={22} className="text-gray-500" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900">{user.email}</h1>
              <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                <span className="text-xs text-gray-400 font-mono">ID #{user.id}</span>
                <ProviderBadge provider={user.auth_provider} />
                {user.is_premium && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-yellow-100 text-yellow-700 flex items-center gap-1">
                    <Crown size={11} />
                    Premium
                  </span>
                )}
                {user.is_blocked && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700 flex items-center gap-1">
                    <Ban size={11} />
                    Blocked
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-400 mt-2">
                Joined {fmtDate(user.created_at)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Action feedback */}
      {actionError && (
        <div className="flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-sm">
          <AlertCircle size={15} />
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-xl text-green-700 text-sm">
          <CheckCircle size={15} />
          {actionSuccess}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Status & Actions */}
        <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 space-y-5">
          <h2 className="font-semibold text-gray-800">Status &amp; Actions</h2>

          {/* Premium section */}
          <div className="p-4 bg-gray-50 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Crown size={16} className={user.is_premium ? 'text-yellow-500' : 'text-gray-400'} />
                <span className="text-sm font-medium text-gray-700">Premium Status</span>
              </div>
              <span
                className={clsx(
                  'px-2.5 py-0.5 rounded-full text-xs font-medium',
                  user.is_premium ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-500'
                )}
              >
                {user.is_premium ? 'Active' : 'Inactive'}
              </span>
            </div>
            {user.is_premium && (
              <div className="text-xs text-gray-500 space-y-1">
                {user.premium_ends_at && (
                  <p>
                    Expires: <span className="font-medium text-gray-700">{fmtDate(user.premium_ends_at)}</span>
                  </p>
                )}
                {user.premium_source && (
                  <p>
                    Source: <span className="font-medium text-gray-700 capitalize">{user.premium_source}</span>
                  </p>
                )}
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <button
                onClick={() => { setActionError(null); setActionSuccess(null); setShowPremiumModal(true); }}
                disabled={!!actionLoading}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-yellow-500 hover:bg-yellow-600 disabled:opacity-50 text-white rounded-lg text-xs font-medium transition-colors"
              >
                <Crown size={12} />
                Grant Premium
              </button>
              {user.is_premium && (
                <button
                  onClick={handleRevokePremium}
                  disabled={!!actionLoading}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-red-50 hover:bg-red-100 disabled:opacity-50 text-red-700 border border-red-200 rounded-lg text-xs font-medium transition-colors"
                >
                  {actionLoading === 'revoke' ? (
                    <div className="spinner" />
                  ) : (
                    <Crown size={12} />
                  )}
                  Revoke Premium
                </button>
              )}
            </div>
          </div>

          {/* Block section */}
          <div className="p-4 bg-gray-50 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck size={16} className={user.is_blocked ? 'text-red-500' : 'text-green-500'} />
                <span className="text-sm font-medium text-gray-700">Account Status</span>
              </div>
              <span
                className={clsx(
                  'px-2.5 py-0.5 rounded-full text-xs font-medium',
                  user.is_blocked ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'
                )}
              >
                {user.is_blocked ? 'Blocked' : 'Active'}
              </span>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                onClick={handleBlock}
                disabled={!!actionLoading}
                className={clsx(
                  'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors disabled:opacity-50',
                  user.is_blocked
                    ? 'bg-green-50 hover:bg-green-100 text-green-700 border border-green-200'
                    : 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200'
                )}
              >
                {actionLoading === 'block' || actionLoading === 'unblock' ? (
                  <div className="spinner" />
                ) : user.is_blocked ? (
                  <CheckCircle size={12} />
                ) : (
                  <Ban size={12} />
                )}
                {user.is_blocked ? 'Unblock User' : 'Block User'}
              </button>
            </div>
          </div>

          {/* Last active */}
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Clock size={14} />
            Last active: <span className="text-gray-700 font-medium">{fmtDate(user.last_active)}</span>
          </div>

          {/* Danger zone — GDPR account deletion */}
          <div className="p-4 bg-red-50 border border-red-200 rounded-xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Trash2 size={16} className="text-red-600" />
                <span className="text-sm font-medium text-red-700">Danger zone</span>
              </div>
            </div>
            <p className="text-xs text-red-700/80">
              Permanently deletes the user&apos;s profile, history, products and routines.
              Analyses and audit-log entries are anonymised. Cannot be undone.
            </p>
            <button
              onClick={() => {
                setActionError(null);
                setActionSuccess(null);
                setDeleteReason('');
                setShowDeleteModal(true);
              }}
              disabled={!!actionLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-red-100 disabled:opacity-50 text-red-700 border border-red-300 rounded-lg text-xs font-medium transition-colors"
            >
              <Trash2 size={12} />
              Delete account
            </button>
          </div>
        </div>

        {/* Stats */}
        <div className="space-y-4">
          <StatCard
            icon={<Package size={20} />}
            label="Products Saved"
            value={user.products_count}
          />
          <StatCard
            icon={<BarChart3 size={20} />}
            label="Total Analyses"
            value={user.analyses_count}
          />
          <StatCard
            icon={<Clock size={20} />}
            label="Recent Analyses (30d)"
            value={user.recent_analyses_count}
          />

          {/* Profile info if available */}
          {user.profile && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5 space-y-3">
              <h3 className="text-sm font-semibold text-gray-700">Profile</h3>
              {user.profile.skin_type && (
                <p className="text-sm text-gray-600">
                  Skin type: <span className="font-medium text-gray-800 capitalize">{user.profile.skin_type}</span>
                </p>
              )}
              {user.profile.concerns && user.profile.concerns.length > 0 && (
                <div>
                  <p className="text-sm text-gray-600 mb-1.5">Concerns:</p>
                  <div className="flex flex-wrap gap-1.5">
                    {user.profile.concerns.map((c) => (
                      <span key={c} className="px-2 py-0.5 bg-blue-50 text-blue-700 rounded-full text-xs font-medium capitalize">
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Premium modal */}
      {showPremiumModal && (
        <PremiumModal
          userId={userId}
          userEmail={user.email}
          onClose={() => setShowPremiumModal(false)}
          onSuccess={() => {
            setActionSuccess('Premium granted successfully.');
            invalidate();
          }}
        />
      )}

      {/* Delete confirmation modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-2xl shadow-xl overflow-hidden">
            <div className="px-5 pt-5 pb-2 flex items-center gap-2">
              <Trash2 size={20} className="text-red-600" />
              <h3 className="font-semibold text-gray-900">Delete user account?</h3>
            </div>
            <div className="px-5 pb-5 space-y-3">
              <p className="text-sm text-gray-600">
                This will permanently delete <span className="font-medium">{user.email}</span>{' '}
                (ID #{user.id}) and cascade through their owned rows. This cannot be undone.
              </p>
              <label className="block">
                <span className="text-xs font-medium text-gray-700">
                  Reason (required, written to the audit log)
                </span>
                <input
                  type="text"
                  value={deleteReason}
                  onChange={(e) => setDeleteReason(e.target.value)}
                  disabled={actionLoading === 'delete'}
                  placeholder="e.g. GDPR right-to-erasure request"
                  className="mt-1 w-full h-10 px-3 rounded-lg border border-gray-300 text-sm focus:outline-none focus:ring-2 focus:ring-red-500/30 disabled:bg-gray-50"
                />
              </label>
              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  onClick={() => setShowDeleteModal(false)}
                  disabled={actionLoading === 'delete'}
                  className="h-10 rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDelete}
                  disabled={!deleteReason.trim() || actionLoading === 'delete'}
                  className="h-10 rounded-lg bg-red-600 hover:bg-red-700 text-white text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {actionLoading === 'delete' ? 'Deleting…' : 'Delete'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

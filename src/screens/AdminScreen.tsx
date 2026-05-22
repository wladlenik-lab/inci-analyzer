import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import { useTranslation } from '../i18n';
import { supabase } from '../lib/supabase';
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
  XCircle,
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
  totalAnalyses: number;
  premiumUsers: number;
  todayAnalyses: number;
}

export function AdminScreen() {
  const { profile, account } = useAppStore();
  const { t } = useTranslation(profile.language);
  const navigate = useNavigate();

  const [stats, setStats] = useState<AdminStats>({
    totalUsers: 0,
    totalAnalyses: 0,
    premiumUsers: 0,
    todayAnalyses: 0,
  });
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);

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
      // Fetch users from profiles table
      const { data: profilesData, error: profilesError } = await supabase
        .from('profiles')
        .select('id, email, created_at, is_premium, is_admin, auth_provider')
        .order('created_at', { ascending: false })
        .limit(100);

      if (profilesError) throw profilesError;

      const userList: AdminUser[] = (profilesData || []).map((p: any) => ({
        id: p.id,
        email: p.email || '—',
        created_at: p.created_at,
        is_premium: !!p.is_premium,
        is_admin: !!p.is_admin,
        auth_provider: p.auth_provider || 'email',
      }));

      setUsers(userList);

      // Stats
      const totalUsers = userList.length;
      const premiumUsers = userList.filter((u) => u.is_premium).length;

      // Fetch analyses count
      const { count: analysesCount, error: analysesError } = await supabase
        .from('analysis_history')
        .select('*', { count: 'exact', head: true });

      if (analysesError) throw analysesError;

      // Today's analyses
      const today = new Date().toISOString().split('T')[0];
      const { count: todayCount, error: todayError } = await supabase
        .from('analysis_history')
        .select('*', { count: 'exact', head: true })
        .gte('created_at', today);

      if (todayError) throw todayError;

      setStats({
        totalUsers,
        totalAnalyses: analysesCount || 0,
        premiumUsers,
        todayAnalyses: todayCount || 0,
      });
    } catch (err: any) {
      setError(err.message || 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  };

  const togglePremium = async (userId: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase
        .from('profiles')
        .update({ is_premium: !currentStatus })
        .eq('id', userId);
      if (error) throw error;
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId ? { ...u, is_premium: !currentStatus } : u
        )
      );
    } catch (err: any) {
      setError(err.message);
    }
  };

  const filteredUsers = users.filter(
    (u) =>
      u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      u.id.includes(searchQuery)
  );

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString('ru-RU');
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-background">
        <div className="animate-pulse text-primary font-medium">Загрузка админ-панели...</div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-background overflow-y-auto min-h-0">
      {/* Header */}
      <div className="bg-surface pt-safe px-4 pb-4 border-b border-border-light shrink-0">
        <div className="flex items-center gap-3 pt-3">
          <button
            onClick={() => navigate('/profile')}
            className="w-9 h-9 rounded-xl bg-surface-secondary flex items-center justify-center hover:bg-primary-light transition-colors"
          >
            <ArrowLeft size={18} className="text-text-secondary" />
          </button>
          <div>
            <h1 className="font-serif font-bold text-[22px] text-text-primary flex items-center gap-2">
              <Shield size={22} className="text-primary" />
              Админ-панель
            </h1>
            <p className="text-[12px] text-text-tertiary">Управление пользователями и аналитика</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-3 p-3 bg-status-bad/10 border border-status-bad/20 rounded-xl text-[13px] text-status-bad">
          {error}
        </div>
      )}

      {/* Stats Cards */}
      <div className="px-4 pt-4 grid grid-cols-2 gap-3">
        <div className="bg-surface rounded-2xl p-4 border border-border-light">
          <div className="flex items-center gap-2 mb-2">
            <Users size={16} className="text-primary" />
            <span className="text-[11px] text-text-tertiary uppercase tracking-wide font-medium">Пользователи</span>
          </div>
          <div className="text-[24px] font-bold text-text-primary">{stats.totalUsers}</div>
        </div>
        <div className="bg-surface rounded-2xl p-4 border border-border-light">
          <div className="flex items-center gap-2 mb-2">
            <FlaskConical size={16} className="text-primary" />
            <span className="text-[11px] text-text-tertiary uppercase tracking-wide font-medium">Анализов</span>
          </div>
          <div className="text-[24px] font-bold text-text-primary">{stats.totalAnalyses}</div>
        </div>
        <div className="bg-surface rounded-2xl p-4 border border-border-light">
          <div className="flex items-center gap-2 mb-2">
            <Crown size={16} className="text-amber-500" />
            <span className="text-[11px] text-text-tertiary uppercase tracking-wide font-medium">Premium</span>
          </div>
          <div className="text-[24px] font-bold text-text-primary">{stats.premiumUsers}</div>
        </div>
        <div className="bg-surface rounded-2xl p-4 border border-border-light">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp size={16} className="text-status-good" />
            <span className="text-[11px] text-text-tertiary uppercase tracking-wide font-medium">Сегодня</span>
          </div>
          <div className="text-[24px] font-bold text-text-primary">{stats.todayAnalyses}</div>
        </div>
      </div>

      {/* Search */}
      <div className="px-4 pt-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
          <input
            type="text"
            placeholder="Поиск по email или ID..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-4 py-3 rounded-xl bg-surface border border-border-main text-[14px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/10"
          />
        </div>
      </div>

      {/* Users Table */}
      <div className="px-4 pt-3 pb-24">
        <div className="bg-surface rounded-2xl border border-border-light overflow-hidden">
          <div className="px-4 py-3 border-b border-border-light bg-surface-secondary/50">
            <span className="text-[13px] font-semibold text-text-primary">Пользователи</span>
            <span className="text-[11px] text-text-tertiary ml-2">({filteredUsers.length})</span>
          </div>
          <div className="divide-y divide-border-light">
            {filteredUsers.length === 0 ? (
              <div className="px-4 py-8 text-center text-[13px] text-text-tertiary">
                Пользователи не найдены
              </div>
            ) : (
              filteredUsers.map((user) => (
                <div key={user.id} className="px-4 py-3 flex items-center justify-between hover:bg-surface-secondary/30 transition-colors">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <Mail size={12} className="text-text-tertiary shrink-0" />
                      <span className="text-[13px] font-medium text-text-primary truncate">{user.email}</span>
                      {user.is_admin && (
                        <Shield size={12} className="text-primary shrink-0" />
                      )}
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="text-[10px] text-text-tertiary flex items-center gap-1">
                        <Calendar size={10} />
                        {formatDate(user.created_at)}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-surface-secondary text-text-tertiary uppercase">
                        {user.auth_provider}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => togglePremium(user.id, user.is_premium)}
                    className={`ml-3 px-2.5 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1 transition-colors ${
                      user.is_premium
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : 'bg-surface-secondary text-text-tertiary border border-border-main hover:border-primary/30'
                    }`}
                  >
                    {user.is_premium ? (
                      <>
                        <Crown size={12} /> Premium
                      </>
                    ) : (
                      <>
                        <CheckCircle size={12} /> Free
                      </>
                    )}
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

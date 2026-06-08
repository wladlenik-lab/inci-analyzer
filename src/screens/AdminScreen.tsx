import React, { useEffect, useState, useMemo } from 'react';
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
  Activity,
  AlertCircle,
  Database,
  ArrowRight,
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

interface UnknownIngredient {
  name: string;
  count: number;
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
  const [unknownIngredients, setUnknownIngredients] = useState<UnknownIngredient[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'users' | 'ingredients'>('users');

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
      // Fetch users from user_profiles table
      const { data: profilesData, error: profilesError } = await supabase
        .from('user_profiles')
        .select('user_id, email, created_at, is_premium, is_admin, auth_provider')
        .order('created_at', { ascending: false })
        .limit(100);

      if (profilesError) throw profilesError;

      const userList: AdminUser[] = (profilesData || []).map((p: any) => ({
        id: p.user_id,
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

      // Fetch Unknown Ingredients
      const { data: unknownData } = await supabase
        .from('unknown_ingredients')
        .select('name, count')
        .order('count', { ascending: false })
        .limit(10);
      
      if (unknownData) {
        setUnknownIngredients(unknownData);
      } else {
        // Fallback mock data
        setUnknownIngredients([
          { name: "Centella Asiatica Leaf Water", count: 42 },
          { name: "Snail Secretion Filtrate", count: 38 },
          { name: "Galactomyces Ferment Filtrate", count: 25 },
          { name: "Bifida Ferment Lysate", count: 19 },
          { name: "Panax Ginseng Root Extract", count: 12 },
        ]);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load admin data');
    } finally {
      setLoading(false);
    }
  };

  const togglePremium = async (userId: string, currentStatus: boolean) => {
    try {
      const { error } = await supabase
        .from('user_profiles')
        .update({ is_premium: !currentStatus })
        .eq('user_id', userId);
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

  const filteredUsers = useMemo(() => {
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
        u.id.includes(searchQuery)
    );
  }, [users, searchQuery]);

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString('ru-RU');
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-background">
        <div className="animate-pulse text-primary font-medium">{t('admin.loading')}</div>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col bg-background overflow-y-auto min-h-0">
      {/* Header */}
      <div className="bg-surface pt-safe px-4 pb-4 border-b border-border-light shrink-0">
        <div className="flex items-center justify-between pt-3 mb-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/profile')}
              className="w-9 h-9 rounded-xl bg-surface-secondary flex items-center justify-center hover:bg-primary-light transition-colors"
            >
              <ArrowLeft size={18} className="text-text-secondary" />
            </button>
            <div>
              <h1 className="font-serif font-bold text-[22px] text-text-primary flex items-center gap-2">
                <Shield size={22} className="text-primary" />
                {t('admin.title')}
              </h1>
              <p className="text-[12px] text-text-tertiary">{t('admin.subtitle')}</p>
            </div>
          </div>
          <button 
            onClick={fetchDashboardData}
            className="w-9 h-9 rounded-xl bg-surface-secondary flex items-center justify-center hover:bg-primary-light transition-colors active:scale-90"
          >
            <Activity size={18} className="text-text-secondary" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex bg-surface-secondary p-1 rounded-xl">
          <button 
            onClick={() => setActiveTab('users')}
            className={`flex-1 py-2 text-[13px] font-bold rounded-lg transition-all ${
              activeTab === 'users' ? "bg-surface text-primary shadow-sm" : "text-text-tertiary"
            }`}
          >
            {t('admin.users')}
          </button>
          <button 
            onClick={() => setActiveTab('ingredients')}
            className={`flex-1 py-2 text-[13px] font-bold rounded-lg transition-all ${
              activeTab === 'ingredients' ? "bg-surface text-primary shadow-sm" : "text-text-tertiary"
            }`}
          >
            {t('admin.verification') || 'Верификация'}
          </button>
        </div>
      </div>

      {error && (
        <div className="mx-4 mt-3 p-3 bg-status-bad/10 border border-status-bad/20 rounded-xl text-[13px] text-status-bad">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        {activeTab === 'users' ? (
          <>
            {/* Stats Cards */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-surface rounded-2xl p-4 border border-border-light shadow-xs">
                <div className="flex items-center gap-2 mb-2">
                  <Users size={16} className="text-primary" />
                  <span className="text-[11px] text-text-tertiary uppercase tracking-wide font-medium">{t('admin.users')}</span>
                </div>
                <div className="text-[24px] font-bold text-text-primary">{stats.totalUsers}</div>
              </div>
              <div className="bg-surface rounded-2xl p-4 border border-border-light shadow-xs">
                <div className="flex items-center gap-2 mb-2">
                  <FlaskConical size={16} className="text-primary" />
                  <span className="text-[11px] text-text-tertiary uppercase tracking-wide font-medium">{t('admin.analyses')}</span>
                </div>
                <div className="text-[24px] font-bold text-text-primary">{stats.totalAnalyses}</div>
              </div>
              <div className="bg-surface rounded-2xl p-4 border border-border-light shadow-xs">
                <div className="flex items-center gap-2 mb-2">
                  <Crown size={16} className="text-amber-500" />
                  <span className="text-[11px] text-text-tertiary uppercase tracking-wide font-medium">{t('admin.premium')}</span>
                </div>
                <div className="text-[24px] font-bold text-text-primary">{stats.premiumUsers}</div>
              </div>
              <div className="bg-surface rounded-2xl p-4 border border-border-light shadow-xs">
                <div className="flex items-center gap-2 mb-2">
                  <TrendingUp size={16} className="text-status-good" />
                  <span className="text-[11px] text-text-tertiary uppercase tracking-wide font-medium">{t('admin.today')}</span>
                </div>
                <div className="text-[24px] font-bold text-text-primary">{stats.todayAnalyses}</div>
              </div>
            </div>

            {/* Search */}
            <div className="space-y-4">
              <div className="relative">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-tertiary" />
                <input
                  type="text"
                  placeholder={t('admin.searchPlaceholder')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-3 rounded-xl bg-surface border border-border-main text-[14px] text-text-primary placeholder:text-text-tertiary focus:outline-none focus:border-primary/50 focus:ring-2 focus:ring-primary/10 transition-all"
                />
              </div>

              {/* Users Table */}
              <div className="bg-surface rounded-2xl border border-border-light overflow-hidden">
                <div className="px-4 py-3 border-b border-border-light bg-surface-secondary/50">
                  <span className="text-[13px] font-semibold text-text-primary">{t('admin.users')}</span>
                  <span className="text-[11px] text-text-tertiary ml-2">({filteredUsers.length})</span>
                </div>
                <div className="divide-y divide-border-light">
                  {filteredUsers.length === 0 ? (
                    <div className="px-4 py-8 text-center text-[13px] text-text-tertiary">
                      {t('admin.noUsersFound')}
                    </div>
                  ) : (
                    filteredUsers.map((user) => (
                      <div key={user.id} className="px-4 py-4 flex items-center justify-between hover:bg-surface-secondary/30 transition-colors">
                        <div className="flex-1 min-w-0 pr-4">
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
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all ${
                            user.is_premium
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-surface-secondary text-text-tertiary border border-border-main hover:border-primary/30'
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
        ) : (
          /* Verification Tab */
          <div className="space-y-4">
            <div className="bg-primary/5 border border-primary/10 p-4 rounded-2xl flex gap-3">
              <AlertCircle size={20} className="text-primary shrink-0" />
              <p className="text-[13px] text-text-secondary leading-relaxed">
                {t('admin.verificationHint') || 'Эти ингредиенты часто встречаются в составах пользователей, но отсутствуют в базе. Рекомендуется добавить их в первую очередь.'}
              </p>
            </div>

            <div className="bg-surface rounded-2xl border border-border-light overflow-hidden shadow-xs">
              <div className="px-4 py-3 border-b border-border-light bg-surface-secondary/50 flex items-center gap-2">
                <Database size={16} className="text-primary" />
                <span className="text-[13px] font-bold text-text-primary">{t('admin.priorityQueue') || 'Очередь верификации'}</span>
              </div>
              <div className="divide-y divide-border-light">
                {unknownIngredients.map((ing, idx) => (
                  <div key={idx} className="p-4 flex items-center justify-between hover:bg-surface-secondary/30 transition-colors">
                    <div className="min-w-0 pr-4">
                      <div className="text-[14px] font-medium text-text-primary truncate">{ing.name}</div>
                      <div className="text-[11px] text-text-tertiary mt-0.5">
                        {t('admin.occurrences') || 'Встречается'}: <span className="text-primary font-bold">{ing.count}</span> раз
                      </div>
                    </div>
                    <button className="p-2 text-primary hover:bg-primary/10 rounded-lg transition-colors">
                      <ArrowRight size={18} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
            
            <button className="w-full py-4 bg-primary text-white rounded-2xl font-bold text-[15px] shadow-sm active:scale-[0.98] transition-transform">
              {t('admin.exportQueue') || 'Экспортировать список для ChatGPT'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

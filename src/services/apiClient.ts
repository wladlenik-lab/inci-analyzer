import { UserProfile, Subcategory } from '../types';
import { supabase } from '../lib/supabase';
import { withRetry } from '../utils/retry';
import { analyzeProductWithRouter } from './ProductAnalyzerRouter';
import { buildProfileAnalysisContext } from './profileContextAnalysis';
import { getAllMeta, getAnalysis } from './analysisDb';
import { useArticleShelf } from './articles/articleShelf';
import { useCareLog } from './care/careLog';
import { useInterest } from './interest/interestStore';
import { useWishlistStore } from './match/wishlistStore';

export const compressImage = async (file: File, maxWidth = 1024): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = (maxWidth * height) / width;
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(img, 0, 0, width, height);

        const base64 = canvas.toDataURL('image/jpeg', 0.8);
        resolve(base64);
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
};

export async function analyzeTextThroughAPI(
  text: string,
  productType: Subcategory,
  profile: UserProfile,
  productName?: string,
) {
  // Phase 2+: Use specialized analyzers when available, fallback to legacy
  // Профильный контекст (pregnancy / strictMode / аллергии)
  // прокидывается из профиля стора, чтобы реально влиять на анализ.
  return analyzeProductWithRouter({
    rawComposition: text,
    productType,
    profile,
    profileContext: buildProfileAnalysisContext(profile),
    // Название нужно разбору, а не только заголовку: процент актива бренд
    // пишет именно в нём, и без него доза остаётся догадкой по позиции.
    productName,
  });
}

export async function fetchBarcodeProduct(barcode: string) {
  const response = await fetch(`https://world.openbeautyfacts.org/api/v2/product/${barcode}.json`);
  if (!response.ok) {
    throw new Error('Product not found');
  }
  return await response.json();
}

// ===== GDPR / Account self-service (Section 2 PR-J) =====

export interface DeleteAccountPayload {
  /** Пароль для re-auth перед удалением (обязателен для email-аккаунтов). */
  password?: string;
  /** Подтверждение e-mail для OAuth/Telegram-аккаунтов (без пароля). */
  emailConfirmation?: string;
}

/**
 * Delete the authenticated user's account via Supabase Edge Function.
 * The caller is responsible for tearing down local state afterwards.
 *
 * SEC-03: подтверждение личности РЕАЛЬНОЕ, до вызова delete-user:
 *  - email-аккаунт — re-auth через signInWithPassword (неверный пароль = отказ);
 *  - OAuth/Telegram — эхо e-mail должно совпасть с e-mail аккаунта.
 * Пустое/фиктивное поле в модалке больше не удаляет аккаунт.
 */
export async function deleteMyAccount(payload: DeleteAccountPayload): Promise<void> {
  const { data: sessionData } = await withRetry(() => Promise.resolve(supabase.auth.getSession()));
  const session = sessionData.session;
  const accessToken = session?.access_token;

  if (!session || !accessToken) {
    throw new Error('Please sign in to continue');
  }

  const provider = (session.user.app_metadata?.provider as string | undefined) ?? 'email';
  if (provider === 'email') {
    const email = session.user.email;
    if (!payload.password || !email) {
      throw new Error('Password confirmation required');
    }
    const { error: reauthError } = await supabase.auth.signInWithPassword({
      email,
      password: payload.password,
    });
    if (reauthError) {
      throw new Error('Invalid password');
    }
  } else {
    const expected = (session.user.email ?? '').trim().toLowerCase();
    const given = (payload.emailConfirmation ?? '').trim().toLowerCase();
    if (!expected || given !== expected) {
      throw new Error('Email confirmation does not match');
    }
  }

  // Re-auth мог обновить токен — берём свежую сессию для Edge Function.
  const { data: freshData } = await supabase.auth.getSession();
  const freshToken = freshData.session?.access_token ?? accessToken;

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const response = await fetch(`${supabaseUrl}/functions/v1/delete-user`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${freshToken}`,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || 'Unable to delete account');
  }
  // Выход делает вызывающий через onLogout: выход отсюда выглядел для приложения
  // как внезапно истёкшая сессия.
}

/**
 * Trigger a download of the authenticated user's data export.
 * Gathers local state + Supabase data and downloads as JSON.
 */
export async function exportMyData(): Promise<void> {
  // Gather local + Supabase data for GDPR export
  let localState: Record<string, unknown> = { history: [] };
  try {
    const raw = localStorage.getItem('inci-analyzer-storage');
    localState = raw ? JSON.parse(raw) : { history: [] };
  } catch {
    localState = { history: [], parseError: true };
  }

  // Полные записи анализов из IndexedDB. localState.history — только лёгкие
  // метаданные; без этого экспорт не содержал бы самих разборов (GDPR-полнота).
  let analyses: unknown[] = [];
  try {
    const meta = await getAllMeta();
    const full = await Promise.all(meta.map((m) => getAnalysis(m.id)));
    analyses = full.filter((a): a is NonNullable<typeof a> => a != null);
  } catch {
    /* IndexedDB недоступен (private mode) — экспортируем что есть */
  }

  // Локальный вишлист «Мэтча» (GDPR-полнота: хранится в отдельном ключе).
  let wishlist: { items: unknown[]; entries: unknown[] } = { items: [], entries: [] };
  try {
    const wl = useWishlistStore.getState();
    wishlist = { items: wl.items ?? [], entries: wl.entries ?? [] };
  } catch {
    /* wishlist store unavailable */
  }

  // Профиль, расшаренные ссылки и оплаты из Supabase — только для авторизованных.
  let userProfiles: unknown[] = [];
  let sharedAnalyses: unknown[] = [];
  let payments: unknown[] = [];
  const sessionData = await supabase.auth.getSession();
  const session = sessionData?.data?.session;
  if (session) {
    const { data: profileData, error: profileError } = await supabase
      .from('user_profiles')
      .select('*');
    if (profileError) throw new Error('Unable to load your profile');
    userProfiles = profileData || [];

    // Дополнительные таблицы (shared_analysis, payments) — best-effort,
    // чтобы не блокировать выгрузку, если у пользователя нет записей или таблица недоступна.
    try {
      const { data: sharedData } = await supabase.from('shared_analysis').select('*');
      if (Array.isArray(sharedData)) sharedAnalyses = sharedData;
    } catch {
      /* optional table */
    }
    try {
      const { data: paymentsData } = await supabase.from('payments').select('*');
      if (Array.isArray(paymentsData)) payments = paymentsData;
    } catch {
      /* optional table */
    }
  }

  const { saved, notes } = useArticleShelf.getState();
  const { products, articles } = useInterest.getState();
  const { days, checkedLabels } = useCareLog.getState();
  const exportPayload = {
    exportedAt: new Date().toISOString(),
    localState,
    analyses,
    wishlist,
    savedArticles: { saved, notes },
    interests: { products, articles },
    careLog: { days, checkedLabels },
    userProfiles,
    sharedAnalyses,
    payments,
  };

  const blob = new Blob([JSON.stringify(exportPayload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `inci-export-${Date.now()}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

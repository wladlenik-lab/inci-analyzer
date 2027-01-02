import { useCallback } from 'react';
import { useNavigate } from 'react-router';
import { universalSubcategory } from '../constants/categories';
import { useTranslation } from '../i18n';
import { looksLikeComposition, readClipboard } from '../services/clipboardInci';
import { useAppStore } from '../store';

/** Вход в разбор состава: один и тот же с главной, из истории и бокового меню. */
export function useAnalyzeEntry() {
  const selectSubcategory = useAppStore((s) => s.selectSubcategory);
  const addToast = useAppStore((s) => s.addToast);
  const { t } = useTranslation(useAppStore((s) => s.profile.language));
  const navigate = useNavigate();

  const openAnalyzer = useCallback(() => {
    selectSubcategory(universalSubcategory(String(t('home.universalAnalysis'))));
    navigate('/input');
  }, [selectSubcategory, navigate, t]);

  /** Скопировали состав в магазине — разбор начинается в одно касание. */
  const pasteAndAnalyze = useCallback(async () => {
    const text = await readClipboard();
    if (text && looksLikeComposition(text)) {
      try {
        localStorage.setItem('inci-input-draft:universal', text);
        selectSubcategory(universalSubcategory(String(t('home.universalAnalysis'))));
        navigate('/input', { state: { autorun: true } });
        return;
      } catch {
        /* хранилище закрыто: откроем пустое поле, вставить можно там */
      }
    }
    addToast(
      String(t(text && !looksLikeComposition(text) ? 'home.pasteNotInci' : 'home.pasteBlocked')),
      'info',
      5000,
    );
    openAnalyzer();
  }, [selectSubcategory, navigate, t, addToast, openAnalyzer]);

  return { openAnalyzer, pasteAndAnalyze };
}

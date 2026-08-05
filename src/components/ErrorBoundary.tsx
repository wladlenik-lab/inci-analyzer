import React from 'react';
import { useAppStore } from '../store';
import { translations, type Language } from '../i18n';

interface State {
  hasError: boolean;
  error?: Error;
}

/** Класс-компонент: хуки недоступны, поэтому переводим через прямой доступ к словарю. */
function translateFallback(language: Language, key: string): string {
  const dict: unknown = translations[language] ?? translations.ru;
  const value = key
    .split('.')
    .reduce<unknown>(
      (acc, k) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[k] : undefined),
      dict,
    );
  return typeof value === 'string' ? value : key;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback?: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode; fallback?: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    if (import.meta.env.DEV) {
      console.error("ErrorBoundary caught an error:", error, errorInfo);
    }
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }
      // Класс-компонент: язык берём из стора напрямую (без хуков),
      // устойчивость к отсутствию профиля обязательна (error-time рендер).
      let language: 'ru' | 'en' = 'ru';
      try {
        const state = useAppStore.getState() as { profile?: { language?: 'ru' | 'en' } };
        if (state?.profile?.language === 'en') language = 'en';
      } catch {
        // стор недоступен — остаёмся на языке по умолчанию
      }
      const t = (key: string) => translateFallback(language, key);
      return (
        <div className="p-4 m-4 bg-red-50 border border-red-200 rounded-lg">
          <h3 className="font-semibold text-red-800">{t('errorBoundary.title')}</h3>
          <p className="text-sm text-red-700">
            {t('errorBoundary.description')}
          </p>
          {import.meta.env.DEV && this.state.error && (
            <pre className="mt-2 text-xs text-red-600 whitespace-pre-wrap">
              {this.state.error.stack}
            </pre>
          )}
        </div>
      );
    }

    return this.props.children;
  }
}

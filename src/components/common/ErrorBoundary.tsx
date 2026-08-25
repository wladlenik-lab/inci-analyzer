import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Что-то пошло не так',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error('ErrorBoundary caught:', error, errorInfo);
    }
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="bg-background flex h-screen w-full items-center justify-center px-6">
          <div className="bg-surface border-border-main w-full max-w-sm rounded-2xl border p-5 text-center shadow-sm">
            <h1 className="text-text-primary mb-2 font-serif text-[22px] font-bold">
              Что-то пошло не так
            </h1>
            <p className="text-text-secondary mb-5 font-sans text-[14px] leading-relaxed">
              Произошла ошибка. Попробуйте перезапустить приложение.
            </p>
            {import.meta.env.DEV && this.state.errorMessage ? (
              <p className="text-status-danger mb-4 font-mono text-[11px] break-all">
                {this.state.errorMessage}
              </p>
            ) : null}
            <button
              type="button"
              onClick={this.handleReload}
              className="bg-primary h-11 w-full rounded-xl font-sans text-[14px] font-semibold text-white active:opacity-90"
            >
              Перезагрузить
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

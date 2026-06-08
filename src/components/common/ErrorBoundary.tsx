import React from "react";

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

export class ErrorBoundary extends React.Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: "" };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || "Неизвестная ошибка",
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error("ErrorBoundary caught:", error, errorInfo);
    }
  }

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-screen bg-background flex items-center justify-center px-6">
          <div className="max-w-sm w-full bg-surface border border-border-main rounded-2xl p-5 text-center shadow-sm">
            <h1 className="font-serif font-bold text-[22px] text-text-primary mb-2">
              Что-то пошло не так
            </h1>
            <p className="font-sans text-[14px] text-text-secondary leading-relaxed mb-5">
              Произошла критическая ошибка интерфейса. Перезапустите приложение.
            </p>
            {import.meta.env.DEV && this.state.errorMessage ? (
              <p className="font-mono text-[11px] text-status-danger mb-4 break-all">
                {this.state.errorMessage}
              </p>
            ) : null}
            <button
              type="button"
              onClick={this.handleReload}
              className="w-full h-11 rounded-xl bg-primary text-white font-sans font-semibold text-[14px] active:opacity-90"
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

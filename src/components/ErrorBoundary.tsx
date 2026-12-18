import React from 'react';
import { safeLocalClearAll, safeSessionClearAll } from '../lib/safeStorage';

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorName: string;
  message: string;
  stack: string;
  componentStack: string;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorName: '',
      message: '',
      stack: '',
      componentStack: '',
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return {
      hasError: true,
      errorName: error?.name || 'Error',
      message: error?.message || 'Erro inesperado ao renderizar a aplicação.',
      stack: typeof error?.stack === 'string' ? error.stack : '',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[SOUSA SPHERE · ErrorBoundary]', error, info.componentStack);
    this.setState({
      componentStack: info?.componentStack || '',
    });
  }

  private handleResetAndReload = (): void => {
    safeLocalClearAll();
    safeSessionClearAll();
    try {
      window.location.reload();
    } catch {
      this.setState({
        hasError: false,
        errorName: '',
        message: '',
        stack: '',
        componentStack: '',
      });
    }
  };

  render() {
    if (this.state.hasError) {
      const diagnosticText = [
        `${this.state.errorName}: ${this.state.message}`,
        this.state.stack ? `\n--- Stack ---\n${this.state.stack}` : '',
        this.state.componentStack ? `\n--- Componente ---\n${this.state.componentStack}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      return (
        <div className="flex min-h-screen items-center justify-center bg-white p-6 text-[#0A1642]">
          <div className="w-full max-w-2xl rounded-xl border-2 border-[#0A1642]/15 bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2 border-b border-[#FFD700] pb-3">
              <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#FFD700] ring-2 ring-[#0A1642]" />
              <h1 className="text-base font-bold text-[#0A1642]">
                SOUSA Sphere · Recuperação de Erro na Interface
              </h1>
            </div>
            <p className="mt-3 text-sm text-slate-700">
              Uma exceção de runtime foi capturada para impedir tela em branco. Veja os detalhes abaixo
              e escolha uma ação para restaurar a visualização.
            </p>
            <pre className="mt-3 max-h-64 overflow-auto rounded-lg border border-red-200 bg-red-50/70 p-3 font-mono text-xs whitespace-pre-wrap break-words text-red-900">
              {diagnosticText}
            </pre>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  this.setState({
                    hasError: false,
                    errorName: '',
                    message: '',
                    stack: '',
                    componentStack: '',
                  })
                }
                className="rounded-md bg-[#0A1642] px-4 py-2 text-xs font-semibold text-[#FFD700] hover:bg-[#122463]"
              >
                Tentar novamente
              </button>
              <button
                type="button"
                onClick={this.handleResetAndReload}
                className="rounded-md border border-[#0A1642]/30 bg-white px-4 py-2 text-xs font-semibold text-[#0A1642] hover:bg-slate-50"
              >
                Limpar cache local e recarregar
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Recarregar página
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
  isFirestorePermissionError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = {
      hasError: false,
      message: '',
      isFirestorePermissionError: false,
    };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    let message = error?.message || 'Terjadi kesalahan pada aplikasi.';
    let isFirestorePermissionError = false;

    if (message.startsWith('{') && message.includes('"operationType"')) {
      try {
        const parsed = JSON.parse(message) as {
          error?: string;
          operationType?: string;
          path?: string | null;
        };
        isFirestorePermissionError = true;
        message = `Akses database (${parsed.operationType || 'operasi'} pada ${parsed.path || '-'}): ${
          parsed.error || 'Izin tidak mencukupi'
        }`;
      } catch {
        // keep raw message
      }
    }

    return {
      hasError: true,
      message,
      isFirestorePermissionError,
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Uncaught ErrorBoundary error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-100 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-50 text-rose-600 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {this.state.isFirestorePermissionError
                    ? 'Sinkronisasi Firebase Terhenti'
                    : 'Terjadi Gangguan Tampilan Aplikasi'}
                </h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  {this.state.message}
                </p>
              </div>
            </div>
            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0f2942] hover:bg-[#163a5c] rounded-xl transition-colors"
              >
                <RefreshCw className="w-4 h-4" />
                Muat Ulang Aplikasi
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

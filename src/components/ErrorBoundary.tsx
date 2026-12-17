import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      let friendly = '예기치 않은 오류가 발생했습니다.';
      try {
        const parsed = JSON.parse(this.state.message) as { error?: string; path?: string };
        if (parsed.error?.includes('Missing or insufficient permissions')) {
          friendly = `접근 권한이 제한된 작업입니다 (${parsed.path || 'Firestore'}). 방 상태를 새로고침해 주세요.`;
        } else if (parsed.error) {
          friendly = parsed.error;
        }
      } catch {
        if (this.state.message) friendly = this.state.message;
      }

      return (
        <div className="min-h-screen noir-grid-bg flex items-center justify-center p-6">
          <div className="glass-surface rounded-2xl max-w-md w-full p-8 text-center space-y-5">
            <div className="mx-auto w-12 h-12 rounded-xl bg-red-600/20 border border-red-500/30 flex items-center justify-center text-red-400">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold text-white">연결 상태를 확인해 주세요</h2>
              <p className="text-sm text-slate-300 leading-relaxed break-words">{friendly}</p>
            </div>
            <button
              onClick={() => window.location.reload()}
              className="w-full py-3 px-5 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>페이지 새로고침</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

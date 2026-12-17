import React from 'react';
import { ExternalLink, KeyRound, RefreshCw, ShieldAlert } from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';

interface AuthGateProps {
  loading: boolean;
  errorCode: string | null;
  onRetryAnonymous: () => void;
  onGoogleLogin: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({
  loading,
  errorCode,
  onRetryAnonymous,
  onGoogleLogin,
}) => {
  if (loading) {
    return (
      <div className="min-h-screen noir-grid-bg flex items-center justify-center p-6">
        <div className="glass-surface rounded-2xl px-8 py-7 text-center space-y-3">
          <div className="w-8 h-8 border-2 border-red-500 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm text-slate-300">보안 익명 세션에 연결하는 중입니다...</p>
        </div>
      </div>
    );
  }

  const consoleAuthUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/providers`;

  return (
    <div className="min-h-screen noir-grid-bg flex items-center justify-center p-6">
      <div className="glass-surface rounded-2xl max-w-lg w-full p-8 space-y-6">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-red-600/20 border border-red-500/30 flex items-center justify-center text-red-400 shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-white">Firebase 익명 인증 활성화 안내</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              현재 프로젝트(<span className="font-mono-tabular text-slate-100">{firebaseConfig.projectId}</span>)에서 익명 로그인(Anonymous Auth)이 아직 활성화되지 않았습니다. 아래 순서로 10초 만에 활성화하거나 Google 계정으로 바로 접속할 수 있습니다.
            </p>
          </div>
        </div>

        <ol className="space-y-2.5 text-sm text-slate-300 bg-slate-950/60 rounded-xl p-4 border border-white/10">
          <li>
            1.{' '}
            <a
              href={consoleAuthUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-red-400 hover:text-red-300 underline inline-flex items-center gap-1 font-semibold"
            >
              <span>Firebase Console 로그인 방법(Sign-in method)</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            {' '}페이지를 엽니다.
          </li>
          <li>2. <strong className="text-white">새 제공업체 추가</strong> → <strong className="text-white">익명 (Anonymous)</strong>을 선택합니다.</li>
          <li>3. <strong className="text-white">사용 설정(Enable)</strong>을 켜고 <strong className="text-white">저장</strong>한 뒤 아래 다시 시도를 눌러주세요.</li>
        </ol>

        {errorCode && (
          <p className="text-xs text-red-400 font-mono-tabular">오류 코드: {errorCode}</p>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            onClick={onRetryAnonymous}
            className="flex-1 py-3 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-4 h-4" />
            <span>익명 인증 다시 시도</span>
          </button>
          <button
            onClick={onGoogleLogin}
            className="flex-1 py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-slate-100 font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <KeyRound className="w-4 h-4" />
            <span>Google 계정으로 입장</span>
          </button>
        </div>
      </div>
    </div>
  );
};

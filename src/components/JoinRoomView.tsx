import React, { useState } from 'react';
import { ArrowLeft, LogIn } from 'lucide-react';
import { ROOM_CODE_REGEX } from '../types/game';

interface JoinRoomViewProps {
  initialCode?: string;
  nickname: string;
  onBack: () => void;
  onJoin: (roomCode: string) => Promise<void>;
}

export const JoinRoomView: React.FC<JoinRoomViewProps> = ({
  initialCode = '',
  nickname,
  onBack,
  onJoin,
}) => {
  const [code, setCode] = useState(initialCode.replace(/\D/g, '').slice(0, 6));
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ROOM_CODE_REGEX.test(code)) {
      setError('숫자 6자리 방 코드를 입력해 주세요.');
      return;
    }
    setJoining(true);
    setError(null);
    try {
      await onJoin(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : '방 입장에 실패했습니다.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 sm:px-6 py-8 sm:py-14 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>메인으로 돌아가기</span>
      </button>

      <div className="glass-surface rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-red-400">참가자: {nickname}</p>
          <h1 className="text-2xl font-bold text-white">방 코드로 입장</h1>
          <p className="text-sm text-slate-400">
            방장에게 전달받은 6자리 숫자 코드를 입력하면 즉시 대기실에 연결됩니다.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="space-y-2">
            <label htmlFor="room-code-input" className="block text-xs font-medium text-slate-300">
              6자리 방 코드
            </label>
            <input
              id="room-code-input"
              type="text"
              inputMode="numeric"
              autoFocus
              maxLength={6}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                if (error) setError(null);
              }}
              placeholder="000000"
              className="w-full h-16 bg-slate-950/85 border border-white/15 rounded-xl px-4 text-center text-3xl font-bold font-mono-tabular tracking-[0.35em] text-white placeholder:text-slate-600 focus:outline-none focus:border-red-500 transition-colors"
            />
          </div>

          {error && <p className="text-sm text-red-400 text-center">{error}</p>}

          <button
            type="submit"
            disabled={joining || code.length !== 6}
            className="w-full h-12 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-45 text-white font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>{joining ? '입장 중...' : '게임 방 입장'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};

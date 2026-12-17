import React, { useState } from 'react';
import { UserCheck, X } from 'lucide-react';
import { NICKNAME_MAX, NICKNAME_MIN } from '../types/game';
import { validateNickname } from '../services/mafiaService';

interface NicknameModalProps {
  initialNickname: string;
  canDismiss: boolean;
  onSave: (nickname: string) => Promise<void>;
  onClose: () => void;
}

export const NicknameModal: React.FC<NicknameModalProps> = ({
  initialNickname,
  canDismiss,
  onSave,
  onClose,
}) => {
  const [value, setValue] = useState(initialNickname);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateNickname(value);
    if (err) {
      setError(err);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave(value);
    } catch (errObj) {
      setError(errObj instanceof Error ? errObj.message : '닉네임 저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="glass-surface rounded-2xl max-w-md w-full p-6 sm:p-8 space-y-6 relative">
        {canDismiss && (
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="absolute top-5 right-5 w-9 h-9 rounded-lg hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-white transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        <div className="space-y-2">
          <p className="text-xs font-medium text-red-400">플레이어 신원 등록</p>
          <h2 className="text-2xl font-bold text-white">닉네임을 입력하세요</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            게임 대기실과 실시간 토론에서 다른 플레이어에게 표시될 이름입니다. ({NICKNAME_MIN}~{NICKNAME_MAX}자)
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label htmlFor="nickname-input" className="block text-xs font-medium text-slate-300">
              닉네임
            </label>
            <input
              id="nickname-input"
              type="text"
              autoFocus
              value={value}
              maxLength={NICKNAME_MAX}
              onChange={(e) => {
                setValue(e.target.value);
                if (error) setError(null);
              }}
              placeholder="예: 밤의탐정"
              className="w-full h-12 bg-slate-950/80 border border-white/15 rounded-xl px-4 text-base text-white placeholder:text-slate-500 focus:outline-none focus:border-red-500 transition-colors"
            />
            {error && <p className="text-xs text-red-400">{error}</p>}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full h-12 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            <span>{saving ? '저장 중...' : '닉네임 확정'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};

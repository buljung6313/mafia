import React, { useState } from 'react';
import { ArrowLeft, Plus } from 'lucide-react';
import { DEFAULT_ROOM_SETTINGS, RoomSettings } from '../types/game';

interface CreateRoomViewProps {
  nickname: string;
  onBack: () => void;
  onCreate: (settings: RoomSettings) => Promise<void>;
}

export const CreateRoomView: React.FC<CreateRoomViewProps> = ({
  nickname,
  onBack,
  onCreate,
}) => {
  const [settings, setSettings] = useState<RoomSettings>(DEFAULT_ROOM_SETTINGS);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const estimatedCitizens = Math.max(
    1,
    settings.maxPlayers - settings.mafiaCount - settings.policeCount - settings.doctorCount,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (settings.mafiaCount + settings.policeCount + settings.doctorCount >= settings.maxPlayers) {
      setError('특수 직업 수의 합은 최대 인원보다 작아야 합니다.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate(settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : '방 생성에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>메인으로 돌아가기</span>
      </button>

      <div className="glass-surface rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-1.5 border-b border-white/10 pb-5">
          <p className="text-xs font-medium text-red-400">방장: {nickname}</p>
          <h1 className="text-2xl font-bold text-white">새 마피아 방 만들기</h1>
          <p className="text-sm text-slate-400">
            방을 개설하면 고유한 6자리 입장 코드가 즉시 발급됩니다.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-2">
              <span className="text-xs font-medium text-slate-300">최대 정원 (4~12명)</span>
              <input
                type="number"
                min={4}
                max={12}
                value={settings.maxPlayers}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, maxPlayers: Math.max(4, Math.min(12, Number(e.target.value) || 4)) }))
                }
                className="w-full h-11 bg-slate-950/80 border border-white/15 rounded-xl px-3.5 text-white font-mono-tabular focus:outline-none focus:border-red-500"
              />
            </label>

            <label className="block space-y-2">
              <span className="text-xs font-medium text-slate-300">마피아 수 (1~4명)</span>
              <input
                type="number"
                min={1}
                max={4}
                value={settings.mafiaCount}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, mafiaCount: Math.max(1, Math.min(4, Number(e.target.value) || 1)) }))
                }
                className="w-full h-11 bg-slate-950/80 border border-white/15 rounded-xl px-3.5 text-white font-mono-tabular focus:outline-none focus:border-red-500"
              />
            </label>

            <label className="block space-y-2">
              <span className="text-xs font-medium text-slate-300">경찰 수 (0~2명)</span>
              <input
                type="number"
                min={0}
                max={2}
                value={settings.policeCount}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, policeCount: Math.max(0, Math.min(2, Number(e.target.value) || 0)) }))
                }
                className="w-full h-11 bg-slate-950/80 border border-white/15 rounded-xl px-3.5 text-white font-mono-tabular focus:outline-none focus:border-red-500"
              />
            </label>

            <label className="block space-y-2">
              <span className="text-xs font-medium text-slate-300">의사 수 (0~2명)</span>
              <input
                type="number"
                min={0}
                max={2}
                value={settings.doctorCount}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, doctorCount: Math.max(0, Math.min(2, Number(e.target.value) || 0)) }))
                }
                className="w-full h-11 bg-slate-950/80 border border-white/15 rounded-xl px-3.5 text-white font-mono-tabular focus:outline-none focus:border-red-500"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-white/10">
            <label className="block space-y-2">
              <span className="text-xs font-medium text-slate-300">밤 시간 (초)</span>
              <input
                type="number"
                min={15}
                max={120}
                step={5}
                value={settings.nightDuration}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, nightDuration: Math.max(15, Math.min(120, Number(e.target.value) || 30)) }))
                }
                className="w-full h-11 bg-slate-950/80 border border-white/15 rounded-xl px-3.5 text-white font-mono-tabular focus:outline-none focus:border-red-500"
              />
            </label>

            <label className="block space-y-2">
              <span className="text-xs font-medium text-slate-300">낮 토론 시간 (초)</span>
              <input
                type="number"
                min={20}
                max={300}
                step={10}
                value={settings.dayDuration}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, dayDuration: Math.max(20, Math.min(300, Number(e.target.value) || 90)) }))
                }
                className="w-full h-11 bg-slate-950/80 border border-white/15 rounded-xl px-3.5 text-white font-mono-tabular focus:outline-none focus:border-red-500"
              />
            </label>

            <label className="block space-y-2">
              <span className="text-xs font-medium text-slate-300">투표 시간 (초)</span>
              <input
                type="number"
                min={15}
                max={120}
                step={5}
                value={settings.voteDuration}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, voteDuration: Math.max(15, Math.min(120, Number(e.target.value) || 30)) }))
                }
                className="w-full h-11 bg-slate-950/80 border border-white/15 rounded-xl px-3.5 text-white font-mono-tabular focus:outline-none focus:border-red-500"
              />
            </label>
          </div>

          <div className="bg-slate-950/60 border border-white/10 rounded-xl p-4 text-xs text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>풀방 기준 구성:</span>
            <span className="text-red-400 font-semibold">마피아 {settings.mafiaCount}</span>
            <span aria-hidden="true">·</span>
            <span className="text-amber-300 font-semibold">경찰 {settings.policeCount}</span>
            <span aria-hidden="true">·</span>
            <span className="text-sky-300 font-semibold">의사 {settings.doctorCount}</span>
            <span aria-hidden="true">·</span>
            <span className="text-slate-100 font-semibold">시민 {estimatedCitizens}</span>
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-12 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{submitting ? '방 생성 중...' : '방 생성하고 코드 발급받기'}</span>
          </button>
        </form>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { CheckCircle2, Clock, FastForward, MinusCircle, Scale } from 'lucide-react';
import { GameAction, PublicPlayer, Room } from '../types/game';

interface VoteViewProps {
  room: Room;
  players: PublicPlayer[];
  currentPlayer: PublicPlayer | undefined;
  roundVotes: GameAction[];
  secondsLeft: number;
  hasVoted: boolean;
  onCastVote: (targetId: string) => Promise<void>;
  onAdvancePhase: () => Promise<void>;
}

export const VoteView: React.FC<VoteViewProps> = ({
  room,
  players,
  currentPlayer,
  roundVotes,
  secondsLeft,
  hasVoted,
  onCastVote,
  onAdvancePhase,
}) => {
  const [selected, setSelected] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isHost = room.hostId === currentPlayer?.uid;
  const isAlive = currentPlayer?.isAlive ?? false;
  const livingPlayers = players.filter((p) => p.isAlive);
  const votedCount = livingPlayers.filter((p) => p.hasActed).length;

  const voteCounts = new Map<string, number>();
  for (const v of roundVotes) {
    if (v.actionType === 'vote') {
      voteCounts.set(v.targetId, (voteCounts.get(v.targetId) || 0) + 1);
    }
  }

  const handleConfirm = async () => {
    if (!selected || submitting || hasVoted || !isAlive) return;
    setSubmitting(true);
    setError(null);
    try {
      await onCastVote(selected);
    } catch (err) {
      setError(err instanceof Error ? err.message : '투표 처리에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      <section className="glass-crimson rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-red-600/20 border border-red-500/35 flex items-center justify-center text-red-400 shrink-0">
            <Scale className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-red-300 font-mono-tabular">
              <span>ROUND {room.round} · VOTING</span>
              <span aria-hidden="true">·</span>
              <span>
                투표 현황 {votedCount} / {livingPlayers.length}명
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white">마피아 처형 투표</h1>
            <p className="text-xs sm:text-sm text-slate-300">
              생존자 중 1명을 지목하거나 기권할 수 있습니다. 중복 투표 및 투표 변경은 불가능합니다.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="px-4 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 inline-flex items-center gap-2">
            <Clock className="w-4 h-4 text-red-400" />
            <span className="text-lg font-bold font-mono-tabular text-white">{secondsLeft}s</span>
          </div>
          {isHost && (
            <button
              type="button"
              onClick={() => void onAdvancePhase()}
              className="h-11 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FastForward className="w-4 h-4" />
              <span>개표 및 마감</span>
            </button>
          )}
        </div>
      </section>

      {error && (
        <div className="bg-red-950/60 border border-red-500/40 rounded-xl px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      <div className="glass-surface rounded-2xl p-5 sm:p-6 space-y-5">
        {!isAlive ? (
          <div className="py-8 text-center space-y-1">
            <p className="text-base font-semibold text-slate-200">탈락한 플레이어는 투표권이 없습니다</p>
            <p className="text-sm text-slate-400">생존자들의 개표 결과를 기다리고 있습니다.</p>
          </div>
        ) : hasVoted ? (
          <div className="py-6 text-center space-y-2 border-b border-white/10 pb-6">
            <CheckCircle2 className="w-9 h-9 text-emerald-400 mx-auto" />
            <p className="text-base font-bold text-white">소중한 한 표가 기록되었습니다</p>
            <p className="text-xs text-slate-400">
              모든 생존자가 투표하거나 타이머가 종료되면 즉시 개표됩니다.
            </p>
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {livingPlayers.map((p) => {
            const isSelected = selected === p.uid;
            const count = voteCounts.get(p.uid) || 0;
            return (
              <button
                key={p.uid}
                type="button"
                disabled={!isAlive || hasVoted}
                onClick={() => setSelected(p.uid)}
                className={`p-4 rounded-xl border text-left transition-all flex items-center justify-between gap-3 ${
                  isSelected
                    ? 'bg-red-600/20 border-red-500 text-white'
                    : 'bg-slate-950/65 border-white/10 text-slate-200 hover:border-white/25'
                } disabled:opacity-75 cursor-pointer disabled:cursor-default`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">
                    {p.nickname}
                    {p.uid === currentPlayer?.uid ? ' (나)' : ''}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {p.hasActed ? '투표 완료' : '투표 대기 중'}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-sm font-bold font-mono-tabular text-red-400">{count}표</span>
                </div>
              </button>
            );
          })}

          {isAlive && !hasVoted && (
            <button
              type="button"
              onClick={() => setSelected('skip')}
              className={`p-4 rounded-xl border text-left transition-all flex items-center justify-between gap-3 sm:col-span-2 cursor-pointer ${
                selected === 'skip'
                  ? 'bg-slate-800 border-slate-400 text-white'
                  : 'bg-slate-950/50 border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <MinusCircle className="w-4 h-4 text-slate-400" />
                <span className="text-sm font-semibold">기권하기 (이번 라운드 처형 반대)</span>
              </div>
              <span className="text-xs text-slate-400">{selected === 'skip' ? '선택됨' : '선택'}</span>
            </button>
          )}
        </div>

        {isAlive && !hasVoted && (
          <button
            type="button"
            disabled={!selected || submitting}
            onClick={() => void handleConfirm()}
            className="w-full h-12 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-semibold transition-colors cursor-pointer"
          >
            {submitting ? '투표 기록 중...' : '투표 확정하기'}
          </button>
        )}
      </div>
    </div>
  );
};

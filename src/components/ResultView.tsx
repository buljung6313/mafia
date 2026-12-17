import React, { useEffect, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { LogOut, RotateCcw, Trophy } from 'lucide-react';
import { db } from '../lib/firebase';
import { GameResult, ROLE_METADATA, Room } from '../types/game';

interface ResultViewProps {
  room: Room;
  currentUid: string;
  isHost: boolean;
  onRestart: () => Promise<void>;
  onLeave: () => Promise<void>;
}

export const ResultView: React.FC<ResultViewProps> = ({
  room,
  currentUid,
  isHost,
  onRestart,
  onLeave,
}) => {
  const [result, setResult] = useState<GameResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [restarting, setRestarting] = useState(false);

  useEffect(() => {
    let active = true;
    const resultId = `${room.roomId}_m${room.matchNumber}`;
    setLoading(true);
    void getDoc(doc(db, 'gameResults', resultId))
      .then((snap) => {
        if (active && snap.exists()) {
          setResult(snap.data() as GameResult);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [room.roomId, room.matchNumber]);

  const handleRestart = async () => {
    setRestarting(true);
    try {
      await onRestart();
    } finally {
      setRestarting(false);
    }
  };

  const isCitizenWin = room.winner === 'citizen';

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <section
        className={`rounded-2xl p-6 sm:p-8 text-center space-y-3 border ${
          isCitizenWin
            ? 'glass-surface border-sky-400/35'
            : 'glass-crimson border-red-500/40'
        }`}
      >
        <div
          className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center ${
            isCitizenWin ? 'bg-sky-500/15 text-sky-300' : 'bg-red-600/20 text-red-400'
          }`}
        >
          <Trophy className="w-7 h-7" />
        </div>
        <p className="text-xs font-medium text-slate-300 font-mono-tabular">
          방 #{room.roomCode} · 매치 #{room.matchNumber} 종료
        </p>
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
          {isCitizenWin ? '시민 팀의 승리!' : '마피아 팀의 승리!'}
        </h1>
        <p className="text-sm text-slate-300 max-w-xl mx-auto leading-relaxed">
          {room.lastSummary?.detail || '모든 참가자의 비밀 직업이 공개되었습니다.'}
        </p>
      </section>

      {loading ? (
        <div className="glass-surface rounded-2xl p-8 text-center text-sm text-slate-400">
          최종 결과 기록을 불러오는 중입니다...
        </div>
      ) : result ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 glass-surface rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-white border-b border-white/10 pb-3">
              전체 플레이어 정체 공개
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {result.playerResults.map((p) => {
                const meta = ROLE_METADATA[p.role];
                const isWinner = p.team === result.winner;
                return (
                  <div
                    key={p.uid}
                    className={`rounded-xl p-4 border ${
                      p.uid === currentUid
                        ? 'bg-red-950/20 border-red-500/40'
                        : 'bg-slate-950/65 border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white truncate">
                        {p.nickname}
                        {p.uid === currentUid ? ' (나)' : ''}
                      </span>
                      <span
                        className={`text-xs font-semibold ${
                          isWinner ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {isWinner ? '승리' : '패배'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-1.5 text-xs">
                      <span className={`font-semibold ${meta.accentText}`}>{meta.title}</span>
                      <span className="text-slate-400">{p.survived ? '생존' : '탈락'}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-5 glass-surface rounded-2xl p-5 sm:p-6 space-y-4">
            <h2 className="text-base font-bold text-white border-b border-white/10 pb-3">
              매치 사건 일지
            </h2>
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {result.timeline.map((entry, idx) => (
                <div
                  key={idx}
                  className="bg-slate-950/60 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-slate-300 leading-relaxed"
                >
                  <span className="font-mono-tabular text-red-400 font-semibold mr-2">
                    R{entry.round}
                  </span>
                  <span>{entry.summary}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
        {isHost ? (
          <button
            type="button"
            disabled={restarting}
            onClick={() => void handleRestart()}
            className="h-12 px-6 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-50 text-white font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>{restarting ? '복귀 중...' : '대기실로 돌아가기 (재시작)'}</span>
          </button>
        ) : (
          <div className="px-5 py-3 rounded-xl glass-surface text-sm text-slate-300 text-center">
            방장이 대기실로 돌아가기를 누르면 새 판을 시작할 수 있습니다.
          </div>
        )}
        <button
          type="button"
          onClick={() => void onLeave()}
          className="h-12 px-6 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-slate-200 font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>방 나가기</span>
        </button>
      </div>
    </div>
  );
};

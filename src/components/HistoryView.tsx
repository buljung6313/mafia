import React, { useEffect, useState } from 'react';
import { ArrowLeft, ChevronDown, ChevronUp, Trophy } from 'lucide-react';
import { fetchMatchHistory } from '../services/mafiaService';
import { GameResult, ROLE_METADATA } from '../types/game';

interface HistoryViewProps {
  uid: string;
  onBack: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({ uid, onBack }) => {
  const [results, setResults] = useState<GameResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    void fetchMatchHistory(uid)
      .then((data) => {
        if (active) setResults(data);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [uid]);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-white transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>메인으로 돌아가기</span>
      </button>

      <div className="space-y-1">
        <h1 className="text-2xl sm:text-3xl font-bold text-white">내 게임 기록</h1>
        <p className="text-sm text-slate-400">
          종료된 매치의 승패 결과, 배정되었던 직업, 라운드 타임라인을 확인할 수 있습니다.
        </p>
      </div>

      {loading ? (
        <div className="glass-surface rounded-2xl p-10 text-center text-sm text-slate-400">
          기록을 불러오는 중입니다...
        </div>
      ) : results.length === 0 ? (
        <div className="glass-surface rounded-2xl p-10 text-center space-y-2">
          <Trophy className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="text-base font-medium text-slate-200">아직 완료된 게임 기록이 없습니다</p>
          <p className="text-sm text-slate-400">새 방을 만들거나 방에 입장해 첫 게임을 완료해 보세요.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {results.map((item) => {
            const myEntry = item.playerResults.find((p) => p.uid === uid);
            const didWin = myEntry ? myEntry.team === item.winner : false;
            const isExpanded = expandedId === item.resultId;
            const endedSeconds = (item.endedAt as { seconds?: number })?.seconds;
            const dateStr = endedSeconds
              ? new Date(endedSeconds * 1000).toLocaleString('ko-KR')
              : '최근 매치';

            return (
              <div key={item.resultId} className="glass-surface rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setExpandedId(isExpanded ? null : item.resultId)}
                  className="w-full p-5 flex items-center justify-between gap-4 text-left hover:bg-white/[0.02] transition-colors cursor-pointer"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono-tabular">방 #{item.roomCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{dateStr}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-tabular">{item.roundsPlayed}라운드</span>
                    </div>
                    <p className="text-base sm:text-lg font-bold text-white">
                      {item.winner === 'citizen' ? '시민 팀 승리' : '마피아 팀 승리'}
                      {myEntry && (
                        <span className={`ml-2.5 text-sm font-semibold ${didWin ? 'text-emerald-400' : 'text-red-400'}`}>
                          ({didWin ? '승리' : '패배'} · {ROLE_METADATA[myEntry.role].title})
                        </span>
                      )}
                    </p>
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="w-5 h-5 text-slate-400 shrink-0" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
                  )}
                </button>

                {isExpanded && (
                  <div className="px-5 pb-5 pt-2 border-t border-white/10 space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                      {item.playerResults.map((p) => (
                        <div
                          key={p.uid}
                          className="bg-slate-950/60 border border-white/10 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">{p.nickname}</p>
                            <p className={`text-xs ${ROLE_METADATA[p.role].accentText}`}>
                              {ROLE_METADATA[p.role].title}
                            </p>
                          </div>
                          <span className="text-xs text-slate-400 shrink-0">
                            {p.survived ? '생존' : '탈락'}
                          </span>
                        </div>
                      ))}
                    </div>

                    {item.timeline.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold text-slate-300">사건 타임라인</p>
                        <div className="space-y-1.5 text-xs text-slate-300">
                          {item.timeline.map((t, idx) => (
                            <div key={idx} className="bg-slate-950/50 rounded-lg px-3 py-2 border border-white/5">
                              <span className="font-mono-tabular text-slate-400 mr-2">R{t.round}</span>
                              <span>{t.summary}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

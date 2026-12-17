import React from 'react';
import { Clock, FastForward, Skull, Sun, Wifi, WifiOff } from 'lucide-react';
import { PlayerSecret, PoliceIntel, PublicPlayer, ROLE_METADATA, Room, RoomMessage } from '../types/game';
import { ChatPanel } from './ChatPanel';

interface DayViewProps {
  room: Room;
  players: PublicPlayer[];
  currentPlayer: PublicPlayer | undefined;
  secret: PlayerSecret | null;
  policeIntel: PoliceIntel[];
  messages: RoomMessage[];
  secondsLeft: number;
  onSendMessage: (text: string) => Promise<void>;
  onSendReaction: (emoji: string) => Promise<void>;
  onAdvancePhase: () => Promise<void>;
}

export const DayView: React.FC<DayViewProps> = ({
  room,
  players,
  currentPlayer,
  secret,
  policeIntel,
  messages,
  secondsLeft,
  onSendMessage,
  onSendReaction,
  onAdvancePhase,
}) => {
  const isHost = room.hostId === currentPlayer?.uid;
  const isAlive = currentPlayer?.isAlive ?? false;
  const roleMeta = secret ? ROLE_METADATA[secret.role] : null;
  const now = Date.now();
  const aliveCount = players.filter((p) => p.isAlive).length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Dawn Summary Banner */}
      <section className="glass-surface rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300 shrink-0">
            <Sun className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-mono-tabular">ROUND {room.round} · DAY DISCUSSION</span>
              <span aria-hidden="true">·</span>
              <span>생존자 {aliveCount}명</span>
              {roleMeta && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className={roleMeta.accentText}>내 직업: {roleMeta.title}</span>
                </>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white">
              {room.lastSummary?.headline || '낮이 밝았습니다'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300">
              {room.lastSummary?.detail || '자유롭게 토론하며 마피아를 추리하세요.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="px-4 py-2.5 rounded-xl bg-slate-950/80 border border-white/10 inline-flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-300" />
            <span className="text-lg font-bold font-mono-tabular text-white">{secondsLeft}s</span>
          </div>
          {isHost && (
            <button
              type="button"
              onClick={() => void onAdvancePhase()}
              className="h-11 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <FastForward className="w-4 h-4" />
              <span>투표로 이동</span>
            </button>
          )}
        </div>
      </section>

      {/* Main Split: Survivors + Public Discussion Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-5">
          <div className="glass-surface rounded-2xl p-5 space-y-4">
            <h2 className="text-base font-bold text-white border-b border-white/10 pb-3">
              시민 및 용의자 명단
            </h2>
            <div className="space-y-2.5">
              {players.map((p) => {
                const showReaction =
                  p.lastReaction && p.lastReactionAt && now - p.lastReactionAt < 5000;
                return (
                  <div
                    key={p.uid}
                    className={`rounded-xl px-4 py-3 border flex items-center justify-between gap-3 ${
                      p.isAlive
                        ? 'bg-slate-950/65 border-white/10'
                        : 'bg-slate-950/30 border-white/5 opacity-60'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm font-bold truncate ${
                            p.isAlive ? 'text-white' : 'text-slate-500 line-through'
                          }`}
                        >
                          {p.nickname}
                        </span>
                        {p.uid === currentPlayer?.uid && (
                          <span className="text-[11px] text-red-300">(나)</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-400 mt-0.5">
                        {p.isAlive ? (
                          <span>생존</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-red-400">
                            <Skull className="w-3 h-3" />
                            <span>탈락</span>
                          </span>
                        )}
                        <span aria-hidden="true">·</span>
                        {p.isConnected ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <Wifi className="w-3 h-3" />
                            <span>온라인</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-500">
                            <WifiOff className="w-3 h-3" />
                            <span>오프라인</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {showReaction && (
                      <span className="text-xl leading-none shrink-0">{p.lastReaction}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {secret?.role === 'police' && policeIntel.length > 0 && (
            <div className="glass-surface rounded-2xl p-5 space-y-3">
              <p className="text-xs font-semibold text-amber-300">내 비밀 수사 기록</p>
              <div className="space-y-2">
                {policeIntel.map((intel) => (
                  <div
                    key={intel.intelId}
                    className="bg-slate-950/70 border border-white/10 rounded-xl px-3.5 py-2 flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-200">
                      <strong className="font-mono-tabular text-slate-400 mr-2">R{intel.round}</strong>
                      {intel.targetNickname}
                    </span>
                    <span className={intel.isMafia ? 'text-red-400 font-bold' : 'text-emerald-400'}>
                      {intel.isMafia ? '마피아' : '시민 팀'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-7">
          <ChatPanel
            title="낮 자유 토론 채팅"
            messages={messages}
            currentUid={currentPlayer?.uid || ''}
            canSend={isAlive}
            disabledReason="탈락한 플레이어는 발언할 수 없습니다"
            onSendMessage={onSendMessage}
            onSendReaction={onSendReaction}
          />
        </div>
      </div>
    </div>
  );
};

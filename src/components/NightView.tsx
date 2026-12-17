import React, { useState } from 'react';
import { CheckCircle2, Clock, FastForward, HeartPulse, Moon, Search, Skull } from 'lucide-react';
import {
  ActionType,
  MafiaMessage,
  PlayerSecret,
  PoliceIntel,
  PublicPlayer,
  ROLE_METADATA,
  Room,
} from '../types/game';
import { ChatPanel } from './ChatPanel';

interface NightViewProps {
  room: Room;
  players: PublicPlayer[];
  currentPlayer: PublicPlayer | undefined;
  secret: PlayerSecret | null;
  policeIntel: PoliceIntel[];
  mafiaMessages: MafiaMessage[];
  secondsLeft: number;
  hasSubmittedAction: boolean;
  onSubmitNightAction: (
    actionType: Extract<ActionType, 'mafia_kill' | 'police_check' | 'doctor_heal'>,
    targetId: string,
  ) => Promise<void>;
  onSendMafiaMessage: (text: string) => Promise<void>;
  onAdvancePhase: () => Promise<void>;
}

export const NightView: React.FC<NightViewProps> = ({
  room,
  players,
  currentPlayer,
  secret,
  policeIntel,
  mafiaMessages,
  secondsLeft,
  hasSubmittedAction,
  onSubmitNightAction,
  onSendMafiaMessage,
  onAdvancePhase,
}) => {
  const [selectedTarget, setSelectedTarget] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isHost = room.hostId === currentPlayer?.uid;
  const isAlive = currentPlayer?.isAlive ?? false;
  const role = secret?.role ?? 'citizen';
  const meta = ROLE_METADATA[role];

  const actionType: Extract<ActionType, 'mafia_kill' | 'police_check' | 'doctor_heal'> | null =
    role === 'mafia'
      ? 'mafia_kill'
      : role === 'police'
        ? 'police_check'
        : role === 'doctor'
          ? 'doctor_heal'
          : null;

  const eligibleTargets = players.filter((p) => {
    if (!p.isAlive) return false;
    if (role === 'doctor') return true; // Doctor can heal self
    return p.uid !== currentPlayer?.uid;
  });

  const handleConfirm = async () => {
    if (!actionType || !selectedTarget || submitting || hasSubmittedAction) return;
    setSubmitting(true);
    setError(null);
    try {
      await onSubmitNightAction(actionType, selectedTarget);
    } catch (err) {
      setError(err instanceof Error ? err.message : '행동 전송에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Night Banner */}
      <section className="glass-crimson rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-red-600/20 border border-red-500/35 flex items-center justify-center text-red-400 shrink-0">
            <Moon className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs text-red-300">
              <span className="font-mono-tabular">ROUND {room.round} · NIGHT</span>
              <span aria-hidden="true">·</span>
              <span>내 직업: {meta.title}</span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-white">도시가 어둠에 잠겼습니다</h1>
            <p className="text-xs sm:text-sm text-slate-300">
              {!isAlive
                ? '탈락한 상태입니다. 밤이 끝날 때까지 관전 모드로 대기합니다.'
                : actionType
                  ? meta.shortAbility
                  : '특별한 밤 행동이 없습니다. 날이 밝기를 기다리세요.'}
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
              <span>밤 종료</span>
            </button>
          )}
        </div>
      </section>

      {error && (
        <div className="bg-red-950/60 border border-red-500/40 rounded-xl px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Role Action Panel */}
        <div className="lg:col-span-7 glass-surface rounded-2xl p-5 sm:p-6 space-y-5">
          {!isAlive ? (
            <div className="py-10 text-center space-y-2">
              <Skull className="w-10 h-10 text-slate-500 mx-auto" />
              <p className="text-base font-semibold text-slate-200">당신은 이미 게임에서 탈락했습니다</p>
              <p className="text-sm text-slate-400">생존자들의 밤 행동이 끝날 때까지 잠시 기다려 주세요.</p>
            </div>
          ) : !actionType ? (
            <div className="py-10 text-center space-y-2">
              <Moon className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-base font-semibold text-white">시민은 밤 동안 대기합니다</p>
              <p className="text-sm text-slate-400">
                동이 트면 지난밤의 사건 결과를 바탕으로 마피아를 추리하세요.
              </p>
            </div>
          ) : hasSubmittedAction ? (
            <div className="py-10 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-emerald-400 mx-auto" />
              <p className="text-base font-semibold text-white">이번 밤 행동이 서버에 기록되었습니다</p>
              <p className="text-sm text-slate-400">타이머가 종료되면 자동으로 결과가 반영됩니다.</p>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                <h2 className="text-base font-bold text-white inline-flex items-center gap-2">
                  {role === 'mafia' && <Skull className="w-4 h-4 text-red-400" />}
                  {role === 'police' && <Search className="w-4 h-4 text-amber-300" />}
                  {role === 'doctor' && <HeartPulse className="w-4 h-4 text-sky-300" />}
                  <span>
                    {role === 'mafia'
                      ? '제거할 대상 선택'
                      : role === 'police'
                        ? '조사할 용의자 선택'
                        : '보호할 대상 선택'}
                  </span>
                </h2>
                <span className="text-xs text-slate-400">1회 선택 후 변경 불가</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {eligibleTargets.map((p) => {
                  const selected = selectedTarget === p.uid;
                  return (
                    <button
                      key={p.uid}
                      type="button"
                      onClick={() => setSelectedTarget(p.uid)}
                      className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
                        selected
                          ? 'bg-red-600/20 border-red-500 text-white'
                          : 'bg-slate-950/60 border-white/10 hover:border-white/25 text-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-bold truncate">
                          {p.nickname}
                          {p.uid === currentPlayer?.uid ? ' (본인)' : ''}
                        </span>
                        <span className="text-xs text-slate-400">
                          {selected ? '선택됨' : '선택'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={!selectedTarget || submitting}
                onClick={() => void handleConfirm()}
                className="w-full h-12 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white font-semibold transition-colors cursor-pointer"
              >
                {submitting ? '전송 중...' : '대상 확정하기'}
              </button>
            </>
          )}

          {/* Police Investigation Log */}
          {role === 'police' && (
            <div className="pt-4 border-t border-white/10 space-y-2.5">
              <p className="text-xs font-semibold text-amber-300">비밀 수사 기록 (경찰 전용)</p>
              {policeIntel.length === 0 ? (
                <p className="text-xs text-slate-400">아직 완료된 조사 결과가 없습니다.</p>
              ) : (
                <div className="space-y-2">
                  {policeIntel.map((intel) => (
                    <div
                      key={intel.intelId}
                      className="bg-slate-950/70 border border-white/10 rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs"
                    >
                      <span className="text-slate-200">
                        <strong className="font-mono-tabular text-slate-400 mr-2">R{intel.round}</strong>
                        {intel.targetNickname}
                      </span>
                      <span className={intel.isMafia ? 'text-red-400 font-bold' : 'text-emerald-400 font-semibold'}>
                        {intel.isMafia ? '마피아입니다' : '마피아가 아닙니다'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right: Mafia Secret Chat OR Night Status */}
        <div className="lg:col-span-5">
          {role === 'mafia' ? (
            <ChatPanel
              title="마피아 비밀 채널"
              accent="crimson"
              messages={mafiaMessages.map((m) => ({
                ...m,
                channel: 'public',
              }))}
              currentUid={currentPlayer?.uid || ''}
              canSend={isAlive}
              disabledReason="탈락한 마피아는 채팅할 수 없습니다"
              onSendMessage={onSendMafiaMessage}
            />
          ) : (
            <div className="glass-surface rounded-2xl p-6 space-y-4">
              <h3 className="text-base font-bold text-white">생존자 현황</h3>
              <div className="space-y-2">
                {players.map((p) => (
                  <div
                    key={p.uid}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-950/60 border border-white/10 text-sm"
                  >
                    <span className={p.isAlive ? 'text-slate-100 font-medium' : 'text-slate-500 line-through'}>
                      {p.nickname}
                    </span>
                    <span className="text-xs text-slate-400">
                      {!p.isAlive ? '탈락' : p.hasActed ? '행동 완료' : '대기 중'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

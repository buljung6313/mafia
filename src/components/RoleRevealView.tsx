import React, { useState } from 'react';
import { Eye, EyeOff, FastForward, Shield } from 'lucide-react';
import { PlayerSecret, ROLE_METADATA, Room } from '../types/game';

interface RoleRevealViewProps {
  room: Room;
  secret: PlayerSecret | null;
  secondsLeft: number;
  isHost: boolean;
  onAdvancePhase: () => Promise<void>;
}

export const RoleRevealView: React.FC<RoleRevealViewProps> = ({
  room,
  secret,
  secondsLeft,
  isHost,
  onAdvancePhase,
}) => {
  const [revealed, setRevealed] = useState(true);
  const [imgError, setImgError] = useState(false);

  const meta = secret ? ROLE_METADATA[secret.role] : null;

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-10 sm:py-16 space-y-6 text-center">
      <div className="space-y-2">
        <p className="text-xs font-medium text-red-400 font-mono-tabular">
          ROUND {room.round} · 시작까지 {secondsLeft}초
        </p>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-white">당신의 비밀 직업</h1>
        <p className="text-sm text-slate-400">
          직업 정보는 오직 본인에게만 암호화된 문서로 공개됩니다. 주변 화면 노출에 주의하세요.
        </p>
      </div>

      {!meta || !secret ? (
        <div className="glass-surface rounded-2xl p-10 text-sm text-slate-300">
          비밀 직업 문서를 복호화하는 중입니다...
        </div>
      ) : (
        <div className={`glass-surface rounded-2xl overflow-hidden border ${meta.accentBorder} text-left`}>
          <div className="relative h-72 sm:h-80 bg-slate-950 overflow-hidden">
            {revealed ? (
              !imgError ? (
                <img
                  src={meta.image}
                  alt={meta.title}
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-slate-900 to-slate-950 flex items-center justify-center">
                  <Shield className="w-16 h-16 text-slate-500" />
                </div>
              )
            ) : (
              <div className="w-full h-full bg-slate-950 flex flex-col items-center justify-center gap-2 text-slate-400">
                <EyeOff className="w-10 h-10" />
                <span className="text-sm">직업 카드 가려짐</span>
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#080d1d] via-[#080d1d]/30 to-transparent" />
            <button
              type="button"
              onClick={() => setRevealed((v) => !v)}
              className="absolute top-4 right-4 px-3 py-1.5 rounded-lg bg-black/60 hover:bg-black/80 backdrop-blur-md border border-white/15 text-xs text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {revealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{revealed ? '화면 가리기' : '직업 보기'}</span>
            </button>

            {revealed && (
              <div className="absolute bottom-4 left-5 right-5">
                <p className={`text-xs font-semibold ${meta.accentText}`}>{meta.teamLabel}</p>
                <h2 className="text-3xl font-extrabold text-white">{meta.title}</h2>
              </div>
            )}
          </div>

          <div className="p-6 space-y-4">
            {revealed ? (
              <>
                <p className="text-sm font-medium text-white">{meta.shortAbility}</p>
                <p className="text-sm text-slate-300 leading-relaxed">{meta.description}</p>
                {secret.role === 'mafia' && (
                  <div className="bg-red-950/35 border border-red-500/30 rounded-xl p-3.5 space-y-1">
                    <p className="text-xs font-semibold text-red-300">동료 마피아 정보</p>
                    <p className="text-sm text-slate-100">
                      {secret.fellowMafia.length > 0
                        ? secret.fellowMafia.map((m) => m.nickname).join(', ')
                        : '이번 판의 유일한 마피아입니다.'}
                    </p>
                  </div>
                )}
              </>
            ) : (
              <p className="text-sm text-slate-400 text-center py-2">
                우측 상단 버튼을 눌러 직업을 다시 확인할 수 있습니다.
              </p>
            )}
          </div>
        </div>
      )}

      {isHost && (
        <button
          type="button"
          onClick={() => void onAdvancePhase()}
          className="px-5 py-3 rounded-xl bg-red-600 hover:bg-red-500 text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer"
        >
          <FastForward className="w-4 h-4" />
          <span>바로 첫 번째 밤 시작</span>
        </button>
      )}
    </div>
  );
};

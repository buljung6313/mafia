import React, { useState } from 'react';
import { ArrowRight, History, KeyRound, Plus, RotateCcw, Shield } from 'lucide-react';
import { ROLE_METADATA, Role } from '../types/game';
import { AppRoute } from './TopNav';

interface MainViewProps {
  nickname: string;
  activeRoomId: string;
  onNavigate: (route: AppRoute) => void;
  onRejoinActiveRoom: () => Promise<void>;
  onDismissActiveRoom: () => Promise<void>;
  onOpenNickname: () => void;
}

const ROLE_ORDER: Role[] = ['mafia', 'police', 'doctor', 'citizen'];

export const MainView: React.FC<MainViewProps> = ({
  nickname,
  activeRoomId,
  onNavigate,
  onRejoinActiveRoom,
  onDismissActiveRoom,
  onOpenNickname,
}) => {
  const [heroError, setHeroError] = useState(false);
  const [roleErrors, setRoleErrors] = useState<Record<string, boolean>>({});
  const [rejoining, setRejoining] = useState(false);

  const handleRejoin = async () => {
    setRejoining(true);
    try {
      await onRejoinActiveRoom();
    } finally {
      setRejoining(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-14">
      {activeRoomId && (
        <section className="glass-crimson rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-sm font-semibold text-white">진행 중인 게임 세션이 감지되었습니다</p>
            <p className="text-xs sm:text-sm text-slate-300">
              새로고침 또는 연결 끊김 이전의 방으로 즉시 복귀할 수 있습니다.
            </p>
          </div>
          <div className="flex items-center gap-3 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => void handleRejoin()}
              disabled={rejoining}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-sm font-semibold transition-colors inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{rejoining ? '복구 중...' : '방으로 재접속'}</span>
            </button>
            <button
              type="button"
              onClick={() => void onDismissActiveRoom()}
              className="px-4 py-2.5 rounded-xl bg-slate-900/80 hover:bg-slate-800 border border-white/10 text-slate-300 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              무시
            </button>
          </div>
        </section>
      )}

      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <div className="space-y-3">
            <p className="text-xs sm:text-sm font-medium text-red-400">
              실시간 멀티플레이어 추리 게임 · 4~12인 지원
            </p>
            <h1 className="text-3xl sm:text-5xl font-extrabold text-white tracking-tight leading-[1.15]">
              어둠 속에서 진실을 가려내라
            </h1>
            <p className="text-base text-slate-300 leading-relaxed max-w-xl">
              6자리 초대 코드로 친구들과 즉시 한 방에 모여 비밀 직업을 배정받으세요. 밤의 은밀한 작전부터 낮의 치열한 심리전과 투표까지 모든 상태가 실시간으로 동기화됩니다.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('create')}
              className="h-12 px-6 rounded-xl bg-red-600 hover:bg-red-500 active:scale-[0.99] text-white font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>새 방 만들기</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('join')}
              className="h-12 px-6 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/15 text-slate-100 font-semibold transition-all inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <KeyRound className="w-4 h-4" />
              <span>6자리 코드로 입장</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-400 pt-2">
            <button
              type="button"
              onClick={onOpenNickname}
              className="hover:text-white transition-colors cursor-pointer"
            >
              현재 닉네임: <strong className="text-slate-200">{nickname || '미설정'}</strong>
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="inline-flex items-center gap-1.5 hover:text-white transition-colors cursor-pointer"
            >
              <History className="w-3.5 h-3.5" />
              <span>내 게임 기록 보기</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-6">
          <div className="relative h-72 sm:h-96 lg:h-full min-h-[320px] rounded-2xl overflow-hidden border border-white/10 bg-slate-950">
            {!heroError ? (
              <img
                src="/src/assets/images/mafia_hero_noir_1797474377482.jpg"
                alt="밤의 도시와 마피아 비밀 문서"
                referrerPolicy="no-referrer"
                onError={() => setHeroError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-slate-900 via-[#0a0f24] to-red-950/60 flex items-center justify-center p-8">
                <Shield className="w-16 h-16 text-red-500/60" />
              </div>
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-[#050814] via-[#050814]/35 to-transparent" />
            <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs text-red-300 font-medium">비밀 신원 보호 시스템</p>
                <p className="text-sm sm:text-base font-semibold text-white">
                  모든 직업과 밤 행동은 보안 규칙으로 분리 저장됩니다
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('join')}
                aria-label="방 입장으로 이동"
                className="w-10 h-10 rounded-xl bg-white/10 hover:bg-red-600 backdrop-blur-md flex items-center justify-center text-white transition-colors shrink-0 cursor-pointer"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Role Cards Grid */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-white/10 pb-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-bold text-white">직업 도감</h2>
            <p className="text-sm text-slate-400">
              참가 인원에 맞춰 마피아, 경찰, 의사, 시민이 자동으로 배정됩니다.
            </p>
          </div>
          <p className="text-xs text-slate-400">
            승리 조건 · 마피아 전원 제거 시 시민 승리 · 마피아 수 ≥ 시민 수 시 마피아 승리
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {ROLE_ORDER.map((roleKey) => {
            const meta = ROLE_METADATA[roleKey];
            const hasErr = roleErrors[roleKey];
            return (
              <article
                key={roleKey}
                className="glass-surface rounded-2xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-1"
              >
                <div className="aspect-[3/4] relative bg-slate-950 overflow-hidden">
                  {!hasErr ? (
                    <img
                      src={meta.image}
                      alt={meta.title}
                      referrerPolicy="no-referrer"
                      onError={() => setRoleErrors((prev) => ({ ...prev, [roleKey]: true }))}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-b from-slate-900 to-slate-950 flex items-center justify-center">
                      <Shield className="w-12 h-12 text-slate-600" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#080d1d] via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-4 right-4">
                    <p className={`text-xs font-medium ${meta.accentText}`}>{meta.teamLabel}</p>
                    <h3 className="text-xl font-bold text-white">{meta.title}</h3>
                  </div>
                </div>
                <div className="p-4 space-y-1.5 flex-1">
                  <p className="text-sm font-medium text-slate-100">{meta.shortAbility}</p>
                  <p className="text-xs text-slate-400 leading-relaxed">{meta.description}</p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Mobile Bottom Quick Nav */}
      <div className="md:hidden grid grid-cols-3 gap-2 pt-2">
        <button
          type="button"
          onClick={() => onNavigate('create')}
          className="py-3 rounded-xl glass-surface text-xs font-semibold text-white text-center cursor-pointer"
        >
          방 만들기
        </button>
        <button
          type="button"
          onClick={() => onNavigate('join')}
          className="py-3 rounded-xl glass-surface text-xs font-semibold text-white text-center cursor-pointer"
        >
          방 입장
        </button>
        <button
          type="button"
          onClick={() => onNavigate('history')}
          className="py-3 rounded-xl glass-surface text-xs font-semibold text-white text-center cursor-pointer"
        >
          게임 기록
        </button>
      </div>
    </div>
  );
};

import React from 'react';
import { Volume2, VolumeX } from 'lucide-react';

export type AppRoute = 'main' | 'create' | 'join' | 'history';

interface TopNavProps {
  activeRoute: AppRoute;
  inRoom: boolean;
  nickname: string;
  muted: boolean;
  onNavigate: (route: AppRoute) => void;
  onOpenNickname: () => void;
  onToggleMute: () => void;
}

export const TopNav: React.FC<TopNavProps> = ({
  activeRoute,
  inRoom,
  nickname,
  muted,
  onNavigate,
  onOpenNickname,
  onToggleMute,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050814]/85 backdrop-blur-xl">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
        <button
          type="button"
          onClick={() => onNavigate('main')}
          className="font-display text-lg sm:text-xl font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
        >
          Shadow Syndicate
        </button>

        {!inRoom ? (
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={() => onNavigate('main')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeRoute === 'main' ? 'text-white underline underline-offset-8 decoration-red-500' : 'hover:text-white'
              }`}
            >
              홈
            </button>
            <button
              type="button"
              onClick={() => onNavigate('create')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeRoute === 'create' ? 'text-white underline underline-offset-8 decoration-red-500' : 'hover:text-white'
              }`}
            >
              방 만들기
            </button>
            <button
              type="button"
              onClick={() => onNavigate('join')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeRoute === 'join' ? 'text-white underline underline-offset-8 decoration-red-500' : 'hover:text-white'
              }`}
            >
              방 입장
            </button>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeRoute === 'history' ? 'text-white underline underline-offset-8 decoration-red-500' : 'hover:text-white'
              }`}
            >
              게임 기록
            </button>
          </nav>
        ) : (
          <div className="hidden md:flex items-center gap-3 text-xs text-slate-400">
            <span>실시간 동기화 중</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={onToggleMute}
              className="hover:text-white transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span>{muted ? '음소거' : '효과음 켜짐'}</span>
            </button>
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenNickname}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {nickname ? `${nickname} · 변경` : '닉네임 설정'}
          </button>
        </div>
      </div>
    </header>
  );
};

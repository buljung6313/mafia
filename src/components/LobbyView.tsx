import React, { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Link2,
  LogOut,
  Play,
  Settings,
  UserMinus,
  UserPlus,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { PublicPlayer, Room, RoomMessage, RoomSettings } from '../types/game';
import { ChatPanel } from './ChatPanel';

interface LobbyViewProps {
  room: Room;
  players: PublicPlayer[];
  messages: RoomMessage[];
  currentUid: string;
  onLeave: () => Promise<void>;
  onStartGame: () => Promise<void>;
  onUpdateSettings: (settings: RoomSettings) => Promise<void>;
  onKickPlayer: (targetUid: string, targetNickname: string) => Promise<void>;
  onTransferHost: (targetUid: string, targetNickname: string) => Promise<void>;
  onSendMessage: (text: string) => Promise<void>;
  onSendReaction: (emoji: string) => Promise<void>;
}

export const LobbyView: React.FC<LobbyViewProps> = ({
  room,
  players,
  messages,
  currentUid,
  onLeave,
  onStartGame,
  onUpdateSettings,
  onKickPlayer,
  onTransferHost,
  onSendMessage,
  onSendReaction,
}) => {
  const isHost = room.hostId === currentUid;
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [draftSettings, setDraftSettings] = useState<RoomSettings>(room.settings);
  const [starting, setStarting] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.roomCode);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyInviteLink = async () => {
    try {
      const url = `${window.location.origin}/?room=${room.roomCode}`;
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleStart = async () => {
    setStarting(true);
    setError(null);
    try {
      await onStartGame();
    } catch (err) {
      setError(err instanceof Error ? err.message : '게임 시작에 실패했습니다.');
    } finally {
      setStarting(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    try {
      await onUpdateSettings(draftSettings);
      setShowSettings(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : '설정 저장에 실패했습니다.');
    } finally {
      setSavingSettings(false);
    }
  };

  const now = Date.now();

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* Room Header Card */}
      <section className="glass-surface rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span>대기실</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              인원 {players.length} / {room.settings.maxPlayers}명
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">매치 #{room.matchNumber}</span>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white font-mono-tabular tracking-[0.18em]">
              {room.roomCode}
            </h1>
            <button
              type="button"
              onClick={() => void handleCopyCode()}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? '코드 복사됨' : '코드 복사'}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleCopyInviteLink()}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/10 text-xs font-medium text-slate-200 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>{copiedLink ? '링크 복사됨' : '초대 링크'}</span>
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isHost && (
            <button
              type="button"
              onClick={() => {
                setDraftSettings(room.settings);
                setShowSettings((v) => !v);
              }}
              className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-sm font-medium text-slate-100 inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-4 h-4" />
              <span>게임 설정</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => void onLeave()}
            className="h-11 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 border border-white/10 text-sm font-medium text-slate-300 hover:text-white inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            <span>방 나가기</span>
          </button>
          {isHost && (
            <button
              type="button"
              disabled={starting || players.length < 4}
              onClick={() => void handleStart()}
              className="h-11 px-6 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-45 text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4" />
              <span>{starting ? '배정 중...' : '게임 시작'}</span>
            </button>
          )}
        </div>
      </section>

      {error && (
        <div className="bg-red-950/60 border border-red-500/40 rounded-xl px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {isHost && showSettings && (
        <form onSubmit={handleSaveSettings} className="glass-surface rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-white">방 설정 변경</h2>
            <span className="text-xs text-slate-400">저장 즉시 모든 플레이어에게 반영됩니다</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-slate-300">최대 인원</span>
              <input
                type="number"
                min={Math.max(4, players.length)}
                max={12}
                value={draftSettings.maxPlayers}
                onChange={(e) => setDraftSettings((s) => ({ ...s, maxPlayers: Number(e.target.value) || 4 }))}
                className="w-full h-10 bg-slate-950 border border-white/15 rounded-lg px-3 text-sm font-mono-tabular text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">마피아</span>
              <input
                type="number"
                min={1}
                max={4}
                value={draftSettings.mafiaCount}
                onChange={(e) => setDraftSettings((s) => ({ ...s, mafiaCount: Number(e.target.value) || 1 }))}
                className="w-full h-10 bg-slate-950 border border-white/15 rounded-lg px-3 text-sm font-mono-tabular text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">경찰</span>
              <input
                type="number"
                min={0}
                max={2}
                value={draftSettings.policeCount}
                onChange={(e) => setDraftSettings((s) => ({ ...s, policeCount: Number(e.target.value) || 0 }))}
                className="w-full h-10 bg-slate-950 border border-white/15 rounded-lg px-3 text-sm font-mono-tabular text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">의사</span>
              <input
                type="number"
                min={0}
                max={2}
                value={draftSettings.doctorCount}
                onChange={(e) => setDraftSettings((s) => ({ ...s, doctorCount: Number(e.target.value) || 0 }))}
                className="w-full h-10 bg-slate-950 border border-white/15 rounded-lg px-3 text-sm font-mono-tabular text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">밤(초)</span>
              <input
                type="number"
                min={15}
                max={120}
                value={draftSettings.nightDuration}
                onChange={(e) => setDraftSettings((s) => ({ ...s, nightDuration: Number(e.target.value) || 30 }))}
                className="w-full h-10 bg-slate-950 border border-white/15 rounded-lg px-3 text-sm font-mono-tabular text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">낮(초)</span>
              <input
                type="number"
                min={20}
                max={300}
                value={draftSettings.dayDuration}
                onChange={(e) => setDraftSettings((s) => ({ ...s, dayDuration: Number(e.target.value) || 90 }))}
                className="w-full h-10 bg-slate-950 border border-white/15 rounded-lg px-3 text-sm font-mono-tabular text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-slate-300">투표(초)</span>
              <input
                type="number"
                min={15}
                max={120}
                value={draftSettings.voteDuration}
                onChange={(e) => setDraftSettings((s) => ({ ...s, voteDuration: Number(e.target.value) || 30 }))}
                className="w-full h-10 bg-slate-950 border border-white/15 rounded-lg px-3 text-sm font-mono-tabular text-white"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowSettings(false)}
              className="px-4 py-2 rounded-lg bg-slate-900 text-xs font-medium text-slate-300 cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={savingSettings}
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-xs font-semibold text-white cursor-pointer"
            >
              {savingSettings ? '저장 중...' : '설정 적용'}
            </button>
          </div>
        </form>
      )}

      {/* Main Split: Player Roster + Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 glass-surface rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3.5">
            <h2 className="text-base font-bold text-white">참가자 목록</h2>
            <p className="text-xs text-slate-400">
              {players.length < 4
                ? `게임 시작까지 최소 ${4 - players.length}명 더 필요합니다`
                : '최소 인원 충족 · 시작 가능'}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {players.map((p) => {
              const isMe = p.uid === currentUid;
              const showReaction = p.lastReaction && p.lastReactionAt && now - p.lastReactionAt < 5000;
              return (
                <div
                  key={p.uid}
                  className={`rounded-xl p-4 border transition-colors ${
                    isMe
                      ? 'bg-red-950/20 border-red-500/35'
                      : 'bg-slate-950/60 border-white/10'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white truncate">{p.nickname}</span>
                        {isMe && <span className="text-[11px] text-red-300 font-medium">(나)</span>}
                        {p.isHost && (
                          <span className="inline-flex items-center gap-1 text-[11px] text-amber-300 font-medium">
                            <Crown className="w-3.5 h-3.5" />
                            <span>방장</span>
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs">
                        {p.isConnected ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <Wifi className="w-3.5 h-3.5" />
                            <span>접속 중</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-slate-400">
                            <WifiOff className="w-3.5 h-3.5" />
                            <span>연결 끊김</span>
                          </span>
                        )}
                      </div>
                    </div>

                    {showReaction && (
                      <span className="text-xl leading-none animate-bounce">{p.lastReaction}</span>
                    )}
                  </div>

                  {isHost && !isMe && (
                    <div className="flex items-center gap-2 mt-3 pt-2.5 border-t border-white/10">
                      <button
                        type="button"
                        onClick={() => void onTransferHost(p.uid, p.nickname)}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-[11px] font-medium text-slate-200 inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <UserPlus className="w-3 h-3" />
                        <span>방장 위임</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void onKickPlayer(p.uid, p.nickname)}
                        className="py-1.5 px-2.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-[11px] font-medium text-red-300 inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                      >
                        <UserMinus className="w-3 h-3" />
                        <span>강퇴</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="bg-slate-950/50 border border-white/10 rounded-xl p-4 text-xs text-slate-300 flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span>현재 규칙:</span>
            <span>마피아 {room.settings.mafiaCount}</span>
            <span aria-hidden="true">·</span>
            <span>경찰 {room.settings.policeCount}</span>
            <span aria-hidden="true">·</span>
            <span>의사 {room.settings.doctorCount}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">
              밤 {room.settings.nightDuration}s / 낮 {room.settings.dayDuration}s / 투표 {room.settings.voteDuration}s
            </span>
          </div>
        </div>

        <div className="lg:col-span-5">
          <ChatPanel
            title="대기실 실시간 채팅"
            messages={messages}
            currentUid={currentUid}
            canSend={true}
            onSendMessage={onSendMessage}
            onSendReaction={onSendReaction}
          />
        </div>
      </div>
    </div>
  );
};

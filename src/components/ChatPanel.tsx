import React, { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { MESSAGE_MAX, REACTION_EMOJIS, RoomMessage } from '../types/game';

interface ChatPanelProps {
  title: string;
  messages: RoomMessage[];
  currentUid: string;
  canSend: boolean;
  disabledReason?: string;
  onSendMessage: (text: string) => Promise<void>;
  onSendReaction?: (emoji: string) => Promise<void>;
  accent?: 'default' | 'crimson';
}

export const ChatPanel: React.FC<ChatPanelProps> = ({
  title,
  messages,
  currentUid,
  canSend,
  disabledReason,
  onSendMessage,
  onSendReaction,
  accent = 'default',
}) => {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSend || sending || !text.trim()) return;
    setSending(true);
    try {
      await onSendMessage(text.trim());
      setText('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className={`rounded-2xl flex flex-col h-[380px] sm:h-[440px] ${
        accent === 'crimson' ? 'glass-crimson' : 'glass-surface'
      }`}
    >
      <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-slate-100">{title}</h3>
        {onSendReaction && (
          <div className="flex items-center gap-1">
            {REACTION_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => void onSendReaction(emoji)}
                className="w-8 h-8 rounded-lg hover:bg-white/10 active:scale-95 transition-transform flex items-center justify-center text-base cursor-pointer"
                title={`${emoji} 감정 표현`}
              >
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
        {messages.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8">아직 대화가 없습니다.</p>
        ) : (
          messages.map((msg) => {
            if (msg.channel === 'system') {
              return (
                <div
                  key={msg.messageId}
                  className="text-xs text-amber-200/90 bg-amber-500/10 border border-amber-400/20 rounded-lg px-3 py-1.5 text-center"
                >
                  {msg.text}
                </div>
              );
            }
            const isMine = msg.senderId === currentUid;
            return (
              <div
                key={msg.messageId}
                className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
              >
                <span className="text-[11px] text-slate-400 mb-0.5 px-1">
                  {msg.senderNickname}
                  {msg.channel === 'dead' ? ' · 관전' : ''}
                </span>
                <div
                  className={`max-w-[85%] rounded-xl px-3.5 py-2 text-sm leading-snug break-words ${
                    isMine
                      ? 'bg-red-600/80 text-white'
                      : 'bg-slate-900/90 border border-white/10 text-slate-100'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSubmit} className="p-3 border-t border-white/10 flex items-center gap-2">
        <input
          type="text"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MESSAGE_MAX}
          disabled={!canSend || sending}
          placeholder={canSend ? '메시지를 입력하세요...' : disabledReason || '지금은 입력할 수 없습니다'}
          className="flex-1 min-w-0 bg-slate-950/75 border border-white/10 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-red-500/60 disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={!canSend || sending || !text.trim()}
          className="h-10 px-4 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-40 text-white text-sm font-semibold transition-colors inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
        >
          <Send className="w-4 h-4" />
          <span className="hidden sm:inline">전송</span>
        </button>
      </form>
    </div>
  );
};

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithPopup,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  limitToLast,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { AuthGate } from './components/AuthGate';
import { CreateRoomView } from './components/CreateRoomView';
import { DayView } from './components/DayView';
import { HistoryView } from './components/HistoryView';
import { JoinRoomView } from './components/JoinRoomView';
import { LobbyView } from './components/LobbyView';
import { MainView } from './components/MainView';
import { NicknameModal } from './components/NicknameModal';
import { NightView } from './components/NightView';
import { ResultView } from './components/ResultView';
import { RoleRevealView } from './components/RoleRevealView';
import { AppRoute, TopNav } from './components/TopNav';
import { VoteView } from './components/VoteView';
import { soundEngine } from './lib/audio';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  advancePhase,
  attemptRejoinRoom,
  clearActiveRoom,
  createRoom,
  getUserProfile,
  heartbeatPresence,
  joinRoomByCode,
  kickPlayer,
  leaveRoom,
  restartGame,
  saveUserProfile,
  sendMafiaMessage,
  sendReaction,
  sendRoomMessage,
  startGame,
  submitNightAction,
  submitVote,
  transferHost,
  updateRoomSettings,
} from './services/mafiaService';
import {
  ActionType,
  GameAction,
  MafiaMessage,
  PlayerSecret,
  PoliceIntel,
  PublicPlayer,
  Room,
  RoomMessage,
  RoomSettings,
} from './types/game';

const NICKNAME_STORAGE_KEY = 'shadow_syndicate_nickname';
const ACTIVE_ROOM_SESSION_KEY = 'shadow_syndicate_room';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [nickname, setNickname] = useState<string>(() => {
    try {
      return localStorage.getItem(NICKNAME_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [showNicknameModal, setShowNicknameModal] = useState(false);

  const [route, setRoute] = useState<AppRoute>('main');
  const [prefillCode, setPrefillCode] = useState<string>('');
  const [savedActiveRoomId, setSavedActiveRoomId] = useState<string>('');
  const [currentRoomId, setCurrentRoomId] = useState<string>('');
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);
  const [muted, setMuted] = useState<boolean>(() => soundEngine.isMuted());

  // Live Firestore room state
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<PublicPlayer[]>([]);
  const [secret, setSecret] = useState<PlayerSecret | null>(null);
  const [policeIntel, setPoliceIntel] = useState<PoliceIntel[]>([]);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [mafiaMessages, setMafiaMessages] = useState<MafiaMessage[]>([]);
  const [roundVotes, setRoundVotes] = useState<GameAction[]>([]);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);

  const advancingRef = useRef<string>('');
  const prevPhaseRef = useRef<string>('');

  const attemptAnonymousAuth = useCallback(async () => {
    setAuthLoading(true);
    setAuthErrorCode(null);
    try {
      await signInAnonymously(auth);
    } catch (err) {
      const code = (err as { code?: string })?.code || 'auth/unknown';
      setAuthErrorCode(code);
      setAuthLoading(false);
    }
  }, []);

  const handleGoogleFallback = useCallback(async () => {
    setAuthLoading(true);
    setAuthErrorCode(null);
    try {
      await signInWithPopup(auth, new GoogleAuthProvider());
    } catch (err) {
      const code = (err as { code?: string })?.code || 'auth/popup-failed';
      setAuthErrorCode(code);
      setAuthLoading(false);
    }
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        setUser(fbUser);
        setAuthReady(true);
        setAuthLoading(false);
        setAuthErrorCode(null);
      } else {
        setUser(null);
        setAuthReady(false);
        void attemptAnonymousAuth();
      }
    });
    return unsub;
  }, [attemptAnonymousAuth]);

  // URL ?room=XXXXXX check & profile hydration + auto-reconnect after refresh
  useEffect(() => {
    if (!authReady || !user) return;

    const params = new URLSearchParams(window.location.search);
    const urlCode = params.get('room');
    if (urlCode && /^[0-9]{6}$/.test(urlCode)) {
      setPrefillCode(urlCode);
      setRoute('join');
    }

    let active = true;
    void (async () => {
      const profile = await getUserProfile(user.uid);
      if (!active) return;

      if (profile?.nickname) {
        setNickname(profile.nickname);
        try {
          localStorage.setItem(NICKNAME_STORAGE_KEY, profile.nickname);
        } catch {
          // ignore
        }
      } else if (!nickname) {
        setShowNicknameModal(true);
      }

      const sessionRoomId = sessionStorage.getItem(ACTIVE_ROOM_SESSION_KEY) || '';
      const targetRoomId = sessionRoomId || profile?.activeRoomId || '';
      if (targetRoomId && !urlCode) {
        setSavedActiveRoomId(targetRoomId);
        // Auto-recover active session immediately on page refresh
        if (sessionRoomId) {
          const ok = await attemptRejoinRoom(user.uid, sessionRoomId);
          if (active && ok) {
            setCurrentRoomId(sessionRoomId);
            setSavedActiveRoomId('');
          }
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [authReady, user]); // eslint-disable-line react-hooks/exhaustive-deps

  // Room + Players + Public Messages Snapshot Listeners
  useEffect(() => {
    if (!authReady || !user || !currentRoomId) {
      setRoom(null);
      setPlayers([]);
      setSecret(null);
      setPoliceIntel([]);
      setMessages([]);
      setMafiaMessages([]);
      setRoundVotes([]);
      return;
    }

    try {
      sessionStorage.setItem(ACTIVE_ROOM_SESSION_KEY, currentRoomId);
    } catch {
      // ignore
    }

    const roomRef = doc(db, 'rooms', currentRoomId);
    const unsubRoom = onSnapshot(
      roomRef,
      (snap) => {
        if (!snap.exists()) {
          setCurrentRoomId('');
          setSavedActiveRoomId('');
          try {
            sessionStorage.removeItem(ACTIVE_ROOM_SESSION_KEY);
          } catch {
            // ignore
          }
          void clearActiveRoom(user.uid);
          setBannerNotice('방이 종료되었거나 더 이상 존재하지 않습니다.');
          return;
        }
        const data = snap.data() as Room;
        if (!data.playerIds.includes(user.uid)) {
          setCurrentRoomId('');
          setSavedActiveRoomId('');
          try {
            sessionStorage.removeItem(ACTIVE_ROOM_SESSION_KEY);
          } catch {
            // ignore
          }
          void clearActiveRoom(user.uid);
          setBannerNotice('방에서 퇴장되었습니다.');
          return;
        }
        setRoom(data);
      },
      (err) => handleFirestoreError(err, OperationType.GET, `rooms/${currentRoomId}`),
    );

    const playersQ = query(
      collection(db, 'rooms', currentRoomId, 'players'),
      orderBy('joinedAt', 'asc'),
      limit(20),
    );
    const unsubPlayers = onSnapshot(
      playersQ,
      (snap) => {
        setPlayers(snap.docs.map((d) => d.data() as PublicPlayer));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${currentRoomId}/players`),
    );

    const msgQ = query(
      collection(db, 'rooms', currentRoomId, 'messages'),
      orderBy('createdAt', 'asc'),
      limitToLast(60),
    );
    const unsubMessages = onSnapshot(
      msgQ,
      (snap) => {
        setMessages(snap.docs.map((d) => d.data() as RoomMessage));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, `rooms/${currentRoomId}/messages`),
    );

    return () => {
      unsubRoom();
      unsubPlayers();
      unsubMessages();
    };
  }, [authReady, user, currentRoomId]);

  // Secret role listener (active only while room is playing)
  useEffect(() => {
    if (!authReady || !user || !currentRoomId || room?.status !== 'playing') {
      if (room?.status === 'waiting') setSecret(null);
      return;
    }

    const secretRef = doc(db, 'rooms', currentRoomId, 'playerSecrets', user.uid);
    const unsub = onSnapshot(
      secretRef,
      (snap) => {
        if (snap.exists()) {
          setSecret(snap.data() as PlayerSecret);
        }
      },
      (err) =>
        handleFirestoreError(err, OperationType.GET, `rooms/${currentRoomId}/playerSecrets/${user.uid}`),
    );
    return unsub;
  }, [authReady, user, currentRoomId, room?.status]);

  // Police private intel listener
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !currentRoomId ||
      room?.status !== 'playing' ||
      secret?.role !== 'police'
    ) {
      setPoliceIntel([]);
      return;
    }

    const q = query(
      collection(db, 'rooms', currentRoomId, 'policeIntel'),
      where('policeUid', '==', user.uid),
      limit(40),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as PoliceIntel)
          .filter((item) => item.matchNumber === room.matchNumber)
          .sort((a, b) => a.round - b.round);
        setPoliceIntel(list);
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `rooms/${currentRoomId}/policeIntel`),
    );
    return unsub;
  }, [authReady, user, currentRoomId, room?.status, room?.matchNumber, secret?.role]);

  // Mafia secret chat listener
  useEffect(() => {
    if (
      !authReady ||
      !user ||
      !currentRoomId ||
      room?.status !== 'playing' ||
      secret?.role !== 'mafia'
    ) {
      setMafiaMessages([]);
      return;
    }

    const q = query(
      collection(db, 'rooms', currentRoomId, 'mafiaMessages'),
      orderBy('createdAt', 'asc'),
      limitToLast(40),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setMafiaMessages(snap.docs.map((d) => d.data() as MafiaMessage));
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `rooms/${currentRoomId}/mafiaMessages`),
    );
    return unsub;
  }, [authReady, user, currentRoomId, room?.status, secret?.role]);

  // Vote tally listener during vote phase
  useEffect(() => {
    if (!authReady || !user || !currentRoomId || room?.phase !== 'vote') {
      setRoundVotes([]);
      return;
    }

    const q = query(
      collection(db, 'rooms', currentRoomId, 'gameActions'),
      where('phase', '==', 'vote'),
      limit(50),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as GameAction)
          .filter((a) => a.matchNumber === room.matchNumber && a.round === room.round);
        setRoundVotes(list);
      },
      (err) =>
        handleFirestoreError(err, OperationType.LIST, `rooms/${currentRoomId}/gameActions`),
    );
    return unsub;
  }, [authReady, user, currentRoomId, room?.phase, room?.matchNumber, room?.round]);

  // Presence heartbeat & visibility reconnect
  useEffect(() => {
    if (!authReady || !user || !currentRoomId) return;

    void heartbeatPresence(currentRoomId, user.uid, true);

    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void heartbeatPresence(currentRoomId, user.uid, true);
      }
    }, 25000);

    const handleVisibility = () => {
      void heartbeatPresence(currentRoomId, user.uid, document.visibilityState === 'visible');
    };
    const handleUnload = () => {
      void heartbeatPresence(currentRoomId, user.uid, false);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('beforeunload', handleUnload);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('beforeunload', handleUnload);
    };
  }, [authReady, user, currentRoomId]);

  // Phase sound cues
  useEffect(() => {
    if (!room) {
      prevPhaseRef.current = '';
      return;
    }
    if (prevPhaseRef.current && prevPhaseRef.current !== room.phase) {
      if (room.phase === 'role_reveal') soundEngine.play('reveal');
      else if (room.phase === 'night') soundEngine.play('night');
      else if (room.phase === 'day') soundEngine.play('day');
      else if (room.phase === 'vote') soundEngine.play('vote');
      else if (room.phase === 'result') soundEngine.play('victory');
    }
    prevPhaseRef.current = room.phase;
  }, [room]);

  // Local countdown timer & Host auto-advance
  useEffect(() => {
    if (!room || room.status !== 'playing' || !room.phaseEndsAt) {
      setSecondsLeft(0);
      return;
    }

    const tick = () => {
      const rem = Math.max(0, Math.ceil((room.phaseEndsAt - Date.now()) / 1000));
      setSecondsLeft(rem);

      if (rem === 0 && user && room.hostId === user.uid) {
        const phaseKey = `${room.matchNumber}_${room.round}_${room.phase}`;
        if (advancingRef.current !== phaseKey) {
          advancingRef.current = phaseKey;
          void advancePhase(room.roomId, players).catch(() => {
            advancingRef.current = '';
          });
        }
      }
    };

    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [room, user, players]);

  // Auto-advance vote early when ALL living players have voted
  useEffect(() => {
    if (!room || !user || room.hostId !== user.uid || room.phase !== 'vote') return;
    const living = players.filter((p) => p.isAlive);
    if (living.length > 0 && living.every((p) => p.hasActed)) {
      const phaseKey = `${room.matchNumber}_${room.round}_${room.phase}_early`;
      if (advancingRef.current !== phaseKey) {
        advancingRef.current = phaseKey;
        const t = setTimeout(() => {
          void advancePhase(room.roomId, players).catch(() => {
            advancingRef.current = '';
          });
        }, 1000);
        return () => clearTimeout(t);
      }
    }
  }, [room, user, players]);

  const handleSaveNickname = async (newNick: string) => {
    if (!user) return;
    const clean = newNick.trim();
    await saveUserProfile(user.uid, clean, currentRoomId);
    setNickname(clean);
    try {
      localStorage.setItem(NICKNAME_STORAGE_KEY, clean);
    } catch {
      // ignore
    }
    setShowNicknameModal(false);
  };

  const handleCreateRoom = async (settings: RoomSettings) => {
    if (!user) return;
    if (!nickname) {
      setShowNicknameModal(true);
      return;
    }
    soundEngine.play('click');
    const { roomId } = await createRoom(user.uid, nickname, settings);
    setCurrentRoomId(roomId);
    setSavedActiveRoomId('');
    setBannerNotice(null);
  };

  const handleJoinRoom = async (roomCode: string) => {
    if (!user) return;
    if (!nickname) {
      setShowNicknameModal(true);
      return;
    }
    soundEngine.play('click');
    const roomId = await joinRoomByCode(user.uid, nickname, roomCode);
    setCurrentRoomId(roomId);
    setSavedActiveRoomId('');
    setBannerNotice(null);
    if (window.location.search.includes('room=')) {
      window.history.replaceState({}, '', '/');
    }
  };

  const handleLeaveRoom = async () => {
    if (!user || !currentRoomId) return;
    soundEngine.play('click');
    const rid = currentRoomId;
    setCurrentRoomId('');
    setSavedActiveRoomId('');
    try {
      sessionStorage.removeItem(ACTIVE_ROOM_SESSION_KEY);
    } catch {
      // ignore
    }
    await leaveRoom(user.uid, rid, nickname || '플레이어');
    setRoute('main');
  };

  const handleRejoinBanner = async () => {
    if (!user || !savedActiveRoomId) return;
    const ok = await attemptRejoinRoom(user.uid, savedActiveRoomId);
    if (ok) {
      setCurrentRoomId(savedActiveRoomId);
      setSavedActiveRoomId('');
    } else {
      setSavedActiveRoomId('');
      setBannerNotice('이전 방이 이미 종료되었습니다.');
    }
  };

  if (!authReady || !user) {
    return (
      <AuthGate
        loading={authLoading}
        errorCode={authErrorCode}
        onRetryAnonymous={() => void attemptAnonymousAuth()}
        onGoogleLogin={() => void handleGoogleFallback()}
      />
    );
  }

  const currentPlayer = players.find((p) => p.uid === user.uid);
  const isNightBg = room?.phase === 'night' || room?.phase === 'role_reveal';

  return (
    <div className={`min-h-screen flex flex-col ${isNightBg ? 'night-grid-bg' : 'noir-grid-bg'}`}>
      <TopNav
        activeRoute={route}
        inRoom={Boolean(currentRoomId && room)}
        nickname={nickname}
        muted={muted}
        onNavigate={(next) => {
          soundEngine.play('click');
          setRoute(next);
        }}
        onOpenNickname={() => setShowNicknameModal(true)}
        onToggleMute={() => setMuted(soundEngine.toggleMute())}
      />

      {bannerNotice && (
        <div className="max-w-6xl mx-auto w-full px-4 sm:px-6 pt-4">
          <div className="bg-slate-900/90 border border-white/15 rounded-xl px-4 py-3 flex items-center justify-between gap-4 text-sm text-slate-200">
            <span>{bannerNotice}</span>
            <button
              type="button"
              onClick={() => setBannerNotice(null)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              닫기
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {currentRoomId && room ? (
          <>
            {room.phase === 'lobby' && (
              <LobbyView
                room={room}
                players={players}
                messages={messages}
                currentUid={user.uid}
                onLeave={handleLeaveRoom}
                onStartGame={() => startGame(room.roomId, players)}
                onUpdateSettings={(s) => updateRoomSettings(room.roomId, s, players.length)}
                onKickPlayer={(tUid, tNick) => kickPlayer(room.roomId, tUid, tNick)}
                onTransferHost={(tUid, tNick) => transferHost(room.roomId, user.uid, tUid, tNick)}
                onSendMessage={(text) =>
                  sendRoomMessage(room.roomId, user.uid, nickname || '익명', text, 'public')
                }
                onSendReaction={(emoji) => sendReaction(room.roomId, user.uid, emoji)}
              />
            )}

            {room.phase === 'role_reveal' && (
              <RoleRevealView
                room={room}
                secret={secret}
                secondsLeft={secondsLeft}
                isHost={room.hostId === user.uid}
                onAdvancePhase={() => advancePhase(room.roomId, players)}
              />
            )}

            {room.phase === 'night' && (
              <NightView
                room={room}
                players={players}
                currentPlayer={currentPlayer}
                secret={secret}
                policeIntel={policeIntel}
                mafiaMessages={mafiaMessages}
                secondsLeft={secondsLeft}
                hasSubmittedAction={Boolean(currentPlayer?.hasActed)}
                onSubmitNightAction={(
                  actionType: Extract<ActionType, 'mafia_kill' | 'police_check' | 'doctor_heal'>,
                  targetId: string,
                ) =>
                  submitNightAction(
                    room.roomId,
                    room.matchNumber,
                    room.round,
                    user.uid,
                    actionType,
                    targetId,
                  )
                }
                onSendMafiaMessage={(text) =>
                  sendMafiaMessage(room.roomId, user.uid, nickname || '마피아', text)
                }
                onAdvancePhase={() => advancePhase(room.roomId, players)}
              />
            )}

            {room.phase === 'day' && (
              <DayView
                room={room}
                players={players}
                currentPlayer={currentPlayer}
                secret={secret}
                policeIntel={policeIntel}
                messages={messages}
                secondsLeft={secondsLeft}
                onSendMessage={(text) =>
                  sendRoomMessage(room.roomId, user.uid, nickname || '시민', text, 'public')
                }
                onSendReaction={(emoji) => sendReaction(room.roomId, user.uid, emoji)}
                onAdvancePhase={() => advancePhase(room.roomId, players)}
              />
            )}

            {room.phase === 'vote' && (
              <VoteView
                room={room}
                players={players}
                currentPlayer={currentPlayer}
                roundVotes={roundVotes}
                secondsLeft={secondsLeft}
                hasVoted={Boolean(currentPlayer?.hasActed)}
                onCastVote={(targetId) =>
                  submitVote(room.roomId, room.matchNumber, room.round, user.uid, targetId)
                }
                onAdvancePhase={() => advancePhase(room.roomId, players)}
              />
            )}

            {room.phase === 'result' && (
              <ResultView
                room={room}
                currentUid={user.uid}
                isHost={room.hostId === user.uid}
                onRestart={() => restartGame(room.roomId, players)}
                onLeave={handleLeaveRoom}
              />
            )}
          </>
        ) : (
          <>
            {route === 'main' && (
              <MainView
                nickname={nickname}
                activeRoomId={savedActiveRoomId}
                onNavigate={(next) => {
                  if ((next === 'create' || next === 'join') && !nickname) {
                    setShowNicknameModal(true);
                  }
                  setRoute(next);
                }}
                onRejoinActiveRoom={handleRejoinBanner}
                onDismissActiveRoom={async () => {
                  setSavedActiveRoomId('');
                  await clearActiveRoom(user.uid);
                }}
                onOpenNickname={() => setShowNicknameModal(true)}
              />
            )}

            {route === 'create' && (
              <CreateRoomView
                nickname={nickname || '익명'}
                onBack={() => setRoute('main')}
                onCreate={handleCreateRoom}
              />
            )}

            {route === 'join' && (
              <JoinRoomView
                initialCode={prefillCode}
                nickname={nickname || '익명'}
                onBack={() => setRoute('main')}
                onJoin={handleJoinRoom}
              />
            )}

            {route === 'history' && (
              <HistoryView uid={user.uid} onBack={() => setRoute('main')} />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-white/5 py-5 px-4 sm:px-6 text-center text-xs text-slate-500">
        Shadow Syndicate · 실시간 멀티플레이어 마피아
      </footer>

      {showNicknameModal && (
        <NicknameModal
          initialNickname={nickname}
          canDismiss={Boolean(nickname)}
          onSave={handleSaveNickname}
          onClose={() => setShowNicknameModal(false)}
        />
      )}
    </div>
  );
}

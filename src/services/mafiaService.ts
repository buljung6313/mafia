import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import {
  auth,
  db,
  functions,
  handleFirestoreError,
  OperationType,
  USE_CLOUD_FUNCTIONS,
} from '../lib/firebase';
import {
  ActionType,
  FellowMafiaMember,
  GameAction,
  GameResult,
  NICKNAME_MAX,
  NICKNAME_MIN,
  PlayerResultEntry,
  PublicPlayer,
  Role,
  Room,
  ROOM_CODE_REGEX,
  RoomSettings,
  TimelineEntry,
  UserProfile,
} from '../types/game';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now()}_${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

function generateSixDigitCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function sanitizeNickname(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ').slice(0, NICKNAME_MAX);
}

export function validateNickname(nickname: string): string | null {
  const clean = sanitizeNickname(nickname);
  if (clean.length < NICKNAME_MIN || clean.length > NICKNAME_MAX) {
    return `닉네임은 ${NICKNAME_MIN}자 이상 ${NICKNAME_MAX}자 이하여야 합니다.`;
  }
  return null;
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function computeWinner(
  players: PublicPlayer[],
  roles: Record<string, Role>,
): 'mafia' | 'citizen' | 'none' {
  let mafiaAlive = 0;
  let citizenAlive = 0;
  for (const p of players) {
    if (!p.isAlive) continue;
    const role = roles[p.uid] || 'citizen';
    if (role === 'mafia') {
      mafiaAlive += 1;
    } else {
      citizenAlive += 1;
    }
  }
  if (mafiaAlive === 0) return 'citizen';
  if (mafiaAlive >= citizenAlive) return 'mafia';
  return 'none';
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const snap = await getDoc(doc(db, 'userProfiles', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `userProfiles/${uid}`);
  }
}

export async function saveUserProfile(
  uid: string,
  nickname: string,
  activeRoomId: string,
): Promise<void> {
  const cleanNick = sanitizeNickname(nickname);
  const path = `userProfiles/${uid}`;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'userProfiles', uid);
      const snap = await tx.get(ref);
      if (snap.exists()) {
        tx.update(ref, {
          nickname: cleanNick,
          activeRoomId,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(ref, {
          uid,
          nickname: cleanNick,
          activeRoomId,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createRoom(
  uid: string,
  nickname: string,
  settings: RoomSettings,
): Promise<{ roomId: string; roomCode: string }> {
  if (USE_CLOUD_FUNCTIONS) {
    const fn = httpsCallable<
      { nickname: string; settings: RoomSettings },
      { roomId: string; roomCode: string }
    >(functions, 'createRoom');
    const res = await fn({ nickname: sanitizeNickname(nickname), settings });
    return res.data;
  }

  const cleanNick = sanitizeNickname(nickname);
  const roomId = makeId('room');

  for (let attempt = 0; attempt < 5; attempt++) {
    const roomCode = generateSixDigitCode();
    try {
      await runTransaction(db, async (tx) => {
        const codeRef = doc(db, 'roomCodes', roomCode);
        const codeSnap = await tx.get(codeRef);
        if (codeSnap.exists()) {
          throw new Error('CODE_COLLISION');
        }

        const roomRef = doc(db, 'rooms', roomId);
        const playerRef = doc(db, 'rooms', roomId, 'players', uid);
        const profileRef = doc(db, 'userProfiles', uid);
        const profileSnap = await tx.get(profileRef);

        tx.set(roomRef, {
          roomId,
          roomCode,
          hostId: uid,
          status: 'waiting',
          phase: 'lobby',
          round: 0,
          matchNumber: 1,
          phaseEndsAt: 0,
          playerIds: [uid],
          playerCount: 1,
          settings: {
            mafiaCount: Math.max(1, Math.min(4, Math.floor(settings.mafiaCount))),
            policeCount: Math.max(0, Math.min(2, Math.floor(settings.policeCount))),
            doctorCount: Math.max(0, Math.min(2, Math.floor(settings.doctorCount))),
            maxPlayers: Math.max(4, Math.min(12, Math.floor(settings.maxPlayers))),
            nightDuration: Math.max(10, Math.min(120, Math.floor(settings.nightDuration))),
            dayDuration: Math.max(20, Math.min(300, Math.floor(settings.dayDuration))),
            voteDuration: Math.max(10, Math.min(120, Math.floor(settings.voteDuration))),
          },
          winner: 'none',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.set(codeRef, {
          roomCode,
          roomId,
          hostId: uid,
          createdAt: serverTimestamp(),
        });

        tx.set(playerRef, {
          uid,
          nickname: cleanNick,
          roomId,
          isAlive: true,
          isConnected: true,
          isHost: true,
          hasActed: false,
          lastReaction: '',
          lastReactionAt: 0,
          joinedAt: serverTimestamp(),
          lastSeen: serverTimestamp(),
        });

        if (profileSnap.exists()) {
          tx.update(profileRef, {
            nickname: cleanNick,
            activeRoomId: roomId,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(profileRef, {
            uid,
            nickname: cleanNick,
            activeRoomId: roomId,
            updatedAt: serverTimestamp(),
          });
        }
      });

      await sendSystemMessage(roomId, `${cleanNick}님이 방을 개설했습니다. (코드: ${roomCode})`);
      return { roomId, roomCode };
    } catch (error) {
      if (error instanceof Error && error.message === 'CODE_COLLISION') {
        continue;
      }
      handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}`);
    }
  }
  throw new Error('고유한 방 코드를 생성하지 못했습니다. 다시 시도해 주세요.');
}

export async function joinRoomByCode(
  uid: string,
  nickname: string,
  rawCode: string,
): Promise<string> {
  const roomCode = rawCode.trim();
  if (!ROOM_CODE_REGEX.test(roomCode)) {
    throw new Error('방 코드는 숫자 6자리여야 합니다.');
  }

  if (USE_CLOUD_FUNCTIONS) {
    const fn = httpsCallable<{ roomCode: string; nickname: string }, { roomId: string }>(
      functions,
      'joinRoom',
    );
    const res = await fn({ roomCode, nickname: sanitizeNickname(nickname) });
    return res.data.roomId;
  }

  const cleanNick = sanitizeNickname(nickname);
  let roomId = '';
  try {
    const codeSnap = await getDoc(doc(db, 'roomCodes', roomCode));
    if (!codeSnap.exists()) {
      throw new Error('존재하지 않는 6자리 방 코드입니다.');
    }
    roomId = (codeSnap.data() as { roomId: string }).roomId;
  } catch (error) {
    if (error instanceof Error && error.message.includes('존재하지 않는')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, `roomCodes/${roomCode}`);
  }

  let joinedNewly = false;
  try {
    await runTransaction(db, async (tx) => {
      const roomRef = doc(db, 'rooms', roomId);
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) {
        throw new Error('방을 찾을 수 없거나 이미 종료되었습니다.');
      }
      const room = roomSnap.data() as Room;
      const playerRef = doc(db, 'rooms', roomId, 'players', uid);
      const playerSnap = await tx.get(playerRef);
      const profileRef = doc(db, 'userProfiles', uid);
      const profileSnap = await tx.get(profileRef);

      if (room.playerIds.includes(uid) && playerSnap.exists()) {
        tx.update(playerRef, {
          isConnected: true,
          lastSeen: serverTimestamp(),
        });
      } else {
        if (room.status !== 'waiting') {
          throw new Error('이미 게임이 시작되어 입장할 수 없습니다.');
        }
        if (room.playerIds.length >= room.settings.maxPlayers) {
          throw new Error('방 정원이 가득 찼습니다.');
        }
        const nextIds = [...room.playerIds, uid];
        tx.update(roomRef, {
          playerIds: nextIds,
          playerCount: nextIds.length,
          updatedAt: serverTimestamp(),
        });
        tx.set(playerRef, {
          uid,
          nickname: cleanNick,
          roomId,
          isAlive: true,
          isConnected: true,
          isHost: false,
          hasActed: false,
          lastReaction: '',
          lastReactionAt: 0,
          joinedAt: serverTimestamp(),
          lastSeen: serverTimestamp(),
        });
        joinedNewly = true;
      }

      if (profileSnap.exists()) {
        tx.update(profileRef, {
          nickname: cleanNick,
          activeRoomId: roomId,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(profileRef, {
          uid,
          nickname: cleanNick,
          activeRoomId: roomId,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    if (
      error instanceof Error &&
      (error.message.includes('이미 게임이') ||
        error.message.includes('방 정원이') ||
        error.message.includes('방을 찾을 수'))
    ) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, `rooms/${roomId}`);
  }

  if (joinedNewly) {
    await sendSystemMessage(roomId, `${cleanNick}님이 입장했습니다.`);
  }
  return roomId;
}

export async function attemptRejoinRoom(uid: string, roomId: string): Promise<boolean> {
  try {
    const roomSnap = await getDoc(doc(db, 'rooms', roomId));
    if (!roomSnap.exists()) {
      await clearActiveRoom(uid);
      return false;
    }
    const room = roomSnap.data() as Room;
    if (!room.playerIds.includes(uid)) {
      await clearActiveRoom(uid);
      return false;
    }
    await updateDoc(doc(db, 'rooms', roomId, 'players', uid), {
      isConnected: true,
      lastSeen: serverTimestamp(),
    });
    return true;
  } catch {
    return false;
  }
}

export async function clearActiveRoom(uid: string): Promise<void> {
  try {
    const ref = doc(db, 'userProfiles', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        activeRoomId: '',
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // non-fatal cleanup
  }
}

export async function leaveRoom(uid: string, roomId: string, nickname: string): Promise<void> {
  try {
    let wasDeleted = false;
    await runTransaction(db, async (tx) => {
      const roomRef = doc(db, 'rooms', roomId);
      const roomSnap = await tx.get(roomRef);
      const profileRef = doc(db, 'userProfiles', uid);
      const profileSnap = await tx.get(profileRef);

      if (profileSnap.exists()) {
        tx.update(profileRef, { activeRoomId: '', updatedAt: serverTimestamp() });
      }

      if (!roomSnap.exists()) {
        wasDeleted = true;
        return;
      }

      const room = roomSnap.data() as Room;
      const remaining = room.playerIds.filter((id) => id !== uid);

      if (remaining.length === 0) {
        tx.delete(doc(db, 'rooms', roomId, 'players', uid));
        tx.delete(doc(db, 'roomCodes', room.roomCode));
        tx.delete(roomRef);
        wasDeleted = true;
        return;
      }

      const nextHostId = room.hostId === uid ? remaining[0] : room.hostId;
      tx.update(roomRef, {
        playerIds: remaining,
        playerCount: remaining.length,
        hostId: nextHostId,
        updatedAt: serverTimestamp(),
      });
      tx.delete(doc(db, 'rooms', roomId, 'players', uid));

      if (room.hostId === uid) {
        tx.update(doc(db, 'rooms', roomId, 'players', nextHostId), {
          isHost: true,
        });
        tx.update(doc(db, 'roomCodes', room.roomCode), {
          hostId: nextHostId,
        });
      }
    });

    if (!wasDeleted) {
      await sendSystemMessage(roomId, `${nickname}님이 방을 나갔습니다.`);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${roomId}`);
  }
}

export async function heartbeatPresence(
  roomId: string,
  uid: string,
  isConnected: boolean,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'players', uid), {
      isConnected,
      lastSeen: serverTimestamp(),
    });
  } catch {
    // ignore transient presence failures
  }
}

export async function updateRoomSettings(
  roomId: string,
  settings: RoomSettings,
  currentPlayerCount: number,
): Promise<void> {
  const safeMax = Math.max(4, Math.min(12, Math.max(currentPlayerCount, settings.maxPlayers)));
  try {
    await updateDoc(doc(db, 'rooms', roomId), {
      settings: {
        ...settings,
        maxPlayers: safeMax,
      },
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function kickPlayer(
  roomId: string,
  targetUid: string,
  targetNickname: string,
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const roomRef = doc(db, 'rooms', roomId);
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const room = snap.data() as Room;
      if (room.status !== 'waiting') {
        throw new Error('대기실 상태에서만 강제 퇴장할 수 있습니다.');
      }
      const nextIds = room.playerIds.filter((id) => id !== targetUid);
      tx.update(roomRef, {
        playerIds: nextIds,
        playerCount: nextIds.length,
        updatedAt: serverTimestamp(),
      });
      tx.delete(doc(db, 'rooms', roomId, 'players', targetUid));
    });
    await sendSystemMessage(roomId, `${targetNickname}님이 방장에 의해 퇴장되었습니다.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function transferHost(
  roomId: string,
  currentHostUid: string,
  targetUid: string,
  targetNickname: string,
): Promise<void> {
  try {
    await runTransaction(db, async (tx) => {
      const roomRef = doc(db, 'rooms', roomId);
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const room = snap.data() as Room;
      if (!room.playerIds.includes(targetUid)) return;

      tx.update(roomRef, {
        hostId: targetUid,
        updatedAt: serverTimestamp(),
      });
      tx.update(doc(db, 'rooms', roomId, 'players', currentHostUid), {
        isHost: false,
      });
      tx.update(doc(db, 'rooms', roomId, 'players', targetUid), {
        isHost: true,
      });
      tx.update(doc(db, 'roomCodes', room.roomCode), {
        hostId: targetUid,
      });
    });
    await sendSystemMessage(roomId, `방장 권한이 ${targetNickname}님에게 이전되었습니다.`);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function startGame(roomId: string, players: PublicPlayer[]): Promise<void> {
  if (USE_CLOUD_FUNCTIONS) {
    const fn = httpsCallable<{ roomId: string }, void>(functions, 'startGame');
    await fn({ roomId });
    return;
  }

  if (players.length < 4) {
    throw new Error('최소 4명의 플레이어가 있어야 게임을 시작할 수 있습니다.');
  }

  const roomSnapInitial = await getDoc(doc(db, 'rooms', roomId));
  if (!roomSnapInitial.exists()) throw new Error('방 정보를 찾을 수 없습니다.');
  const roomInitial = roomSnapInitial.data() as Room;

  const total = players.length;
  let mafiaCount = Math.min(roomInitial.settings.mafiaCount, Math.max(1, Math.floor(total / 3)));
  let policeCount = roomInitial.settings.policeCount;
  let doctorCount = roomInitial.settings.doctorCount;
  while (mafiaCount + policeCount + doctorCount > total - 1) {
    if (doctorCount > 0) doctorCount -= 1;
    else if (policeCount > 0) policeCount -= 1;
    else if (mafiaCount > 1) mafiaCount -= 1;
    else break;
  }

  const rolePool: Role[] = [];
  for (let i = 0; i < mafiaCount; i++) rolePool.push('mafia');
  for (let i = 0; i < policeCount; i++) rolePool.push('police');
  for (let i = 0; i < doctorCount; i++) rolePool.push('doctor');
  while (rolePool.length < total) rolePool.push('citizen');

  const shuffledPlayers = shuffle(players);
  const shuffledRoles = shuffle(rolePool);
  const roleMap: Record<string, Role> = {};
  shuffledPlayers.forEach((p, idx) => {
    roleMap[p.uid] = shuffledRoles[idx];
  });

  const mafiaMembers: FellowMafiaMember[] = shuffledPlayers
    .filter((p) => roleMap[p.uid] === 'mafia')
    .map((p) => ({ uid: p.uid, nickname: p.nickname }));

  // Check if hostState/roster already exists (we only read what host is allowed to read!)
  const rosterRef = doc(db, 'rooms', roomId, 'hostState', 'roster');
  const rosterSnap = await getDoc(rosterRef);

  try {
    await runTransaction(db, async (tx) => {
      const roomRef = doc(db, 'rooms', roomId);
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) throw new Error('방이 존재하지 않습니다.');
      const room = roomSnap.data() as Room;
      if (room.status !== 'waiting') throw new Error('이미 게임이 시작되었습니다.');

      tx.update(roomRef, {
        status: 'playing',
        phase: 'role_reveal',
        round: 1,
        phaseEndsAt: Date.now() + 8000,
        lastSummary: {
          type: 'game_start',
          headline: '비밀 직업이 배정되었습니다',
          detail: '각자 부여받은 직업을 확인하세요. 잠시 후 첫 번째 밤이 찾아옵니다.',
          round: 1,
        },
        winner: 'none',
        updatedAt: serverTimestamp(),
      });

      for (const p of shuffledPlayers) {
        const assignedRole = roleMap[p.uid];
        const team = assignedRole === 'mafia' ? 'mafia' : 'citizen';

        tx.update(doc(db, 'rooms', roomId, 'players', p.uid), {
          isAlive: true,
          hasActed: false,
        });

        const secretRef = doc(db, 'rooms', roomId, 'playerSecrets', p.uid);
        const secretPayload = {
          uid: p.uid,
          roomId,
          role: assignedRole,
          team,
          fellowMafia: assignedRole === 'mafia' ? mafiaMembers.filter((m) => m.uid !== p.uid) : [],
          investigations: [],
          updatedAt: serverTimestamp(),
        };

        if (room.matchNumber === 1) {
          tx.set(secretRef, secretPayload);
        } else {
          // On rematch, playerSecrets doc already exists unless player joined newly
          if (rosterSnap.exists() && (rosterSnap.data() as { roles?: Record<string, Role> }).roles?.[p.uid]) {
            tx.update(secretRef, {
              role: assignedRole,
              team,
              fellowMafia: secretPayload.fellowMafia,
              investigations: [],
              updatedAt: serverTimestamp(),
            });
          } else {
            tx.set(secretRef, secretPayload);
          }
        }
      }

      const rosterPayload = {
        docId: 'roster',
        roomId,
        matchNumber: room.matchNumber,
        roles: roleMap,
        timeline: [{ round: 1, phase: 'start', summary: '게임 시작 및 비밀 직업 배정 완료' }],
        updatedAt: serverTimestamp(),
      };

      if (rosterSnap.exists()) {
        tx.update(rosterRef, {
          matchNumber: room.matchNumber,
          roles: roleMap,
          timeline: rosterPayload.timeline,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(rosterRef, rosterPayload);
      }
    });

    await sendSystemMessage(roomId, '게임이 시작되었습니다! 자신의 비밀 직업을 확인하세요.');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `rooms/${roomId}`);
  }
}

export async function submitNightAction(
  roomId: string,
  matchNumber: number,
  round: number,
  uid: string,
  actionType: Extract<ActionType, 'mafia_kill' | 'police_check' | 'doctor_heal'>,
  targetId: string,
): Promise<void> {
  if (USE_CLOUD_FUNCTIONS) {
    const fn = httpsCallable<
      { roomId: string; actionType: ActionType; targetId: string },
      void
    >(functions, 'submitNightAction');
    await fn({ roomId, actionType, targetId });
    return;
  }

  const actionId = `${matchNumber}_${round}_night_${uid}`;
  try {
    await runTransaction(db, async (tx) => {
      const actionRef = doc(db, 'rooms', roomId, 'gameActions', actionId);
      const snap = await tx.get(actionRef);
      if (snap.exists()) {
        throw new Error('이번 밤 행동을 이미 완료했습니다.');
      }

      tx.set(actionRef, {
        actionId,
        roomId,
        matchNumber,
        playerId: uid,
        actionType,
        targetId,
        round,
        phase: 'night',
        createdAt: serverTimestamp(),
      });

      tx.update(doc(db, 'rooms', roomId, 'players', uid), {
        isConnected: true,
        hasActed: true,
        lastSeen: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('이미 완료')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}/gameActions/${actionId}`);
  }
}

export async function submitVote(
  roomId: string,
  matchNumber: number,
  round: number,
  uid: string,
  targetId: string,
): Promise<void> {
  if (USE_CLOUD_FUNCTIONS) {
    const fn = httpsCallable<{ roomId: string; targetId: string }, void>(functions, 'castVote');
    await fn({ roomId, targetId });
    return;
  }

  const actionId = `${matchNumber}_${round}_vote_${uid}`;
  const actionType: ActionType = targetId === 'skip' ? 'skip_vote' : 'vote';
  try {
    await runTransaction(db, async (tx) => {
      const actionRef = doc(db, 'rooms', roomId, 'gameActions', actionId);
      const snap = await tx.get(actionRef);
      if (snap.exists()) {
        throw new Error('이미 투표를 완료했습니다.');
      }

      tx.set(actionRef, {
        actionId,
        roomId,
        matchNumber,
        playerId: uid,
        actionType,
        targetId,
        round,
        phase: 'vote',
        createdAt: serverTimestamp(),
      });

      tx.update(doc(db, 'rooms', roomId, 'players', uid), {
        isConnected: true,
        hasActed: true,
        lastSeen: serverTimestamp(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('이미 투표를')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}/gameActions/${actionId}`);
  }
}

export async function advancePhase(roomId: string, players: PublicPlayer[]): Promise<void> {
  if (USE_CLOUD_FUNCTIONS) {
    const fn = httpsCallable<{ roomId: string }, void>(functions, 'advancePhase');
    await fn({ roomId });
    return;
  }

  const roomSnap0 = await getDoc(doc(db, 'rooms', roomId));
  if (!roomSnap0.exists()) return;
  const room0 = roomSnap0.data() as Room;
  if (room0.status !== 'playing') return;

  // Read round actions before transaction when needed
  let roundActions: GameAction[] = [];
  if (room0.phase === 'night' || room0.phase === 'vote') {
    const q = query(
      collection(db, 'rooms', roomId, 'gameActions'),
      where('matchNumber', '==', room0.matchNumber),
      where('round', '==', room0.round),
      where('phase', '==', room0.phase),
      limit(20),
    );
    const snap = await getDocs(q);
    roundActions = snap.docs.map((d) => d.data() as GameAction);
  }

  let systemLog: string | null = null;

  try {
    await runTransaction(db, async (tx) => {
      const roomRef = doc(db, 'rooms', roomId);
      const roomSnap = await tx.get(roomRef);
      if (!roomSnap.exists()) return;
      const room = roomSnap.data() as Room;
      if (room.status !== 'playing' || room.phase !== room0.phase || room.round !== room0.round) {
        return; // already transitioned
      }

      const rosterRef = doc(db, 'rooms', roomId, 'hostState', 'roster');
      const rosterSnap = await tx.get(rosterRef);
      const roster = rosterSnap.exists()
        ? (rosterSnap.data() as { roles: Record<string, Role>; timeline: TimelineEntry[] })
        : { roles: {}, timeline: [] };

      const roles = roster.roles;
      const timeline = [...(roster.timeline || [])];

      if (room.phase === 'role_reveal') {
        tx.update(roomRef, {
          phase: 'night',
          phaseEndsAt: Date.now() + room.settings.nightDuration * 1000,
          lastSummary: {
            type: 'game_start',
            headline: `제 ${room.round}야가 찾아왔습니다`,
            detail: '마피아, 경찰, 의사는 어둠 속에서 은밀하게 행동할 대상을 선택하세요.',
            round: room.round,
          },
          updatedAt: serverTimestamp(),
        });
        for (const p of players) {
          tx.update(doc(db, 'rooms', roomId, 'players', p.uid), { hasActed: false });
        }
        systemLog = `제 ${room.round}야가 시작되었습니다.`;
        return;
      }

      if (room.phase === 'night') {
        // Resolve Mafia votes (most picked target)
        const mafiaVotes = new Map<string, number>();
        let doctorTarget: string | null = null;
        const policeChecks: { policeUid: string; targetId: string }[] = [];

        for (const act of roundActions) {
          const actorRole = roles[act.playerId];
          if (act.actionType === 'mafia_kill' && actorRole === 'mafia') {
            mafiaVotes.set(act.targetId, (mafiaVotes.get(act.targetId) || 0) + 1);
          } else if (act.actionType === 'doctor_heal' && actorRole === 'doctor') {
            doctorTarget = act.targetId;
          } else if (act.actionType === 'police_check' && actorRole === 'police') {
            policeChecks.push({ policeUid: act.playerId, targetId: act.targetId });
          }
        }

        let mafiaTarget: string | null = null;
        let maxKillVotes = 0;
        for (const [targetId, count] of mafiaVotes.entries()) {
          if (count > maxKillVotes) {
            maxKillVotes = count;
            mafiaTarget = targetId;
          }
        }

        // Deliver private police investigation intel
        for (const check of policeChecks) {
          const targetPlayer = players.find((p) => p.uid === check.targetId);
          if (targetPlayer) {
            const intelId = `${room.matchNumber}_${room.round}_${check.policeUid}`;
            tx.set(doc(db, 'rooms', roomId, 'policeIntel', intelId), {
              intelId,
              roomId,
              matchNumber: room.matchNumber,
              round: room.round,
              policeUid: check.policeUid,
              targetId: check.targetId,
              targetNickname: targetPlayer.nickname,
              isMafia: roles[check.targetId] === 'mafia',
              createdAt: serverTimestamp(),
            });
          }
        }

        const updatedPlayers = players.map((p) => ({ ...p }));
        let headline = '평온한 밤이 지나갔습니다';
        let detail = '지난밤에는 아무도 희생되지 않았습니다.';
        let eliminatedUid = '';
        let eliminatedNickname = '';
        let savedByDoctor = false;

        if (mafiaTarget && mafiaTarget === doctorTarget) {
          savedByDoctor = true;
          headline = '기적적인 구조';
          detail = '마피아의 습격이 있었지만 의사의 완벽한 치료로 모두가 무사히 깨어났습니다.';
        } else if (mafiaTarget) {
          const victim = updatedPlayers.find((p) => p.uid === mafiaTarget && p.isAlive);
          if (victim) {
            victim.isAlive = false;
            eliminatedUid = victim.uid;
            eliminatedNickname = victim.nickname;
            headline = `${victim.nickname}님이 습격당했습니다`;
            detail = `어젯밤 어둠 속에서 ${victim.nickname}님이 제거된 채 발견되었습니다.`;
            tx.update(doc(db, 'rooms', roomId, 'players', victim.uid), {
              isAlive: false,
              hasActed: false,
            });
          }
        }

        for (const p of updatedPlayers) {
          if (p.isAlive) {
            tx.update(doc(db, 'rooms', roomId, 'players', p.uid), { hasActed: false });
          }
        }

        timeline.push({ round: room.round, phase: 'night', summary: `${headline} — ${detail}` });

        const winner = computeWinner(updatedPlayers, roles);
        if (winner !== 'none') {
          const winHeadline = winner === 'citizen' ? '시민 팀의 승리!' : '마피아 팀의 승리!';
          const winDetail =
            winner === 'citizen'
              ? '모든 마피아가 제거되어 도시에 평화가 찾아왔습니다.'
              : '마피아가 도시의 주도권을 완전히 장악했습니다.';

          const playerResults: PlayerResultEntry[] = updatedPlayers.map((p) => {
            const role = roles[p.uid] || 'citizen';
            return {
              uid: p.uid,
              nickname: p.nickname,
              role,
              team: role === 'mafia' ? 'mafia' : 'citizen',
              isAlive: p.isAlive,
              survived: p.isAlive,
            };
          });

          const resultId = `${roomId}_m${room.matchNumber}`;
          tx.set(doc(db, 'gameResults', resultId), {
            resultId,
            roomId,
            roomCode: room.roomCode,
            winner,
            roundsPlayed: room.round,
            playerResults,
            timeline,
            participantIds: room.playerIds,
            endedAt: serverTimestamp(),
          });

          tx.update(roomRef, {
            status: 'finished',
            phase: 'result',
            phaseEndsAt: 0,
            winner,
            lastSummary: {
              type: 'game_end',
              headline: winHeadline,
              detail: `${headline}. ${winDetail}`,
              eliminatedUid,
              eliminatedNickname,
              savedByDoctor,
              round: room.round,
            },
            updatedAt: serverTimestamp(),
          });
          tx.update(rosterRef, { timeline, updatedAt: serverTimestamp() });
          systemLog = `${headline} ${winHeadline}`;
          return;
        }

        tx.update(roomRef, {
          phase: 'day',
          phaseEndsAt: Date.now() + room.settings.dayDuration * 1000,
          lastSummary: {
            type: 'night_result',
            headline,
            detail,
            eliminatedUid,
            eliminatedNickname,
            savedByDoctor,
            round: room.round,
          },
          updatedAt: serverTimestamp(),
        });
        tx.update(rosterRef, { timeline, updatedAt: serverTimestamp() });
        systemLog = `${headline}. 자유 토론을 시작하세요.`;
        return;
      }

      if (room.phase === 'day') {
        tx.update(roomRef, {
          phase: 'vote',
          phaseEndsAt: Date.now() + room.settings.voteDuration * 1000,
          lastSummary: {
            type: 'vote_result',
            headline: '최종 용의자 투표 시간',
            detail: '마피아로 의심되는 플레이어를 1명 선택하거나 기권하세요.',
            round: room.round,
          },
          updatedAt: serverTimestamp(),
        });
        for (const p of players) {
          tx.update(doc(db, 'rooms', roomId, 'players', p.uid), { hasActed: false });
        }
        systemLog = '투표가 시작되었습니다. 한 표를 행사해 주세요.';
        return;
      }

      if (room.phase === 'vote') {
        const tally = new Map<string, number>();
        for (const act of roundActions) {
          if (act.actionType === 'vote' && act.targetId !== 'skip') {
            tally.set(act.targetId, (tally.get(act.targetId) || 0) + 1);
          }
        }

        let topTarget: string | null = null;
        let topCount = 0;
        let isTie = false;
        for (const [targetId, count] of tally.entries()) {
          if (count > topCount) {
            topCount = count;
            topTarget = targetId;
            isTie = false;
          } else if (count === topCount && count > 0) {
            isTie = true;
          }
        }

        const updatedPlayers = players.map((p) => ({ ...p }));
        let headline = '아무도 처형되지 않았습니다';
        let detail = '투표 결과 동률이거나 유효 표가 부족해 처형이 보류되었습니다.';
        let eliminatedUid = '';
        let eliminatedNickname = '';

        if (topTarget && !isTie) {
          const victim = updatedPlayers.find((p) => p.uid === topTarget && p.isAlive);
          if (victim) {
            victim.isAlive = false;
            eliminatedUid = victim.uid;
            eliminatedNickname = victim.nickname;
            headline = `${victim.nickname}님이 투표로 추방되었습니다`;
            detail = `총 ${topCount}표의 지목을 받아 ${victim.nickname}님이 도시에서 추방되었습니다.`;
            tx.update(doc(db, 'rooms', roomId, 'players', victim.uid), {
              isAlive: false,
              hasActed: false,
            });
          }
        }

        for (const p of updatedPlayers) {
          if (p.isAlive) {
            tx.update(doc(db, 'rooms', roomId, 'players', p.uid), { hasActed: false });
          }
        }

        timeline.push({ round: room.round, phase: 'vote', summary: `${headline} — ${detail}` });

        const winner = computeWinner(updatedPlayers, roles);
        if (winner !== 'none') {
          const winHeadline = winner === 'citizen' ? '시민 팀의 승리!' : '마피아 팀의 승리!';
          const winDetail =
            winner === 'citizen'
              ? '모든 마피아를 색출해 도시에 정의가 바로 섰습니다.'
              : '마피아 세력이 시민을 압도하며 도시를 점령했습니다.';

          const playerResults: PlayerResultEntry[] = updatedPlayers.map((p) => {
            const role = roles[p.uid] || 'citizen';
            return {
              uid: p.uid,
              nickname: p.nickname,
              role,
              team: role === 'mafia' ? 'mafia' : 'citizen',
              isAlive: p.isAlive,
              survived: p.isAlive,
            };
          });

          const resultId = `${roomId}_m${room.matchNumber}`;
          tx.set(doc(db, 'gameResults', resultId), {
            resultId,
            roomId,
            roomCode: room.roomCode,
            winner,
            roundsPlayed: room.round,
            playerResults,
            timeline,
            participantIds: room.playerIds,
            endedAt: serverTimestamp(),
          });

          tx.update(roomRef, {
            status: 'finished',
            phase: 'result',
            phaseEndsAt: 0,
            winner,
            lastSummary: {
              type: 'game_end',
              headline: winHeadline,
              detail: `${headline}. ${winDetail}`,
              eliminatedUid,
              eliminatedNickname,
              round: room.round,
            },
            updatedAt: serverTimestamp(),
          });
          tx.update(rosterRef, { timeline, updatedAt: serverTimestamp() });
          systemLog = `${headline} ${winHeadline}`;
          return;
        }

        const nextRound = room.round + 1;
        tx.update(roomRef, {
          phase: 'night',
          round: nextRound,
          phaseEndsAt: Date.now() + room.settings.nightDuration * 1000,
          lastSummary: {
            type: 'vote_result',
            headline,
            detail: `${detail} 제 ${nextRound}야가 시작됩니다.`,
            eliminatedUid,
            eliminatedNickname,
            round: room.round,
          },
          updatedAt: serverTimestamp(),
        });
        tx.update(rosterRef, { timeline, updatedAt: serverTimestamp() });
        systemLog = `${headline}. 제 ${nextRound}야가 찾아왔습니다.`;
      }
    });

    if (systemLog) {
      await sendSystemMessage(roomId, systemLog);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function restartGame(roomId: string, players: PublicPlayer[]): Promise<void> {
  if (USE_CLOUD_FUNCTIONS) {
    const fn = httpsCallable<{ roomId: string }, void>(functions, 'restartGame');
    await fn({ roomId });
    return;
  }

  try {
    await runTransaction(db, async (tx) => {
      const roomRef = doc(db, 'rooms', roomId);
      const snap = await tx.get(roomRef);
      if (!snap.exists()) return;
      const room = snap.data() as Room;
      if (room.status !== 'finished') return;

      tx.update(roomRef, {
        status: 'waiting',
        phase: 'lobby',
        round: 0,
        matchNumber: room.matchNumber + 1,
        phaseEndsAt: 0,
        winner: 'none',
        lastSummary: {
          type: 'game_start',
          headline: '대기실로 복귀했습니다',
          detail: '방장이 준비되면 새 게임을 시작할 수 있습니다.',
          round: 0,
        },
        updatedAt: serverTimestamp(),
      });

      for (const p of players) {
        tx.update(doc(db, 'rooms', roomId, 'players', p.uid), {
          isAlive: true,
          hasActed: false,
        });
      }
    });
    await sendSystemMessage(roomId, '방장이 대기실로 돌아갔습니다. 새로운 판을 준비하세요!');
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}`);
  }
}

export async function sendRoomMessage(
  roomId: string,
  senderId: string,
  senderNickname: string,
  text: string,
  channel: 'public' | 'dead',
): Promise<void> {
  const trimmed = text.trim().slice(0, 300);
  if (!trimmed) return;
  const messageId = makeId('msg');
  try {
    await setDoc(doc(db, 'rooms', roomId, 'messages', messageId), {
      messageId,
      roomId,
      senderId,
      senderNickname: senderNickname.slice(0, 24),
      text: trimmed,
      channel,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}/messages/${messageId}`);
  }
}

export async function sendSystemMessage(roomId: string, text: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const messageId = makeId('sys');
  try {
    await setDoc(doc(db, 'rooms', roomId, 'messages', messageId), {
      messageId,
      roomId,
      senderId: 'system',
      senderNickname: 'SYSTEM',
      text: text.slice(0, 300),
      channel: 'system',
      createdAt: serverTimestamp(),
    });
  } catch {
    // non-fatal system log
  }
}

export async function sendMafiaMessage(
  roomId: string,
  senderId: string,
  senderNickname: string,
  text: string,
): Promise<void> {
  const trimmed = text.trim().slice(0, 300);
  if (!trimmed) return;
  const messageId = makeId('mmsg');
  try {
    await setDoc(doc(db, 'rooms', roomId, 'mafiaMessages', messageId), {
      messageId,
      roomId,
      senderId,
      senderNickname: senderNickname.slice(0, 24),
      text: trimmed,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `rooms/${roomId}/mafiaMessages/${messageId}`);
  }
}

export async function sendReaction(roomId: string, uid: string, emoji: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'rooms', roomId, 'players', uid), {
      isConnected: true,
      lastReaction: emoji.slice(0, 16),
      lastReactionAt: Date.now(),
      lastSeen: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `rooms/${roomId}/players/${uid}`);
  }
}

export async function fetchMatchHistory(uid: string): Promise<GameResult[]> {
  try {
    const q = query(
      collection(db, 'gameResults'),
      where('participantIds', 'array-contains', uid),
      limit(25),
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as GameResult);
    return items.sort((a, b) => {
      const ta = (a.endedAt as { seconds?: number })?.seconds || 0;
      const tb = (b.endedAt as { seconds?: number })?.seconds || 0;
      return tb - ta;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'gameResults');
  }
}

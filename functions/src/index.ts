import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';

admin.initializeApp();

// Use the same databaseId configured in firebase-applet-config.json if non-default
const DATABASE_ID = process.env.FIRESTORE_DATABASE_ID || '(default)';
const db = DATABASE_ID === '(default)' ? admin.firestore() : admin.firestore(DATABASE_ID);

type Role = 'mafia' | 'police' | 'doctor' | 'citizen';

interface RoomSettings {
  mafiaCount: number;
  policeCount: number;
  doctorCount: number;
  maxPlayers: number;
  nightDuration: number;
  dayDuration: number;
  voteDuration: number;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateSixDigitCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function computeWinner(
  players: Array<{ uid: string; isAlive: boolean }>,
  roles: Record<string, Role>,
): 'mafia' | 'citizen' | 'none' {
  let mafiaAlive = 0;
  let citizenAlive = 0;
  for (const p of players) {
    if (!p.isAlive) continue;
    if (roles[p.uid] === 'mafia') mafiaAlive += 1;
    else citizenAlive += 1;
  }
  if (mafiaAlive === 0) return 'citizen';
  if (mafiaAlive >= citizenAlive) return 'mafia';
  return 'none';
}

export const createRoom = onCall({ region: 'asia-northeast3' }, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const uid = request.auth.uid;
  const nickname = String(request.data?.nickname || '').trim().slice(0, 16);
  if (nickname.length < 2) throw new HttpsError('invalid-argument', '닉네임은 2자 이상이어야 합니다.');

  const rawSettings = (request.data?.settings || {}) as Partial<RoomSettings>;
  const settings: RoomSettings = {
    mafiaCount: Math.max(1, Math.min(4, Number(rawSettings.mafiaCount || 1))),
    policeCount: Math.max(0, Math.min(2, Number(rawSettings.policeCount ?? 1))),
    doctorCount: Math.max(0, Math.min(2, Number(rawSettings.doctorCount ?? 1))),
    maxPlayers: Math.max(4, Math.min(12, Number(rawSettings.maxPlayers || 8))),
    nightDuration: Math.max(10, Math.min(120, Number(rawSettings.nightDuration || 30))),
    dayDuration: Math.max(20, Math.min(300, Number(rawSettings.dayDuration || 90))),
    voteDuration: Math.max(10, Math.min(120, Number(rawSettings.voteDuration || 30))),
  };

  const roomId = `room_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  for (let i = 0; i < 5; i++) {
    const roomCode = generateSixDigitCode();
    try {
      await db.runTransaction(async (tx) => {
        const codeRef = db.collection('roomCodes').doc(roomCode);
        const codeSnap = await tx.get(codeRef);
        if (codeSnap.exists) throw new Error('CODE_COLLISION');

        const now = admin.firestore.FieldValue.serverTimestamp();
        tx.set(db.collection('rooms').doc(roomId), {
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
          settings,
          winner: 'none',
          createdAt: now,
          updatedAt: now,
        });
        tx.set(codeRef, { roomCode, roomId, hostId: uid, createdAt: now });
        tx.set(db.collection('rooms').doc(roomId).collection('players').doc(uid), {
          uid,
          nickname,
          roomId,
          isAlive: true,
          isConnected: true,
          isHost: true,
          hasActed: false,
          lastReaction: '',
          lastReactionAt: 0,
          joinedAt: now,
          lastSeen: now,
        });
      });
      return { roomId, roomCode };
    } catch (err) {
      if (err instanceof Error && err.message === 'CODE_COLLISION') continue;
      throw err;
    }
  }
  throw new HttpsError('resource-exhausted', '방 코드를 생성하지 못했습니다.');
});

export const joinRoom = onCall({ region: 'asia-northeast3' }, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const uid = request.auth.uid;
  const roomCode = String(request.data?.roomCode || '').trim();
  const nickname = String(request.data?.nickname || '').trim().slice(0, 16);
  if (!/^[0-9]{6}$/.test(roomCode)) throw new HttpsError('invalid-argument', '6자리 숫자를 입력하세요.');
  if (nickname.length < 2) throw new HttpsError('invalid-argument', '닉네임을 입력하세요.');

  const codeSnap = await db.collection('roomCodes').doc(roomCode).get();
  if (!codeSnap.exists) throw new HttpsError('not-found', '존재하지 않는 방 코드입니다.');
  const roomId = codeSnap.data()!.roomId as string;

  await db.runTransaction(async (tx) => {
    const roomRef = db.collection('rooms').doc(roomId);
    const roomSnap = await tx.get(roomRef);
    if (!roomSnap.exists) throw new HttpsError('not-found', '방을 찾을 수 없습니다.');
    const room = roomSnap.data()!;
    const playerRef = roomRef.collection('players').doc(uid);
    const now = admin.firestore.FieldValue.serverTimestamp();

    if ((room.playerIds as string[]).includes(uid)) {
      tx.update(playerRef, { isConnected: true, lastSeen: now });
      return;
    }
    if (room.status !== 'waiting') throw new HttpsError('failed-precondition', '이미 시작된 방입니다.');
    if ((room.playerIds as string[]).length >= room.settings.maxPlayers) {
      throw new HttpsError('failed-precondition', '방 정원이 가득 찼습니다.');
    }
    const nextIds = [...(room.playerIds as string[]), uid];
    tx.update(roomRef, { playerIds: nextIds, playerCount: nextIds.length, updatedAt: now });
    tx.set(playerRef, {
      uid,
      nickname,
      roomId,
      isAlive: true,
      isConnected: true,
      isHost: false,
      hasActed: false,
      lastReaction: '',
      lastReactionAt: 0,
      joinedAt: now,
      lastSeen: now,
    });
  });

  return { roomId };
});

export const startGame = onCall({ region: 'asia-northeast3' }, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const uid = request.auth.uid;
  const roomId = String(request.data?.roomId || '');
  const roomRef = db.collection('rooms').doc(roomId);

  await db.runTransaction(async (tx) => {
    const roomSnap = await tx.get(roomRef);
    if (!roomSnap.exists) throw new HttpsError('not-found', '방이 존재하지 않습니다.');
    const room = roomSnap.data()!;
    if (room.hostId !== uid) throw new HttpsError('permission-denied', '방장만 게임을 시작할 수 있습니다.');
    if (room.status !== 'waiting') throw new HttpsError('failed-precondition', '대기실 상태에서만 시작할 수 있습니다.');

    const playersSnap = await tx.get(roomRef.collection('players'));
    const players = playersSnap.docs.map((d) => d.data() as { uid: string; nickname: string });
    if (players.length < 4) throw new HttpsError('failed-precondition', '최소 4명이 필요합니다.');

    let mafiaCount = Math.min(room.settings.mafiaCount, Math.max(1, Math.floor(players.length / 3)));
    let policeCount = room.settings.policeCount as number;
    let doctorCount = room.settings.doctorCount as number;
    while (mafiaCount + policeCount + doctorCount > players.length - 1) {
      if (doctorCount > 0) doctorCount -= 1;
      else if (policeCount > 0) policeCount -= 1;
      else if (mafiaCount > 1) mafiaCount -= 1;
      else break;
    }

    const pool: Role[] = [];
    for (let i = 0; i < mafiaCount; i++) pool.push('mafia');
    for (let i = 0; i < policeCount; i++) pool.push('police');
    for (let i = 0; i < doctorCount; i++) pool.push('doctor');
    while (pool.length < players.length) pool.push('citizen');

    const shuffledPlayers = shuffle(players);
    const shuffledRoles = shuffle(pool);
    const roleMap: Record<string, Role> = {};
    shuffledPlayers.forEach((p, i) => {
      roleMap[p.uid] = shuffledRoles[i];
    });

    const mafiaList = shuffledPlayers
      .filter((p) => roleMap[p.uid] === 'mafia')
      .map((p) => ({ uid: p.uid, nickname: p.nickname }));

    const now = admin.firestore.FieldValue.serverTimestamp();
    tx.update(roomRef, {
      status: 'playing',
      phase: 'role_reveal',
      round: 1,
      phaseEndsAt: Date.now() + 8000,
      lastSummary: {
        type: 'game_start',
        headline: '비밀 직업이 배정되었습니다',
        detail: '잠시 후 첫 번째 밤이 시작됩니다.',
        round: 1,
      },
      winner: 'none',
      updatedAt: now,
    });

    for (const p of shuffledPlayers) {
      const role = roleMap[p.uid];
      tx.update(roomRef.collection('players').doc(p.uid), { isAlive: true, hasActed: false });
      tx.set(roomRef.collection('playerSecrets').doc(p.uid), {
        uid: p.uid,
        roomId,
        role,
        team: role === 'mafia' ? 'mafia' : 'citizen',
        fellowMafia: role === 'mafia' ? mafiaList.filter((m) => m.uid !== p.uid) : [],
        investigations: [],
        updatedAt: now,
      });
    }

    tx.set(roomRef.collection('serverState').doc('roster'), {
      roles: roleMap,
      timeline: [{ round: 1, phase: 'start', summary: '게임 시작' }],
      updatedAt: now,
    });
  });

  return { ok: true };
});

export const submitNightAction = onCall({ region: 'asia-northeast3' }, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const uid = request.auth.uid;
  const roomId = String(request.data?.roomId || '');
  const actionType = String(request.data?.actionType || '');
  const targetId = String(request.data?.targetId || '');

  const roomRef = db.collection('rooms').doc(roomId);
  await db.runTransaction(async (tx) => {
    const roomSnap = await tx.get(roomRef);
    if (!roomSnap.exists) throw new HttpsError('not-found', '방을 찾을 수 없습니다.');
    const room = roomSnap.data()!;
    if (room.status !== 'playing' || room.phase !== 'night') {
      throw new HttpsError('failed-precondition', '밤 단계가 아닙니다.');
    }

    const playerSnap = await tx.get(roomRef.collection('players').doc(uid));
    const secretSnap = await tx.get(roomRef.collection('playerSecrets').doc(uid));
    if (!playerSnap.exists || !playerSnap.data()!.isAlive) {
      throw new HttpsError('permission-denied', '생존한 플레이어만 행동할 수 있습니다.');
    }
    const role = secretSnap.data()?.role as Role;
    const expectedAction =
      role === 'mafia'
        ? 'mafia_kill'
        : role === 'police'
          ? 'police_check'
          : role === 'doctor'
            ? 'doctor_heal'
            : '';
    if (!expectedAction || expectedAction !== actionType) {
      throw new HttpsError('permission-denied', '직업과 일치하지 않는 행동입니다.');
    }

    const actionId = `${room.matchNumber}_${room.round}_night_${uid}`;
    const actionRef = roomRef.collection('gameActions').doc(actionId);
    const existing = await tx.get(actionRef);
    if (existing.exists) throw new HttpsError('already-exists', '이미 행동을 완료했습니다.');

    tx.set(actionRef, {
      actionId,
      roomId,
      matchNumber: room.matchNumber,
      playerId: uid,
      actionType,
      targetId,
      round: room.round,
      phase: 'night',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    tx.update(roomRef.collection('players').doc(uid), { hasActed: true });
  });

  return { ok: true };
});

export const castVote = onCall({ region: 'asia-northeast3' }, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const uid = request.auth.uid;
  const roomId = String(request.data?.roomId || '');
  const targetId = String(request.data?.targetId || 'skip');
  const roomRef = db.collection('rooms').doc(roomId);

  await db.runTransaction(async (tx) => {
    const roomSnap = await tx.get(roomRef);
    if (!roomSnap.exists) throw new HttpsError('not-found', '방을 찾을 수 없습니다.');
    const room = roomSnap.data()!;
    if (room.status !== 'playing' || room.phase !== 'vote') {
      throw new HttpsError('failed-precondition', '투표 단계가 아닙니다.');
    }

    const playerSnap = await tx.get(roomRef.collection('players').doc(uid));
    if (!playerSnap.exists || !playerSnap.data()!.isAlive) {
      throw new HttpsError('permission-denied', '생존한 플레이어만 투표할 수 있습니다.');
    }

    const actionId = `${room.matchNumber}_${room.round}_vote_${uid}`;
    const actionRef = roomRef.collection('gameActions').doc(actionId);
    if ((await tx.get(actionRef)).exists) {
      throw new HttpsError('already-exists', '이미 투표했습니다.');
    }

    tx.set(actionRef, {
      actionId,
      roomId,
      matchNumber: room.matchNumber,
      playerId: uid,
      actionType: targetId === 'skip' ? 'skip_vote' : 'vote',
      targetId,
      round: room.round,
      phase: 'vote',
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    tx.update(roomRef.collection('players').doc(uid), { hasActed: true });
  });

  return { ok: true };
});

export const advancePhase = onCall({ region: 'asia-northeast3' }, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const uid = request.auth.uid;
  const roomId = String(request.data?.roomId || '');
  const roomRef = db.collection('rooms').doc(roomId);

  await db.runTransaction(async (tx) => {
    const roomSnap = await tx.get(roomRef);
    if (!roomSnap.exists) throw new HttpsError('not-found', '방이 없습니다.');
    const room = roomSnap.data()!;
    if (room.hostId !== uid) throw new HttpsError('permission-denied', '방장만 진행할 수 있습니다.');
    if (room.status !== 'playing') return;

    const playersSnap = await tx.get(roomRef.collection('players'));
    const players = playersSnap.docs.map((d) => d.data() as { uid: string; nickname: string; isAlive: boolean });
    const rosterSnap = await tx.get(roomRef.collection('serverState').doc('roster'));
    const roles = (rosterSnap.data()?.roles || {}) as Record<string, Role>;
    const timeline = [...((rosterSnap.data()?.timeline || []) as Array<{ round: number; phase: string; summary: string }>)];
    const now = admin.firestore.FieldValue.serverTimestamp();

    if (room.phase === 'role_reveal') {
      tx.update(roomRef, {
        phase: 'night',
        phaseEndsAt: Date.now() + room.settings.nightDuration * 1000,
        updatedAt: now,
      });
      return;
    }

    const actionsSnap = await tx.get(
      roomRef
        .collection('gameActions')
        .where('matchNumber', '==', room.matchNumber)
        .where('round', '==', room.round)
        .where('phase', '==', room.phase),
    );
    const actions = actionsSnap.docs.map((d) => d.data());

    if (room.phase === 'night') {
      const mafiaVotes = new Map<string, number>();
      let doctorTarget = '';
      const policeChecks: Array<{ policeUid: string; targetId: string }> = [];

      for (const act of actions) {
        if (act.actionType === 'mafia_kill' && roles[act.playerId] === 'mafia') {
          mafiaVotes.set(act.targetId, (mafiaVotes.get(act.targetId) || 0) + 1);
        } else if (act.actionType === 'doctor_heal' && roles[act.playerId] === 'doctor') {
          doctorTarget = act.targetId;
        } else if (act.actionType === 'police_check' && roles[act.playerId] === 'police') {
          policeChecks.push({ policeUid: act.playerId, targetId: act.targetId });
        }
      }

      let mafiaTarget = '';
      let maxVotes = 0;
      for (const [tid, count] of mafiaVotes.entries()) {
        if (count > maxVotes) {
          maxVotes = count;
          mafiaTarget = tid;
        }
      }

      for (const c of policeChecks) {
        const tp = players.find((p) => p.uid === c.targetId);
        if (tp) {
          const intelId = `${room.matchNumber}_${room.round}_${c.policeUid}`;
          tx.set(roomRef.collection('policeIntel').doc(intelId), {
            intelId,
            roomId,
            matchNumber: room.matchNumber,
            round: room.round,
            policeUid: c.policeUid,
            targetId: c.targetId,
            targetNickname: tp.nickname,
            isMafia: roles[c.targetId] === 'mafia',
            createdAt: now,
          });
        }
      }

      let headline = '평온한 밤이 지나갔습니다';
      let detail = '아무도 희생되지 않았습니다.';
      if (mafiaTarget && mafiaTarget === doctorTarget) {
        headline = '기적적인 구조';
        detail = '의사의 치료로 마피아의 습격을 막아냈습니다.';
      } else if (mafiaTarget) {
        const victim = players.find((p) => p.uid === mafiaTarget && p.isAlive);
        if (victim) {
          victim.isAlive = false;
          headline = `${victim.nickname}님이 습격당했습니다`;
          detail = `지난밤 ${victim.nickname}님이 제거되었습니다.`;
          tx.update(roomRef.collection('players').doc(victim.uid), { isAlive: false, hasActed: false });
        }
      }

      for (const p of players) {
        if (p.isAlive) tx.update(roomRef.collection('players').doc(p.uid), { hasActed: false });
      }

      timeline.push({ round: room.round, phase: 'night', summary: `${headline} — ${detail}` });
      const winner = computeWinner(players, roles);
      if (winner !== 'none') {
        const resultId = `${roomId}_m${room.matchNumber}`;
        tx.set(db.collection('gameResults').doc(resultId), {
          resultId,
          roomId,
          roomCode: room.roomCode,
          winner,
          roundsPlayed: room.round,
          playerResults: players.map((p) => ({
            uid: p.uid,
            nickname: p.nickname,
            role: roles[p.uid] || 'citizen',
            team: roles[p.uid] === 'mafia' ? 'mafia' : 'citizen',
            isAlive: p.isAlive,
            survived: p.isAlive,
          })),
          timeline,
          participantIds: room.playerIds,
          endedAt: now,
        });
        tx.update(roomRef, { status: 'finished', phase: 'result', winner, phaseEndsAt: 0, updatedAt: now });
        return;
      }

      tx.update(roomRef, {
        phase: 'day',
        phaseEndsAt: Date.now() + room.settings.dayDuration * 1000,
        lastSummary: { type: 'night_result', headline, detail, round: room.round },
        updatedAt: now,
      });
      tx.update(roomRef.collection('serverState').doc('roster'), { timeline, updatedAt: now });
      return;
    }

    if (room.phase === 'day') {
      for (const p of players) tx.update(roomRef.collection('players').doc(p.uid), { hasActed: false });
      tx.update(roomRef, {
        phase: 'vote',
        phaseEndsAt: Date.now() + room.settings.voteDuration * 1000,
        updatedAt: now,
      });
      return;
    }

    if (room.phase === 'vote') {
      const tally = new Map<string, number>();
      for (const act of actions) {
        if (act.actionType === 'vote' && act.targetId !== 'skip') {
          tally.set(act.targetId, (tally.get(act.targetId) || 0) + 1);
        }
      }
      let topId = '';
      let topVotes = 0;
      let tie = false;
      for (const [tid, c] of tally.entries()) {
        if (c > topVotes) {
          topVotes = c;
          topId = tid;
          tie = false;
        } else if (c === topVotes && c > 0) {
          tie = true;
        }
      }

      let headline = '처형이 보류되었습니다';
      let detail = '동률 또는 기권으로 아무도 처형되지 않았습니다.';
      if (topId && !tie) {
        const victim = players.find((p) => p.uid === topId && p.isAlive);
        if (victim) {
          victim.isAlive = false;
          headline = `${victim.nickname}님이 추방되었습니다`;
          detail = `${topVotes}표를 받아 도시에서 추방되었습니다.`;
          tx.update(roomRef.collection('players').doc(victim.uid), { isAlive: false, hasActed: false });
        }
      }

      for (const p of players) {
        if (p.isAlive) tx.update(roomRef.collection('players').doc(p.uid), { hasActed: false });
      }
      timeline.push({ round: room.round, phase: 'vote', summary: `${headline} — ${detail}` });

      const winner = computeWinner(players, roles);
      if (winner !== 'none') {
        const resultId = `${roomId}_m${room.matchNumber}`;
        tx.set(db.collection('gameResults').doc(resultId), {
          resultId,
          roomId,
          roomCode: room.roomCode,
          winner,
          roundsPlayed: room.round,
          playerResults: players.map((p) => ({
            uid: p.uid,
            nickname: p.nickname,
            role: roles[p.uid] || 'citizen',
            team: roles[p.uid] === 'mafia' ? 'mafia' : 'citizen',
            isAlive: p.isAlive,
            survived: p.isAlive,
          })),
          timeline,
          participantIds: room.playerIds,
          endedAt: now,
        });
        tx.update(roomRef, { status: 'finished', phase: 'result', winner, phaseEndsAt: 0, updatedAt: now });
        return;
      }

      tx.update(roomRef, {
        phase: 'night',
        round: room.round + 1,
        phaseEndsAt: Date.now() + room.settings.nightDuration * 1000,
        lastSummary: { type: 'vote_result', headline, detail, round: room.round },
        updatedAt: now,
      });
      tx.update(roomRef.collection('serverState').doc('roster'), { timeline, updatedAt: now });
    }
  });

  return { ok: true };
});

export const restartGame = onCall({ region: 'asia-northeast3' }, async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', '로그인이 필요합니다.');
  const uid = request.auth.uid;
  const roomId = String(request.data?.roomId || '');
  const roomRef = db.collection('rooms').doc(roomId);

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(roomRef);
    if (!snap.exists) throw new HttpsError('not-found', '방이 없습니다.');
    const room = snap.data()!;
    if (room.hostId !== uid) throw new HttpsError('permission-denied', '방장만 재시작할 수 있습니다.');
    const playersSnap = await tx.get(roomRef.collection('players'));
    tx.update(roomRef, {
      status: 'waiting',
      phase: 'lobby',
      round: 0,
      matchNumber: room.matchNumber + 1,
      phaseEndsAt: 0,
      winner: 'none',
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });
    for (const d of playersSnap.docs) {
      tx.update(d.ref, { isAlive: true, hasActed: false });
    }
  });
  return { ok: true };
});

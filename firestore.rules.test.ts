/**
 * Adversarial Security Test Suite for Shadow Syndicate Mafia Firestore Rules.
 * Run with Firebase Emulator Suite (`@firebase/rules-unit-testing`).
 */

export interface AdversarialCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: AdversarialCase[] = [
  { id: 1, name: 'Read another player secret role', operation: 'get', path: 'rooms/r1/playerSecrets/victimUid', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'List all secret roles in room', operation: 'list', path: 'rooms/r1/playerSecrets', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Mutate own role mid-game', operation: 'update', path: 'rooms/r1/playerSecrets/attackerUid', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Submit duplicate vote with non-canonical ID', operation: 'create', path: 'rooms/r1/gameActions/1_1_vote_attackerUid_dup', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Vote as eliminated player', operation: 'create', path: 'rooms/r1/gameActions/1_2_vote_deadUid', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Spoof vote for another player', operation: 'create', path: 'rooms/r1/gameActions/1_1_vote_victimUid', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Modify cast vote', operation: 'update', path: 'rooms/r1/gameActions/1_1_vote_attackerUid', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Forge gameResults while room is playing', operation: 'create', path: 'gameResults/r1_1', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Alter winner on finished gameResult', operation: 'update', path: 'gameResults/r1_1', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Citizen reads Mafia-only chat', operation: 'list', path: 'rooms/r1/mafiaMessages', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Scrape active rooms without playerIds filter', operation: 'list', path: 'rooms', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Oversized message injection (>300 chars)', operation: 'create', path: 'rooms/r1/messages/m1', expected: 'PERMISSION_DENIED' },
];

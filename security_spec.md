# Security Specification & Threat Model — Shadow Syndicate Mafia

## 1. Data Invariants
1. **Secret Role Isolation**: `rooms/{roomId}/playerSecrets/{uid}` is readable ONLY by `request.auth.uid == uid` (`allow get`), and `allow list` is unconditionally `false`. Public player documents (`rooms/{roomId}/players/{uid}`) never store `role` or `team`.
2. **One Action / Vote Per Player Per Phase**: `rooms/{roomId}/gameActions/{actionId}` enforces deterministic document ID `{round}_{phase}_{request.auth.uid}` on `create` and forbids `update`/`delete` during active rounds, preventing duplicate voting or vote tampering.
3. **Alive-Only Voting & Night Actions**: Only players with `isAlive == true` in `rooms/{roomId}/players/{request.auth.uid}` can submit actions or votes.
4. **Immutable Game Outcomes**: `gameResults/{roomId}` requires `rooms/{roomId}.status == 'finished'` (via `getAfter`) on creation and forbids client `update` or `delete`.
5. **No Open Room Scraping**: `roomCodes/{roomCode}` forbids `allow list`, allowing only exact `get` lookups by 6-digit code. `rooms` `allow list` restricts queries to rooms where `request.auth.uid in resource.data.playerIds`.
6. **Mafia Channel Secrecy**: `rooms/{roomId}/mafiaMessages/{messageId}` verifies the caller's `playerSecrets/{request.auth.uid}.role == 'mafia'` on both read and write.

## 2. Adversarial Test Matrix ("Dirty Dozen" Payloads)
1. **Read another player's secret role**: `GET rooms/r1/playerSecrets/victimUid` as `attackerUid` -> `PERMISSION_DENIED`.
2. **List all secret roles in room**: `LIST rooms/r1/playerSecrets` as any player -> `PERMISSION_DENIED`.
3. **Self-assign Mafia or mutate role mid-game**: `UPDATE rooms/r1/playerSecrets/attackerUid { role: 'citizen' }` -> `PERMISSION_DENIED`.
4. **Duplicate vote in same round**: `CREATE rooms/r1/gameActions/1_vote_attackerUid_dup` (mismatched ID) -> `PERMISSION_DENIED`.
5. **Vote as eliminated player**: `CREATE rooms/r1/gameActions/2_vote_deadUid` when `isAlive == false` -> `PERMISSION_DENIED`.
6. **Spoof vote on behalf of another player**: `CREATE rooms/r1/gameActions/1_vote_victimUid { playerId: 'victimUid' }` as `attackerUid` -> `PERMISSION_DENIED`.
7. **Modify or delete cast vote**: `UPDATE` or `DELETE` on `rooms/r1/gameActions/1_vote_attackerUid` -> `PERMISSION_DENIED`.
8. **Forge game result before match ends**: `CREATE gameResults/r1` while `rooms/r1.status == 'playing'` -> `PERMISSION_DENIED`.
9. **Alter winner on finished game result**: `UPDATE gameResults/r1 { winner: 'mafia' }` -> `PERMISSION_DENIED`.
10. **Read Mafia secret chat as Citizen**: `LIST rooms/r1/mafiaMessages` when caller's secret role is `'citizen'` -> `PERMISSION_DENIED`.
11. **Scrape all active rooms**: `LIST rooms` without `playerIds array-contains uid` -> `PERMISSION_DENIED`.
12. **Resource poisoning with oversized ID or message**: `CREATE rooms/r1/messages/m1 { text: '<10KB string>' }` or `1.5KB docId` -> `PERMISSION_DENIED`.

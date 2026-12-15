# Security Specification — Inclusion at Work Multiplayer

## 1. Data Invariants
1. A room (`rooms/{roomId}`) must always have a verified creator `hostId == request.auth.uid`, a valid uppercase `roomCode` (4–12 chars), and a bounded `memberIds` array (`1 <= size <= 4`) containing `hostId`.
2. No PII (`email`, `phone`, `address`) may be stored in `rooms` or `rooms/{roomId}/players`. Only public `displayName` (<= 40 chars) and `uid` are permitted.
3. A player document (`rooms/{roomId}/players/{playerId}`) can only exist under an existing room and can only be created/updated/deleted by the matching user (`playerId == request.auth.uid && data.uid == request.auth.uid`) while that user is a member of the parent room.
4. Once `phase == 'gameover'`, scenario mutations (`stepIndex`, `meters`, `lastReaction`) are locked unless resetting back to a fresh session (`phase == 'playing'`).
5. All timestamps (`createdAt`, `updatedAt`) must equal `request.time`.

## 2. Dirty Dozen Attack Payloads (All Must Return PERMISSION_DENIED)
1. Unauthenticated room create (`auth == null`).
2. Unverified email user creating a room (`email_verified == false`).
3. Room creation with `hostId != request.auth.uid` (Identity Spoofing).
4. Room creation with extra ghost field `isAdmin: true` (Shadow Update).
5. Room creation with oversized `roomId` (> 128 chars) or invalid characters (`../bad`).
6. Non-member trying to read `allow list` of `rooms` where `uid` is not in `memberIds` (Query Scraping).
7. Non-member trying to update `rooms/{roomId}` meters or `worldStage` without joining `memberIds`.
8. Player trying to join a full room (`memberIds.size() == 4 -> 5`).
9. Player creating `players/{otherUid}` impersonating another teammate.
10. Player sending `displayName` > 40 chars or `lastReaction` > 240 chars (Resource Poisoning).
11. Client forging `createdAt` or `updatedAt` with a past timestamp instead of `request.time`.
12. Player updating `rooms/{roomId}` with invalid `phase` or invalid `meters.inclusion > 100`.

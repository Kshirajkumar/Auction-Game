# Security Specification — IPL Auction Arena (Firestore)

## 1. Data Invariants
1. Every document write requires an authenticated, email-verified user (`request.auth != null && request.auth.token.email_verified == true`).
2. `rooms/{roomId}` can only be created with `hostUid == request.auth.uid`, `hostAiMessagesUsed == 0`, `hostAiMessageLimit == 8`, and `createdAt == request.time`.
3. `rooms/{roomId}` list queries only return `public` rooms or rooms where `request.auth.uid in resource.data.participantUids`.
4. `participants/{teamCode}` enforces `overseasCount <= 8`, `squadCount <= 25`, `purseRemainingLakhs >= 0`, and `playingXi.size() <= 11`. Only the human owner (`uid == request.auth.uid`) or the room host (for `isBot == true`) may update a participant seat, and humans cannot overwrite another human's claimed franchise seat.
5. Only the room host (`getRoom(roomId).data.hostUid == request.auth.uid`) may change room settings (`bidTimerSeconds`, `playingXiMaxOs`, `fillBots`), finish the auction, trigger AI evaluation, or read/write `hostAiMessages`.
6. `hostAiMessagesUsed` can only increment by `+1` per message and is strictly capped at `<= existing().hostAiMessageLimit` (8).
7. `rooms/{roomId}` cannot transition out of terminal state `completed` once AI evaluation is finalized.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated `rooms/TEST01` create -> DENIED (`request.auth == null`).
2. Spoofed host `create` on `rooms/TEST02` with `hostUid: "victim-uid"` -> DENIED (`hostUid != request.auth.uid`).
3. Shadow field injection on `rooms/TEST03` with `isAdmin: true` -> DENIED (`keys().hasOnly(...)`).
4. Oversized ID injection on `rooms/{1500-char-id}` -> DENIED (`isValidId()`).
5. Non-member trying to read `rooms/PRIVATE1/hostAiMessages` -> DENIED (not `hostUid`).
6. Non-host trying to write `rooms/TEST01/hostAiMessages` -> DENIED (not `hostUid`).
7. Host trying to reset `hostAiMessagesUsed` from `8` back to `0` -> DENIED (must only increment `+1` and `<= hostAiMessageLimit`).
8. Owner trying to buy a 9th overseas player (`overseasCount: 9`) -> DENIED (`overseasCount <= 8`).
9. Owner trying to submit 12 players in `playingXi` -> DENIED (`playingXi.size() <= 11`).
10. Rival owner trying to steal an already-claimed human franchise `participants/MI` -> DENIED (`existing().uid != request.auth.uid && !existing().isBot`).
11. Unscoped `list` query on `rooms` scraping private rooms -> DENIED (`allow list` enforces `visibility == 'public' || uid in participantUids`).
12. Modifying `rooms/TEST01` after `status == 'completed'` -> DENIED (terminal state lock).

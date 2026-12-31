# Security Specification — BabelCall Profiles & Calling

## 1. Data Invariants
1. **PII Isolation**: User email addresses exist ONLY inside `/users/{userId}/private/account`, readable and writable exclusively by the owning verified user (`request.auth.uid == userId`).
2. **Global Handle Uniqueness**: Every `/usernames/{username}` document ID matches `^[a-z0-9_]{3,24}$` and points to a real owner UID (`request.auth.uid`). No user can overwrite, hijack, or delete another user's username.
3. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, `callerUid`, `calleeUid`, and `createdAt` cannot change after creation. Server timestamps (`request.time`) are enforced on every `createdAt` and `updatedAt`.
4. **No Blanket Listing**: `list` on `/users`, `/usernames`, and `/users/{userId}/private` is strictly forbidden to prevent account enumeration. Exact handle lookup uses `get` on `/usernames/{username}`.
5. **Terminal State Locking on Call Invites**: Once a `/callInvites/{inviteId}` reaches `declined`, `missed`, or `ended`, no further updates are permitted. Only the caller or callee can read or update the invite.
6. **1:1 Direct Chat Isolation**: `/directChats/{chatId}` and its `/messages/{messageId}` subcollection are readable/writable ONLY by `participantA` or `participantB` verified via `request.auth.uid`, with `participantUids` strictly bounded to `[participantA, participantB]` (size 2).

## 2. The "Dirty Dozen" Attack Payloads (All Must Return PERMISSION_DENIED)
1. **PII Leak**: User B attempts `get /users/userA/private/account`.
2. **Username Hijack**: User B attempts `create` or `update /usernames/ahmed` when `ahmed` is owned by User A.
3. **Ghost Field Shadow Update**: User A sends `{ displayName: "Ali", isAdmin: true }` to `/users/userA`.
4. **UID Spoofing**: User B creates `/users/userA` with `uid: "userB"`.
5. **Unverified Email Write**: Auth token with `email_verified: false` attempts to create `/users/userA`.
6. **ID Poisoning**: Creating `/users/userA/contacts/aaa... (200 chars)` or invalid characters like `../x`.
7. **Timestamp Forgery**: Creating `/callInvites/inv_1` with a past or future client `createdAt`.
8. **Self-Call Invite**: Creating `/callInvites/inv_2` where `callerUid == calleeUid`.
9. **Caller Forgery**: User B creates `/callInvites/inv_3` with `callerUid: "userA"`.
10. **Terminal Invite Re-open**: Updating a `declined` call invite back to `ringing`.
11. **Value Poisoning**: Updating `durationSec` to `"999999"` or `9999999` on `/users/userA/callLogs/c1`.
12. **Directory Scraping / Chat Eavesdrop**: Running `list /usernames`, `list /directChats` without participant scoping, or User C reading `/directChats/userA__userB/messages/m1`.

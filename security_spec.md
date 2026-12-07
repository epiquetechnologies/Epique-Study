# Security Specification — Socratia Study App

## 1. Data Invariants
1. User profiles (`/users/{userId}`) may only be read, created, and updated by the verified authenticated owner matching `userId`.
2. Courses (`/users/{userId}/courses/{courseId}`) must have `ownerId == request.auth.uid` and can never be transferred to another owner.
3. Messages (`/users/{userId}/courses/{courseId}/messages/{messageId}`) require the parent course document to exist and belong to `request.auth.uid`, and `courseId` in the message payload must match the path `{courseId}`.
4. Highlight notes (`/users/{userId}/highlights/{highlightId}`) must belong to `request.auth.uid` and require the referenced parent course to exist.
5. Public leaderboard entries (`/leaderboard/{userId}`) never contain PII (`email`, `phone`, `address`), are readable only by signed-in users, and may only be created or updated by `request.auth.uid == userId` with strict numeric bounds.
6. All string fields enforce explicit `.size()` bounds and all IDs enforce `^[a-zA-Z0-9_-]+$` up to 128 chars.
7. All `createdAt` and `updatedAt` timestamps must match `request.time` on creation/mutation, and `createdAt` is immutable on update.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on User Create**: `{ uid, displayName, ..., isAdmin: true }` -> Rejected by `keys().hasOnly(...)`.
2. **Owner Spoofing on Course Create**: `{ ownerId: "other_uid", ... }` -> Rejected by `data.ownerId == request.auth.uid`.
3. **Oversized ID Poisoning**: Document ID of 500 characters or invalid symbols `../evil` -> Rejected by `isValidId(id)`.
4. **Unverified Email Write**: Signed in with `email_verified: false` -> Rejected by `isVerifiedUser()`.
5. **Cross-User Profile Read**: User A reads `/users/userB` -> Rejected by `isOwner(userId)`.
6. **Client Timestamp Forgery**: `{ createdAt: "2020-01-01T00:00:00Z" }` -> Rejected by `incoming().createdAt == request.time`.
7. **Orphaned Message Creation**: Creating message under non-existent `courseId` -> Rejected by `exists(/databases/.../courses/$(courseId))`.
8. **Immutable Field Mutation**: Updating `createdAt` or `ownerId` on an existing course -> Rejected by immutability checks and `affectedKeys().hasOnly(...)`.
9. **Value Type Poisoning**: Updating `xp: "999999"` (string instead of number) or `xp: -50` -> Rejected by `isValidLeaderboardEntry()`.
10. **PII Leak via Leaderboard**: Adding `email: "victim@example.com"` to `/leaderboard/{uid}` -> Rejected by `keys().hasOnly(...)`.
11. **Unbounded Array / Payload Exhaustion**: Submitting `content` > 20,000 chars or `diagram.steps` > 40 items -> Rejected by `.size()` checks.
12. **Blanket Collection Listing**: Listing `/users` or another user's `/courses` -> Rejected by default-deny and `resource.data.ownerId == request.auth.uid`.

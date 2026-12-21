# Sara AI Assistant — Security Specification

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every document across `users`, `tickets`, `tasks`, `conversations`, `messages`, `recommendations`, and `analyticsEvents` belongs strictly to one `ownerId` matching `request.auth.uid`.
2. **No Blanket Reads**: Collection `list` queries on `tickets`, `tasks`, `conversations`, `recommendations`, and `analyticsEvents` MUST enforce `resource.data.ownerId == request.auth.uid`. `users` forbids `list`.
3. **Master Gate on Subcollections**: Access to `/conversations/{conversationId}/messages/{messageId}` requires `get()` verification that the parent conversation exists and its `ownerId == request.auth.uid`.
4. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
5. **Verified Identity**: All writes require `request.auth != null && request.auth.token.email_verified == true`.
6. **Strict Schema Enforcement**: Every `create` verifies `keys().hasAll(...)` and `keys().hasOnly(...)`. Every `update` invokes `isValid[Entity](incoming())` AND `incoming().diff(existing()).affectedKeys().hasOnly(...)` action allowlists.
7. **Terminal State Protection**: `analyticsEvents` are append-only (no `update` allowed). Resolved tickets cannot regress fields illegally without explicit reopen action. Dismissed/accepted recommendations cannot accept arbitrary field mutations.
8. **ID & Size Poisoning Guards**: Single-document operations validate `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), and every string checks `.size()` bounds matching `firebase-blueprint.json`.

## 2. Dirty Dozen Attack Payloads
1. **Identity Spoofing on Ticket Create**: `{ ownerId: "other_uid", ... }` -> DENIED (`ownerId == request.auth.uid`).
2. **Unverified Email Write**: Auth token with `email_verified: false` creating a task -> DENIED.
3. **Shadow Field Injection**: Ticket create with extra `{ isAdmin: true }` -> DENIED (`hasOnly`).
4. **ID Poisoning**: Creating `/tasks/` with 200-char ID or `/` / `$` characters -> DENIED (`isValidId`).
5. **Cross-Tenant List Query**: Unfiltered `list` on `/tickets` without `where('ownerId', '==', uid)` -> DENIED.
6. **Orphaned Message Write**: Creating `/conversations/missing_id/messages/m1` -> DENIED (Master Gate `exists`/`get`).
7. **Client Timestamp Forgery**: Creating task with `createdAt: Timestamp(2020-01-01)` -> DENIED (`== request.time`).
8. **Owner Reassignment Update**: Updating task `ownerId` to another UID -> DENIED (immutable `ownerId`).
9. **Value Poisoning Update**: Updating ticket `subject` with a 5000-char string or number -> DENIED (`isValidTicket`).
10. **PII / Profile Snooping**: Reading `/users/other_uid` -> DENIED (`request.auth.uid == userId`).
11. **Mutating Analytics Log**: Calling `update` on `/analyticsEvents/ev1` -> DENIED (`allow update: if false`).
12. **Role / Privilege Shadow Key on User Profile**: Creating `/users/uid` with `{ role: "superadmin" }` -> DENIED (`hasOnly`).

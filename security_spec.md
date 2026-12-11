# IGS Studio CRM — Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document across `users`, `companies`, `contacts`, `outreachActivities`, `jobOpportunities`, `tasks`, `importHistory`, and `activityLogs` belongs to a single verified Firebase user (`ownerId == request.auth.uid`). No cross-user reads or writes are permitted.
2. **Verified Email Mandate**: Every read and write operation requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` can never be changed after document creation; `createdAt` and `updatedAt` must strictly equal `request.time`.
4. **Strict Key Allowlists & Size Bounds**: Every collection enforces exact `keys().hasAll(...)` and `keys().hasOnly(...)` checks on create, `affectedKeys().hasOnly(...)` on update, and explicit `.size()` bounds on every string, array, and map field.
5. **Path ID Hardening**: All single-document operations (`get`, `create`, `update`, `delete`) enforce `isValidId(docId)` (`<= 128` chars matching `^[a-zA-Z0-9_\-]+$`).
6. **Terminal State Lock on Undo**: Once an `importHistory` document has `undone == true`, it cannot be modified again.
7. **Append-Only Activity Logs**: `activityLogs` cannot be modified after creation (only created or deleted by their owner).

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /companies/comp_1` with `auth == null`.
2. **Unverified Email Spoof**: `CREATE /companies/comp_1` with `auth.token.email_verified == false`.
3. **Cross-Tenant List Scrape**: `LIST /companies` without filtering `ownerId == request.auth.uid` (or attempting to list another user's docs).
4. **Identity Spoofing on Create**: `CREATE /companies/comp_1` with `ownerId: "victim_uid"` while signed in as `"attacker_uid"`.
5. **Shadow Ghost Field Injection**: `CREATE /contacts/c_1` with an extra unlisted key `isAdmin: true`.
6. **Ownership Transfer on Update**: `UPDATE /companies/comp_1` attempting to mutate `ownerId` or `createdAt`.
7. **Client Timestamp Forgery**: `CREATE /tasks/t_1` with a forged past/future `createdAt` instead of `serverTimestamp()`.
8. **ID Poisoning Attack**: `CREATE /companies/../../../etc/passwd` or a 300-character ID violating `isValidId()`.
9. **Denial-of-Wallet String Bomb**: `CREATE /companies/comp_2` with a 50KB string in `notes` (limit 5000).
10. **Array Overflow Attack**: `CREATE /companies/comp_3` with 100 entries in `tags` (limit 25).
11. **Terminal State Rollback**: `UPDATE /importHistory/imp_1` changing `undone` from `true` back to `false`.
12. **Activity Log Tampering**: `UPDATE /activityLogs/log_1` attempting to rewrite historical audit text.

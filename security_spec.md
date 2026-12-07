# Security Specification & Payload-First TDD (`firestore.rules`)

## 1. Data Invariants
1. **Firestore Role Separation**: Operational school records, schedules, presets, and settings belong in Cloud SQL PostgreSQL behind Netlify Functions. Firestore handles:
   - `/sync_signals/global`: lightweight non-PII timestamp heartbeat signal for Cloud SQL deltas.
   - `/support_threads/{schoolId}` and `/support_threads/{schoolId}/messages/{messageId}`: real-time chat channel between Admin Sekolah and Master Admin (`yahya.tamtowi@gmail.com`).
2. **Thread & Message Isolation**: Listing `/support_threads` across schools is strictly limited to `isAdmin()` (Master Admin). Queries on `/support_threads/{schoolId}/messages` enforce path-bound `resource.data.schoolId == schoolId` and valid IDs.
3. **Atomic Parent-Child Integrity**: Creating `/support_threads/{schoolId}/messages/{messageId}` enforces `existsAfter(/databases/$(database)/documents/support_threads/$(schoolId))` so orphaned messages cannot exist without a parent thread summary.
4. **Role, Read-Receipt & Deletion Enforcement**:
   - Only verified Master Admin (`isAdmin()`) may create messages with `senderRole == 'master_admin'`, mark `readByMaster = true`, or manage all threads in `Laporan Pelanggan`.
   - School Admin messages must satisfy `senderRole == 'school_admin'`, `readBySchool == true`, `readByMaster == false`.
   - Message body fields (`id`, `schoolId`, `senderRole`, `text`, `createdAt`) are immutable after creation; updates may only toggle `readByMaster` (Master Admin) or `readBySchool` (School Admin on Master Admin messages) along with `updatedAt == request.time`.
   - Both Master Admin (`Laporan Pelanggan`) and path-scoped School Admin (`Hubungi Master Admin` on `support_threads/{schoolId}`) may delete messages within that thread and recompute the parent thread summary (without inflating unread counters) or delete the parent thread when emptied.
5. **Strict Schema & Size Guards**: All writes enforce `hasAll(...) && hasOnly(...)`, bounded string lengths, allowed categories/roles, integer unread bounds (`0..10000`), and server timestamps (`request.time`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Yield `PERMISSION_DENIED`)
1. **Unauthenticated Signal Write**: `request.auth == null` writing to `/sync_signals/global`.
2. **Unverified Email Admin Spoof**: `request.auth.token.email == 'yahya.tamtowi@gmail.com'` with `email_verified: false`.
3. **Cross-School Thread Scraping (`list`)**: Non-admin listing `/support_threads`.
4. **Master Admin Impersonation**: Non-admin creating a message with `senderRole: 'master_admin'`.
5. **Legacy Collection Access**: Reading/writing `/schools/abc`, `/schoolAccounts/s1`, `/appSettings/global`.
6. **Shadow / Ghost Field Injection**: Creating/updating any doc with extra field `{ isAdmin: true }`.
7. **Orphaned Message Write**: Creating `/support_threads/sch1/messages/m1` without parent `/support_threads/sch1` existing or in batch.
8. **Server Timestamp Forgery**: Setting `updatedAt` or `last_updated` to a client-supplied timestamp instead of `request.time`.
9. **Message Text Tampering**: Updating `text`, `senderRole`, or `createdAt` on an existing message.
10. **Oversized Message DoS**: Writing `text` > 1500 characters or `schoolId` > 128 characters.
11. **Path/ID Poisoning**: Creating message where `incoming().schoolId != schoolId` or `incoming().id != messageId`.
12. **Unauthorized Signal Deletion / Unread Inflation**: Non-admin calling `delete` on `/sync_signals/global` or inflating `unreadForMaster` / `unreadForSchool` during summary updates.

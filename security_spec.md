# Security Specification & Payload-First TDD (`firestore.rules`)

## 1. Data Invariants
1. **Firestore Role Separation (Signal-Only)**: Primary application data (school accounts, workspaces, schedules, presets, broadcast logs, global settings, activities, and support chat) is stored in Cloud SQL PostgreSQL behind Netlify Functions. Firestore stores **only** the non-PII synchronization signal document `/sync_signals/global`.
2. **Singleton Document Enforcement**: Only document ID `'global'` under `/sync_signals/{signalId}` may be accessed (`signalId == 'global' && isValidId(signalId)`). Arbitrary document IDs and collection `list` queries (`allow list: if false`) are forbidden.
3. **Zero-PII Public Signal Read**: `/sync_signals/global` contains strictly two fields (`last_updated`, `updated_by` opaque session token) and never holds emails, school names, NPSN, phone numbers, credentials, or operational payloads.
4. **Verified Write & Temporal Integrity**: Only email-verified Firebase authenticated users (`request.auth != null && request.auth.token.email_verified == true`) may create or update `/sync_signals/global`, and `last_updated` MUST strictly equal `request.time` (no client-backdated or forged timestamps).
5. **Strict Schema & ID Guarding**: Payloads must pass `hasAll(['last_updated', 'updated_by']) && hasOnly(['last_updated', 'updated_by'])`, `updated_by` must be a `string` matching `^[a-zA-Z0-9_\-]+$` (1–128 chars), and updates must restrict `affectedKeys().hasOnly(['last_updated', 'updated_by'])`. Deletion is restricted exclusively to the verified Master Admin (`yahya.tamtowi@gmail.com`).

## 2. The "Dirty Dozen" Attack Payloads (All Must Yield `PERMISSION_DENIED`)
1. **Unauthenticated Write**: `request.auth == null` writing to `/sync_signals/global`.
2. **Unverified Email Spoof**: `request.auth.token.email == 'yahya.tamtowi@gmail.com'` with `email_verified: false`.
3. **Collection Scraping (`list`)**: Listing `/sync_signals` with any query.
4. **Non-Singleton Document Injection**: Writing `/sync_signals/other_doc` or `/sync_signals/user_123`.
5. **Legacy Collection Write Attempt**: Writing to `/schools/abc`, `/schoolAccounts/s1`, `/appSettings/global`, or `/supportThreads/t1`.
6. **Shadow / Ghost Field Injection**: Creating/updating `/sync_signals/global` with extra field `{ isAdmin: true, payload: "hacked" }`.
7. **Missing Required Field**: Writing `{ last_updated: request.time }` without `updated_by`.
8. **Server Timestamp Forgery**: Setting `last_updated` to a client-supplied timestamp instead of `request.time`.
9. **Empty `updated_by` Spoof**: Writing `{ last_updated: request.time, updated_by: "" }`.
10. **Oversized `updated_by` DoS**: Writing `updated_by` > 128 characters.
11. **Path/Regex Poisoning in `updated_by` or `signalId`**: Injecting invalid characters (`../admin`, spaces, quotes) into `updated_by` or `{signalId}`.
12. **Unauthorized Signal Deletion**: Non-admin authenticated user calling `delete` on `/sync_signals/global`.

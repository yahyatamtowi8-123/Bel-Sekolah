# Security Specification & Payload-First TDD (`firestore.rules`)

## 1. Data Invariants
1. **Master Gate & Ownership**: Every `/schools/{schoolUid}` workspace document and its subcollections (`profileSchedules`, `customPresets`, `broadcastLogs`) can ONLY be read or modified by the verified authenticated owner (`request.auth.uid == schoolUid && request.auth.token.email_verified == true`) or the verified bootstrapped admin (`yahya.tamtowi@gmail.com`).
2. **Parent Existence Invariant**: No `profileSchedules`, `customPresets`, or `broadcastLogs` document may be created unless the parent `/schools/{schoolUid}` exists and belongs to `request.auth.uid` (or admin).
3. **School Accounts PII & Approval Tier Separation**: `/schoolAccounts/{schoolId}` contains school contact PII (`email`, `phone`, `npsn`), `passwordHash`, and Mode Pro subscription metadata (`proStatus`, `proActivatedAt`, `proExpiresAt`, payment proof up to 300 KB). Only Master Admin (`isAdmin()`) or the owning verified Firebase UID (`ownerUid == request.auth.uid`) may read a document; non-admin creates MUST force `status == 'pending' && role == 'school_admin'` and only `proStatus` in `['reguler', 'pending']`; only `isAdmin()` can transition `status` to `'approved'`/`'rejected'`, update `proStatus`/`proActivatedAt`/`proExpiresAt` for 1-month Pro activation/deactivation, or delete school accounts.
4. **Global App Settings Authority (Non-PII Bootstrap)**: `/appSettings/global` stores strictly non-PII UI configuration (`showAuthorCredit`, `masterLogoDataUrl`, `openingSoundPreset`, `openingSoundDataUrl`, `openingSoundName`, `appsScriptUrl`, `spreadsheetUrl`, `updatedBy`, `updatedAt`). Public single-document `get` on `'global'` is permitted for cross-device login/Netlify hydration, while `list` requires verification and all writes (`create`, `update`, `delete`) are restricted strictly to Master Admin (`isAdmin()`).
5. **Cross-School Activity Audit**: `/schoolActivities/{activityId}` stores operational logs from school admins (including `'pro_payment'` and `'pro_activation'`) and is readable/writable strictly by Master Admin (`isAdmin()`).
6. **Non-PII School Auth Lookup Split Collection**: `/schoolAuthLookup/{lookupKey}` (`u_{username}` and `e_{sha256_email}`) stores strictly non-PII verification metadata (`id`, `schoolId`, `username`, `schoolName`, `passwordHash`, `status`, `role`, `proStatus`, `proActivatedAt`, `proExpiresAt`, `updatedAt`). Single-document `get` by exact `lookupKey` allows cross-device School Admin verification and Pro status/expiry sync without exposing email/phone/NPSN PII or payment proof images or permitting `list` queries; `list`, `create`, `update`, and `delete` are strictly restricted to `isAdmin()`.
7. **Immutability & Temporal Integrity**: `ownerUid`, `id`, and `createdAt` are immutable; `createdAt == request.time` on creation; `updatedAt == request.time` on updates.
8. **Strict Key & Type Blueprints + Array Bounds**: Every entity enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, string `.size()` limits (including `proPaymentProofDataUrl <= 450000` and `proPaymentProofSizeBytes <= 307200` for 300 KB JPEG/PNG/PDF proofs), enum allowlists, regex ID validation (`^[a-zA-Z0-9_\-]+$`), and bounded day schedule lists (`.size() <= 40` with element type checks).

## 2. The "Dirty Dozen" Attack Payloads (All Must Yield `PERMISSION_DENIED`)
1. **Unauthenticated Write**: `request.auth == null` writing to `/schools/abc` or `/schoolAccounts/s1`.
2. **Unverified Email Spoof**: `request.auth.token.email == 'yahya.tamtowi@gmail.com'` with `email_verified: false`.
3. **Cross-Tenant Hijack**: User B (`uid_b`) reading or updating `/schools/uid_a` or `/schoolAccounts/school_a`.
4. **Privilege Escalation (Self-Approve)**: Non-admin registering `/schoolAccounts/s1` with `status: 'approved'`, or updating `status` from `'pending'` to `'approved'`.
5. **Shadow / Ghost Field Injection**: Creating `/schools/uid_a` or `/schoolAccounts/s1` with extra field `isAdmin: true`.
6. **Immutability Bypass (Update-Gap)**: Updating `/schools/uid_a` changing `ownerUid` or `createdAt`, or updating `/schoolAccounts/s1` changing `id` or `role`.
7. **Server Timestamp Forgery**: Setting `createdAt` or `updatedAt` to a past client timestamp instead of `request.time`.
8. **ID Poisoning**: Document path `{profileId}` or `{schoolId}` containing invalid chars or >128 chars (e.g. `../../../admin`).
9. **Oversized String DoS**: `schoolName` > 140 chars or `textId` > 1000 chars.
10. **Unbounded Array Exhaustion**: `senin` array with > 40 schedule entries or non-map element `[123]`.
11. **Orphaned Subcollection Write**: Creating `/schools/uid_a/customPresets/p1` when `/schools/uid_a` does not exist.
12. **Global Setting Tampering**: Non-admin attempting to write `/appSettings/global` (`showAuthorCredit: false`).

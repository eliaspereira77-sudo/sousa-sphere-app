# Security Specification — SOUSA Sphere Auditor Técnico (Firestore Rules)

## 1. Data Invariants
1. **Strict PII Isolation (`/users/{userId}`):** User documents contain PII (`email`) and are strictly readable/writable only by `request.auth.uid == userId` with `request.auth.token.email_verified == true`. No `list` queries on `/users` are permitted.
2. **Owner-Scoped Audit Snapshots (`/auditRuns/{runId}`):** Every `AuditRun` belongs to a single verified owner (`ownerId == request.auth.uid`). `list` queries MUST match `resource.data.ownerId == request.auth.uid`.
3. **Immutable Ownership & Timestamps:** `ownerId`, `uid`, and `createdAt` can NEVER change after creation. `createdAt` (on create) and `updatedAt` (on create/update) MUST strictly equal `request.time`.
4. **Terminal State Locking:** Once `AuditRun.status` transitions from `'open'` to `'resolved'`, no further updates are permitted.
5. **Master Gate Subcollection Integrity (`/auditRuns/{runId}/diagnostics/{diagId}`):** A `DiagnosticLog` cannot be created or read unless the parent `/auditRuns/{runId}` exists and belongs to `request.auth.uid`. Writes are blocked if the parent `AuditRun` is `'resolved'`.
6. **Bounded Payloads & Path Hardening:** Every single-document operation validates `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars), every string enforces `.size()` bounds matching `firebase-blueprint.json`, and `fileNames` is bounded to `1..50` items with first-element type validation.
7. **Owner-Scoped Boost Validity (`/adsBoosts/{boostId}`):** Contains ZERO Pix keys, tokens, CPF, or payer PII. Strictly scoped to verified `ownerId == request.auth.uid`, validates `planDays in [1, 3, 7, 30]` and exact `totalCents == planDays * 600`, enforces `patrocinadoLabel == 'Patrocinado'` and `gateway == 'Mercado Pago'`, locks `expired` as terminal state, and blocks cross-owner reads/writes.

## 2. The "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Read/Write:** `get('/auditRuns/run-1')` with `auth == null`.
2. **Unverified Email Write:** `create('/auditRuns/run-1', validPayload)` where `auth.token.email_verified == false`.
3. **PII Blanket Leak:** User B attempts `get('/users/userA')` or `list('/users')`.
4. **Identity Spoofing on Create:** User A attempts `create('/auditRuns/run-2', { ...valid, ownerId: 'userB' })`.
5. **Shadow / Ghost Field Injection:** User A sends `{ ...validAuditRun, isAdmin: true, verifiedByServer: true }` or `{ ...validAdsBoost, pixKey: 'leaked' }` on create or update.
6. **ID Poisoning Attack:** User A attempts `create('/auditRuns/' + 'a'.repeat(300) + '!@#', validPayload)`.
7. **Denial-of-Wallet Oversized String:** User A sends `notes` with `2001` chars or `markdownSummary` with `25000` chars.
8. **Array Flooding / Bad Element Type:** User A sends `fileNames` with `51` items or `fileNames: [12345]`.
9. **Client Timestamp Forgery:** User A sends `createdAt: new Date('2020-01-01')` instead of `serverTimestamp()` (`request.time`).
10. **Immutable Field Mutation:** User A updates `ownerId`, `intentId`, or `createdAt` on an existing `AuditRun` or `AdsBoost`.
11. **Terminal State Bypass:** User A attempts to update `notes` on a `'resolved'` `AuditRun` or reactivate an `'expired'` `AdsBoost`.
12. **Orphaned / Cross-Owner Subcollection Write & Pricing Tampering:** User A creates `/auditRuns/nonexistent-or-userB-run/diagnostics/diag-1`, or attempts `create('/adsBoosts/ads_1', { ...valid, planDays: 30, totalCents: 1 })`.

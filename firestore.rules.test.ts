/**
 * Phase 0 Payload-First Security Test Specification for SOUSA Sphere — Auditor Técnico.
 * Verifies that all "Dirty Dozen" adversarial payloads are rejected by firestore.rules.
 * Intended to be executed against the Firebase Local Emulator Suite when running rules unit tests.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated read of auditRuns',
    operation: 'get',
    path: '/auditRuns/run_001',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email creating an AuditRun',
    operation: 'create',
    path: '/auditRuns/run_002',
    auth: { uid: 'user_a', email_verified: false },
    payload: { ownerId: 'user_a', title: 'Audit', status: 'open' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-user PII read on /users/{userId}',
    operation: 'get',
    path: '/users/user_a',
    auth: { uid: 'user_b', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Identity spoofing ownerId on create',
    operation: 'create',
    path: '/auditRuns/run_004',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_b', title: 'Spoofed Audit', status: 'open' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Shadow field injection (isAdmin)',
    operation: 'create',
    path: '/auditRuns/run_005',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', title: 'Shadow', isAdmin: true, status: 'open' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'ID poisoning with oversized invalid characters',
    operation: 'create',
    path: `/auditRuns/${'x'.repeat(200)}!@#`,
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', title: 'Poison ID', status: 'open' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Oversized notes field exceeding 2000 chars',
    operation: 'create',
    path: '/auditRuns/run_007',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', title: 'Oversized', notes: 'a'.repeat(2001), status: 'open' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Invalid fileNames array element type',
    operation: 'create',
    path: '/auditRuns/run_008',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', title: 'Bad Array', fileNames: [12345], status: 'open' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-forged createdAt timestamp',
    operation: 'create',
    path: '/auditRuns/run_009',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', title: 'Forged Time', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable ownerId mutation on update',
    operation: 'update',
    path: '/auditRuns/run_001',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_b' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Terminal state bypass (mutating resolved AuditRun)',
    operation: 'update',
    path: '/auditRuns/run_resolved',
    auth: { uid: 'user_a', email_verified: true },
    payload: { status: 'open', notes: 'Reopening locked audit' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Orphaned or cross-owner diagnostic subcollection write',
    operation: 'create',
    path: '/auditRuns/run_owned_by_b/diagnostics/diag_001',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', runId: 'run_owned_by_b', level: 'error', origin: 'network', message: 'Injected' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 13,
    name: 'AdsBoost pricing tampering (planDays 30 with totalCents 1)',
    operation: 'create',
    path: '/adsBoosts/ads_tamper_01',
    auth: { uid: 'user_a', email_verified: true },
    payload: { ownerId: 'user_a', intentId: 'ads_tamper_01', listingId: 'mkt-1', title: 'Oferta', planDays: 30, totalCents: 1, status: 'approved' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 14,
    name: 'AdsBoost cross-owner read attempt',
    operation: 'get',
    path: '/adsBoosts/ads_owned_by_b',
    auth: { uid: 'user_a', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
];

#!/usr/bin/env node
/**
 * SOUSA SPHERE — Rotina de Limpeza de Go-Live (Lei SSOT <= 350 linhas · Regra 0800)
 *
 * Remove EXCLUSIVAMENTE usuários fictícios de teste (seed/mock) e publicações de teste,
 * preservando permanentemente a conta do Usuário 01 (Elias Pereira de Sousa), todo o seu
 * histórico, foto, capa, publicações e configurações.
 *
 * Uso:
 *   node scripts/sousa_golive_cleanup.mjs            # modo --dry-run seguro (Standby Local 0800)
 *   node scripts/sousa_golive_cleanup.mjs --apply    # aplica limpeza in-place no Go-Live autorizado
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const FOUNDER_EMAIL = (process.env.SOUSA_FOUNDER_EMAIL || '').trim().toLowerCase();
const FOUNDER_HANDLE = '@eliassousa';
const FOUNDER_NAME_RE = /^elias\s+pereira\s+de\s+sousa$/i;

const FICTITIOUS_NAME_RE =
  /^(ana\s+clara|carlos\s+mendes|uno\s+pardo|usu[aá]rio\s+teste|teste\b|demo\b|mock\b|seed\b|fake\b)/i;
const FICTITIOUS_EMAIL_RE =
  /(?:^(?:test|teste|demo|mock|seed|fake)|@example\.com$|@test\.local$|@mock\.local$)/i;
const FICTITIOUS_HANDLE_RE = /^@(?:test|teste|demo|mock|seed|fake|anaclara|carlosmendes|unopardo)/i;

export function isProtectedUser01(record) {
  if (!record || typeof record !== 'object') return false;
  const email = String(record.email || '').trim().toLowerCase();
  const handle = String(record.username || record.handle || '').trim().toLowerCase();
  const name = String(record.fullName || record.name || record.author || '').trim();
  const id = String(record.id || record.uid || '').trim();
  return (
    id === '#001' ||
    id === 'user-001' ||
    (Boolean(FOUNDER_EMAIL) && email === FOUNDER_EMAIL) ||
    handle === FOUNDER_HANDLE ||
    FOUNDER_NAME_RE.test(name)
  );
}

export function isFictitiousTestRecord(record) {
  if (!record || typeof record !== 'object') return false;
  if (isProtectedUser01(record)) return false; // Trava absoluta: Usuário 01 NUNCA é removido
  const name = String(record.fullName || record.name || record.author || '').trim();
  const email = String(record.email || '').trim().toLowerCase();
  const handle = String(record.username || record.handle || '').trim().toLowerCase();
  return Boolean(
    record.isMock === true ||
      record.isSeed === true ||
      record.isTestUser === true ||
      FICTITIOUS_NAME_RE.test(name) ||
      FICTITIOUS_EMAIL_RE.test(email) ||
      FICTITIOUS_HANDLE_RE.test(handle)
  );
}

function canonicalSortJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalSortJson).join(',')}]`;
  const entries = Object.keys(value)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalSortJson(value[k])}`);
  return `{${entries.join(',')}}`;
}

function sha256Hex(raw) {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

function scrubStateObject(stateObj) {
  if (!stateObj || typeof stateObj !== 'object') {
    return { removedAccounts: 0, removedPosts: 0, removedStories: 0, removedThreads: 0 };
  }
  let removedAccounts = 0;
  let removedPosts = 0;
  let removedStories = 0;
  let removedThreads = 0;

  if (Array.isArray(stateObj.registeredAccounts)) {
    const before = stateObj.registeredAccounts.length;
    stateObj.registeredAccounts = stateObj.registeredAccounts.filter(
      (acc) => isProtectedUser01(acc) || !isFictitiousTestRecord(acc)
    );
    removedAccounts = before - stateObj.registeredAccounts.length;
  }

  if (Array.isArray(stateObj.posts)) {
    const before = stateObj.posts.length;
    stateObj.posts = stateObj.posts.filter(
      (post) => isProtectedUser01(post) || !isFictitiousTestRecord(post)
    );
    removedPosts = before - stateObj.posts.length;
  }

  if (Array.isArray(stateObj.stories)) {
    const before = stateObj.stories.length;
    stateObj.stories = stateObj.stories.filter(
      (st) => isProtectedUser01(st) || !isFictitiousTestRecord(st)
    );
    removedStories = before - stateObj.stories.length;
  }

  if (Array.isArray(stateObj.messengerThreads)) {
    const before = stateObj.messengerThreads.length;
    stateObj.messengerThreads = stateObj.messengerThreads.filter(
      (th) => th?.pinned || isProtectedUser01(th) || !isFictitiousTestRecord(th)
    );
    removedThreads = before - stateObj.messengerThreads.length;
  }

  return { removedAccounts, removedPosts, removedStories, removedThreads };
}

export function runGoLiveCleanup({ rootDir = process.cwd(), apply = false } = {}) {
  const checkpointDir = path.resolve(rootDir, '.sousa_checkpoints');
  const targets = [
    path.resolve(checkpointDir, 'sphere_sync_state.json'),
    path.resolve(checkpointDir, 'state_prefix_checkpoint.json'),
  ];

  const report = {
    mode: apply ? 'APPLY_GO_LIVE' : 'DRY_RUN_STANDBY_0800',
    user01Protected: {
      name: 'Elias Pereira de Sousa',
      handle: FOUNDER_HANDLE,
      emailConfigured: Boolean(FOUNDER_EMAIL),
      preserved: true,
    },
    filesScanned: 0,
    filesModified: 0,
    totals: { removedAccounts: 0, removedPosts: 0, removedStories: 0, removedThreads: 0 },
  };

  for (const filePath of targets) {
    if (!filePath.startsWith(checkpointDir + path.sep) || !fs.existsSync(filePath)) continue;
    report.filesScanned += 1;
    const raw = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const stateRef = raw?.state || raw?.payload?.state || null;
    const stats = scrubStateObject(stateRef);
    const totalRemoved =
      stats.removedAccounts + stats.removedPosts + stats.removedStories + stats.removedThreads;

    report.totals.removedAccounts += stats.removedAccounts;
    report.totals.removedPosts += stats.removedPosts;
    report.totals.removedStories += stats.removedStories;
    report.totals.removedThreads += stats.removedThreads;

    if (totalRemoved > 0 && apply) {
      if (raw.payload && typeof raw.sha256 === 'string') {
        raw.sha256 = sha256Hex(canonicalSortJson(raw.payload));
      } else if (raw.profile && typeof raw.revision === 'number') {
        raw.revision += 1;
        raw.updatedAt = new Date().toISOString();
        raw.sha256 = sha256Hex(
          canonicalSortJson({ revision: raw.revision, updatedAt: raw.updatedAt, profile: raw.profile })
        );
      }
      const tmp = `${filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(raw, null, 2), 'utf8');
      fs.renameSync(tmp, filePath);
      report.filesModified += 1;
    }
  }

  return report;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const apply = process.argv.includes('--apply');
  const result = runGoLiveCleanup({ apply });
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

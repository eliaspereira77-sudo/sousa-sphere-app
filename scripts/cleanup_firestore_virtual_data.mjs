#!/usr/bin/env node
/**
 * SOUSA Sphere — Limpeza Segura de Dados Virtuais/Teste no Cloud Firestore (Regra 0800)
 * Zero dependencias externas (usa REST API oficial do Firestore + fetch nativo).
 *
 * Uso (SEMPRE rode dry-run primeiro):
 *   GOOGLE_ACCESS_TOKEN="$(gcloud auth print-access-token)" node scripts/cleanup_firestore_virtual_data.mjs --founder-uid=<UID_REAL>
 *   GOOGLE_ACCESS_TOKEN="$(gcloud auth print-access-token)" node scripts/cleanup_firestore_virtual_data.mjs --founder-uid=<UID_REAL> --apply --confirm-clean=sousa-itinga-v2
 *
 * Opcoes:
 *   --project=<id>          Padrao: projectId de firebase-applet-config.json (sousa-itinga-v2)
 *   --database=<dbId>       Padrao: firestoreDatabaseId de firebase-applet-config.json (ou "(default)")
 *   --founder-uid=<uid>     OBRIGATORIO no modo --apply (UID real de Elias Pereira de Sousa)
 *   --keep-founder-posts    Mantem documentos em posts/comments cujo ownerId/authorUid == founder-uid
 *   --apply                 Executa exclusoes reais (exige --confirm-clean=<projectId>)
 */
import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

const COLLECTIONS = ['posts', 'comments', 'likes', 'notifications', 'public_profiles', 'users'];
const FOUNDER_NAME_RE = /^elias\s+pereira\s+de\s+sousa$/i;
const FOUNDER_HANDLE = '@eliassousa';

function parseArgs(argv) {
  const args = { apply: false, keepFounderPosts: false, project: '', database: '', founderUid: '', confirmClean: '' };
  for (const a of argv) {
    if (a === '--apply') args.apply = true;
    else if (a === '--keep-founder-posts') args.keepFounderPosts = true;
    else if (a.startsWith('--project=')) args.project = a.slice(10).trim();
    else if (a.startsWith('--database=')) args.database = a.slice(11).trim();
    else if (a.startsWith('--founder-uid=')) args.founderUid = a.slice(14).trim();
    else if (a.startsWith('--confirm-clean=')) args.confirmClean = a.slice(16).trim();
  }
  return args;
}

function loadDefaultConfig() {
  const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  if (!fs.existsSync(cfgPath)) return { projectId: 'sousa-itinga-v2', firestoreDatabaseId: '(default)' };
  return JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
}

function readAccessToken() {
  const envTok = (process.env.GOOGLE_ACCESS_TOKEN || '').trim();
  if (envTok) return envTok;
  try {
    return execSync('gcloud auth print-access-token', { stdio: ['ignore', 'pipe', 'ignore'] }).toString('utf8').trim();
  } catch {
    return '';
  }
}

function fieldStr(fields, key) {
  const f = fields && fields[key];
  return f && typeof f.stringValue === 'string' ? f.stringValue.trim() : '';
}

function isProtectedDoc(collection, docId, docObj, founderUid, keepFounderPosts) {
  const fields = docObj.fields || {};
  const name = fieldStr(fields, 'displayName') || fieldStr(fields, 'fullName') || fieldStr(fields, 'name');
  const handle = (fieldStr(fields, 'username') || fieldStr(fields, 'handle')).toLowerCase();
  const uid = fieldStr(fields, 'uid') || fieldStr(fields, 'ownerId') || fieldStr(fields, 'authorUid');
  const founderEmail = (process.env.SOUSA_FOUNDER_EMAIL || '').trim().toLowerCase();
  const docEmail = fieldStr(fields, 'email').toLowerCase();

  if (collection === 'users' || collection === 'public_profiles') {
    if (founderUid && (docId === founderUid || uid === founderUid)) return true;
    if (handle === FOUNDER_HANDLE || FOUNDER_NAME_RE.test(name)) return true;
    if (founderEmail && docEmail === founderEmail) return true;
    return false;
  }
  if (keepFounderPosts && founderUid && (uid === founderUid || docId === founderUid)) return true;
  return false;
}

async function listCollectionDocs(baseUrl, collection, token) {
  const docs = [];
  let pageToken = '';
  do {
    const qs = new URLSearchParams({ pageSize: '200' });
    if (pageToken) qs.set('pageToken', pageToken);
    const res = await fetch(`${baseUrl}/${encodeURIComponent(collection)}?${qs}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 404) return docs;
    if (!res.ok) throw new Error(`HTTP ${res.status} ao listar ${collection}: ${await res.text()}`);
    const data = await res.json();
    if (Array.isArray(data.documents)) docs.push(...data.documents);
    pageToken = data.nextPageToken || '';
  } while (pageToken);
  return docs;
}

async function deleteDocByName(docName, token) {
  const res = await fetch(`https://firestore.googleapis.com/v1/${docName}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ao remover ${docName}: ${await res.text()}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cfg = loadDefaultConfig();
  const project = args.project || cfg.projectId || 'sousa-itinga-v2';
  const database = args.database || cfg.firestoreDatabaseId || '(default)';
  if (!project) throw new Error('Informe --project=<firebase-project-id>.');

  if (args.apply) {
    if (!args.founderUid) throw new Error('TRAVA DE SEGURANCA: --apply exige --founder-uid=<UID_REAL>.');
    if (args.confirmClean !== project) throw new Error(`TRAVA DE SEGURANCA: --apply exige --confirm-clean=${project}.`);
  }

  const token = readAccessToken();
  if (!token) {
    process.stderr.write('ERRO: Defina GOOGLE_ACCESS_TOKEN ou autentique com `gcloud auth login`.\n');
    process.exit(1);
  }

  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(project)}/databases/${encodeURIComponent(database)}/documents`;
  const summary = {
    mode: args.apply ? 'APPLY' : 'DRY_RUN',
    project,
    database,
    founderUid: args.founderUid || '(nao informado — protecao por nome/handle ativa)',
    collections: {},
  };

  for (const col of COLLECTIONS) {
    const docs = await listCollectionDocs(baseUrl, col, token);
    const toKeep = [];
    const toDelete = [];
    for (const d of docs) {
      const docId = String(d.name || '').split('/').pop() || '';
      if (isProtectedDoc(col, docId, d, args.founderUid, args.keepFounderPosts)) toKeep.push(docId);
      else toDelete.push({ docId, name: d.name });
    }
    let deleted = 0;
    if (args.apply) {
      for (const item of toDelete) {
        await deleteDocByName(item.name, token);
        deleted += 1;
      }
    }
    summary.collections[col] = {
      total: docs.length,
      preserved: toKeep.length,
      preservedIds: toKeep,
      candidatesToDelete: toDelete.length,
      deleted,
      sampleIds: toDelete.slice(0, 15).map((x) => x.docId),
    };
  }

  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
}

main().catch((err) => {
  process.stderr.write(`FALHA: ${err.message}\n`);
  process.exit(1);
});

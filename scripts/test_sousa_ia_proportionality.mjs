#!/usr/bin/env node
/**
 * SOUSA 2.0 & SOUSA Sphere — Automated Proportionality & SSOT Audit Suite
 * Tests unit router, static SSOT/guardian invariants, and live HTTP /api/sousa-ia/chat.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const loadedRouter = require('../src/master/js/sousa-demand-router.js');
const router = typeof loadedRouter?.classifyDemand === 'function' ? loadedRouter : globalThis.SousaDemandRouter;

const ROOT = process.cwd();
const LIVE_MODE = process.argv.includes('--live');
const BASE_URL = process.env.SOUSA_TEST_URL || 'http://127.0.0.1:3000';

const FORBIDDEN_GREETING_TERMS = [
  'posso transformar essa ideia em um rascunho pronto',
  'recebi sua mensagem na sousa ia',
  'cadastro 13+',
  'webp',
  'google maps',
  'messenger',
];

const results = [];
let failures = 0;

function assert(name, condition, detail = '') {
  if (condition) {
    results.push(`[PASS] ${name}${detail ? ` :: ${detail}` : ''}`);
  } else {
    failures += 1;
    results.push(`[FAIL] ${name}${detail ? ` :: ${detail}` : ''}`);
  }
}

function checkNoForbiddenTerms(text) {
  const low = String(text || '').toLowerCase();
  return FORBIDDEN_GREETING_TERMS.filter((term) => low.includes(term));
}

function runUnitTests() {
  // a) "Oi"
  const c1 = router.classifyDemand('Oi');
  const r1 = router.buildProportionalOfflineReply('Oi');
  const w1 = router.countWords(r1.reply);
  const bad1 = checkNoForbiddenTerms(r1.reply);
  assert(
    'UNIT (a) "Oi" -> Nivel 1, <=12 palavras, zero lista de recursos, is_publishable=false',
    c1.level === 1 && r1.is_publishable === false && w1 <= 12 && bad1.length === 0,
    `level=${c1.level} words=${w1} pub=${r1.is_publishable} reply="${r1.reply}"`
  );

  // b) "Qual o status do sistema?"
  const c2 = router.classifyDemand('Qual o status do sistema?');
  const r2 = router.buildProportionalOfflineReply('Qual o status do sistema?');
  const w2 = router.countWords(r2.reply);
  const bad2 = checkNoForbiddenTerms(r2.reply);
  assert(
    'UNIT (b) "Qual o status do sistema?" -> Nivel 2, resposta objetiva curta, is_publishable=false',
    c2.level === 2 && r2.is_publishable === false && w2 <= 30 && bad2.length === 0,
    `level=${c2.level} words=${w2} pub=${r2.is_publishable} reply="${r2.reply}"`
  );

  // c) "Criar publicação sobre tecnologia em Itinga do Pará"
  const c3 = router.classifyDemand('Criar publicação sobre tecnologia em Itinga do Pará');
  const r3 = router.buildProportionalOfflineReply('Criar publicação sobre tecnologia em Itinga do Pará');
  const low3 = r3.reply.toLowerCase();
  assert(
    'UNIT (c) "Criar publicação sobre tecnologia em Itinga do Pará" -> Nivel 3, rascunho completo, is_publishable=true',
    c3.level === 3 &&
      r3.is_publishable === true &&
      low3.includes('tecnologia') &&
      low3.includes('itinga do pará'),
    `level=${c3.level} pub=${r3.is_publishable} chars=${r3.reply.length}`
  );
  // d) Etiqueta Lorde Inglês + nome + turno local + idioma nativo + Cronos IA
  const rMorning = router.buildProportionalOfflineReply('Oi', { userName: 'Elias Pereira de Sousa', hour: 9, lang: 'pt-BR' });
  const rEvening = router.buildProportionalOfflineReply('Oi', { userName: 'Elias Pereira de Sousa', hour: 21, lang: 'pt-BR' });
  const rEn = router.buildProportionalOfflineReply('Hello', { userName: 'Elias Pereira de Sousa', hour: 9 });
  const rCronos = router.buildProportionalOfflineReply('Oi', { persona: 'cronos', userName: 'Elias Pereira de Sousa', hour: 15 });
  assert(
    'UNIT (d) SOUSA Jarvis -> nome, turno local (manha/tarde/noite), idioma nativo e Cronos IA',
    rMorning.reply.includes('Bom dia, Elias') &&
      rEvening.reply.includes('Boa noite, Elias') &&
      rEn.reply.includes('Good morning, Elias') &&
      rCronos.reply.includes('Boa tarde, Elias') &&
      rCronos.reply.includes('Cronos IA') &&
      router.countWords(rMorning.reply) <= 12 &&
      router.countWords(rCronos.reply) <= 12,
    `manha="${rMorning.reply}" | noite="${rEvening.reply}" | en="${rEn.reply}" | cronos="${rCronos.reply}"`
  );
}

function runStaticAudit() {
  const jsDir = path.join(ROOT, 'src/master/js');
  const cssDir = path.join(ROOT, 'src/master/css');
  const jsFiles = fs.readdirSync(jsDir).filter((f) => f.endsWith('.js'));
  const cssFiles = fs.readdirSync(cssDir).filter((f) => f.endsWith('.css'));

  const overCap = [];
  const badSyntax = [];
  const innerHtmlHits = [];
  const consoleLogHits = [];
  const fictitiousHits = [];
  const promoHits = [];

  for (const f of jsFiles) {
    const full = path.join(jsDir, f);
    const content = fs.readFileSync(full, 'utf8');
    const lines = content.split('\n').length;
    if (lines > 350) overCap.push(`${f}:${lines}`);
    try {
      execFileSync(process.execPath, ['-c', full], { stdio: 'pipe' });
    } catch {
      badSyntax.push(f);
    }
    if (/\.innerHTML\s*=/.test(content)) innerHtmlHits.push(f);
    if (/\bconsole\.log\s*\(/.test(content)) consoleLogHits.push(f);
    if (/\b(Ana Clara|Carlos Mendes|Uno Pardo)\b/i.test(content)) fictitiousHits.push(f);
    if (/posso transformar essa ideia em um rascunho pronto|Recebi sua mensagem na SOUSA IA/i.test(content)) {
      promoHits.push(f);
    }
  }

  for (const f of cssFiles) {
    const full = path.join(cssDir, f);
    const lines = fs.readFileSync(full, 'utf8').split('\n').length;
    if (lines > 350) overCap.push(`${f}:${lines}`);
  }

  const checkExtraFiles = [
    'server.ts',
    'src/components/SousaIAModal.tsx',
    'src/master/sousa_sphere_v2_1_local.html',
  ];
  for (const rel of checkExtraFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (/posso transformar essa ideia em um rascunho pronto|Recebi sua mensagem na SOUSA IA/i.test(content)) {
      promoHits.push(rel);
    }
  }

  const modalSrc = fs.readFileSync(path.join(ROOT, 'src/components/SousaIAModal.tsx'), 'utf8');
  const htmlSrc = fs.readFileSync(path.join(ROOT, 'src/master/sousa_sphere_v2_1_local.html'), 'utf8');
  const modalGated = modalSrc.includes("msg.role === 'assistant' && msg.is_publishable === true");
  const htmlGated = htmlSrc.includes('if (isAi && item.is_publishable === true)');

  assert('STATIC MAX_LINES <= 350 em src/master/{js,css}', overCap.length === 0, overCap.join(', ') || `${jsFiles.length} JS + ${cssFiles.length} CSS OK`);
  assert('STATIC node -c em todos src/master/js/*.js', badSyntax.length === 0, badSyntax.join(', ') || `${jsFiles.length} arquivos validos`);
  assert('STATIC Zero .innerHTML= em src/master/js/*.js', innerHtmlHits.length === 0, innerHtmlHits.join(', ') || 'limpo');
  assert('STATIC Zero console.log em src/master/js/*.js', consoleLogHits.length === 0, consoleLogHits.join(', ') || 'limpo');
  assert('STATIC Zero perfis ficticios em src/master/js/*.js', fictitiousHits.length === 0, fictitiousHits.join(', ') || 'limpo');
  assert('STATIC Zero template promocional offline em src/ e server.ts', promoHits.length === 0, promoHits.join(', ') || 'eliminado');
  assert('STATIC Botoes Feed/Messenger travados em is_publishable === true', modalGated && htmlGated, `modal=${modalGated} html=${htmlGated}`);
}

async function runLiveTests() {
  const cases = [
    {
      label: 'LIVE (a) SOUSA IA "Oi" (Elias, manha)',
      payload: { prompt: 'Oi', userName: 'Elias Pereira de Sousa', hour: 9, lang: 'pt-BR', persona: 'sousa' },
      validate: (d) =>
        d.is_publishable === false &&
        d.demand_level === 1 &&
        d.engine === 'SOUSA IA' &&
        String(d.reply || '').includes('Elias') &&
        router.countWords(d.reply) <= 12 &&
        checkNoForbiddenTerms(d.reply).length === 0,
    },
    {
      label: 'LIVE (b) SOUSA IA "Qual o status do sistema?"',
      payload: { prompt: 'Qual o status do sistema?', userName: 'Elias Pereira de Sousa', hour: 15, lang: 'pt-BR', persona: 'sousa' },
      validate: (d) =>
        d.is_publishable === false &&
        d.demand_level === 2 &&
        d.engine === 'SOUSA IA' &&
        router.countWords(d.reply) <= 40 &&
        checkNoForbiddenTerms(d.reply).length === 0,
    },
    {
      label: 'LIVE (c) SOUSA IA "Criar publicação sobre tecnologia em Itinga do Pará"',
      payload: { prompt: 'Criar publicação sobre tecnologia em Itinga do Pará', userName: 'Elias Pereira de Sousa', hour: 15, lang: 'pt-BR', persona: 'sousa' },
      validate: (d) =>
        d.is_publishable === true &&
        d.demand_level === 3 &&
        String(d.reply || '').toLowerCase().includes('tecnologia') &&
        String(d.reply || '').toLowerCase().includes('itinga'),
    },
    {
      label: 'LIVE (d) Cronos IA "Oi" (Elias, noite)',
      payload: { prompt: 'Oi', userName: 'Elias Pereira de Sousa', hour: 21, lang: 'pt-BR', persona: 'cronos' },
      validate: (d) =>
        d.is_publishable === false &&
        d.demand_level === 1 &&
        d.engine === 'Cronos IA' &&
        String(d.reply || '').includes('Boa noite, Elias') &&
        router.countWords(d.reply) <= 12,
    },
  ];

  for (const tc of cases) {
    const res = await fetch(`${BASE_URL}/api/sousa-ia/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(tc.payload),
    });
    const data = await res.json();
    const ok = res.status === 200 && tc.validate(data);
    assert(
      tc.label,
      ok,
      `status=${res.status} level=${data.demand_level} pub=${data.is_publishable} engine=${data.engine} reply="${String(data.reply || '').replace(/\n+/g, ' / ').slice(0, 140)}"`
    );
  }
}

async function main() {
  runUnitTests();
  runStaticAudit();
  if (LIVE_MODE) {
    await runLiveTests();
  }
  process.stdout.write(results.join('\n') + '\n');
  process.stdout.write(`\nResumo: ${results.length - failures}/${results.length} verificacoes aprovadas.\n`);
  if (failures > 0) process.exit(1);
}

main().catch((err) => {
  process.stderr.write(`Erro na suite de testes: ${err.message}\n`);
  process.exit(1);
});

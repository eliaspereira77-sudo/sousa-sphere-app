import {
  AuditedFile,
  AuditCategory,
  AuditFinding,
  FileAuditSummary,
  ImageCompressionFileAudit,
  ImageCompressionIssue,
  ImageCompressionSummary,
  LocalBackendItem,
  ProjectAuditReport,
  RootAuditReport4Points,
  WolverineAutoFixItem,
  WolverineAutoFixResult,
} from '../types/audit';

export const IMAGE_COMPRESSION_TARGET_FORMAT = 'image/webp' as const;
export const IMAGE_COMPRESSION_MAX_BYTES = 150 * 1024; // 153.600 bytes (150 KB)
export const IMAGE_COMPRESSION_MAX_KB = 150;

function estimateBase64Bytes(base64Payload: string): number {
  const cleaned = base64Payload.replace(/\s+/g, '');
  const padding = cleaned.endsWith('==') ? 2 : cleaned.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((cleaned.length * 3) / 4) - padding);
}

/**
 * Função utilitária SOUSA 2.0 (Regra 0800) que audita e sugere compressão automática
 * de imagens para o formato WebP com limite estrito de 150 KB (153.600 bytes).
 */
export function auditImageWebpCompression(file: AuditedFile): ImageCompressionFileAudit {
  const cleanContent = file.content.replace(/^\uFEFF/, '');
  const issues: ImageCompressionIssue[] = [];

  const mediaUploadMatch =
    /<input\b[^>]*type\s*=\s*["']file["'][^>]*>|\bnew\s+FormData\s*\(|\bnew\s+FileReader\s*\(/i.exec(
      cleanContent
    );
  const isTextOrAudioOnlyReader =
    Boolean(mediaUploadMatch) &&
    !/image\/|accept\s*=\s*["'][^"']*image/i.test(cleanContent) &&
    (/\breadAsText\s*\(/.test(cleanContent) || /\baudio\/(?:webm|mp3|ogg|wav)\b/i.test(cleanContent));
  const hasUploadFlow = Boolean(mediaUploadMatch) && !isTextOrAudioOnlyReader;
  const hasAutoWebpCompression = /image\/webp/i.test(cleanContent);
  const has150KbLimit =
    /150\s*\*\s*1024|153600|150_?000|MAX_FILE_SIZE|IMAGE_COMPRESSION_MAX_BYTES/i.test(cleanContent);

  if (hasUploadFlow && mediaUploadMatch) {
    const lineNum = getLineNumberFromIndex(cleanContent, mediaUploadMatch.index);
    if (!hasAutoWebpCompression) {
      issues.push({
        line: lineNum,
        kind: 'upload_missing_webp',
        source: mediaUploadMatch[0].slice(0, 90),
        suggestion:
          'Converter automaticamente imagens enviadas para WebP no cliente via Canvas (toBlob/toDataURL("image/webp", quality)).',
      });
    }
    if (!has150KbLimit) {
      issues.push({
        line: lineNum,
        kind: 'upload_missing_limit',
        source: mediaUploadMatch[0].slice(0, 90),
        suggestion:
          'Impor limite máximo de 150 KB (153.600 bytes) com loop adaptativo de qualidade antes de enviar ou salvar no feed/histórias.',
      });
    }
  }

  // Detecta exportações via Canvas em PNG/JPEG sem uso de WebP
  const canvasExportRegex = /\.(?:toDataURL|toBlob)\s*\(\s*['"]image\/(png|jpeg|jpg|bmp)['"]/gi;
  let canvasMatch: RegExpExecArray | null;
  while ((canvasMatch = canvasExportRegex.exec(cleanContent)) !== null) {
    const lineNum = getLineNumberFromIndex(cleanContent, canvasMatch.index);
    const fmt = canvasMatch[1].toLowerCase();
    if (!hasAutoWebpCompression) {
      issues.push({
        line: lineNum,
        kind: 'non_webp_canvas',
        source: canvasMatch[0],
        format: `image/${fmt}`,
        suggestion: `Substituir exportação Canvas de image/${fmt} por image/webp com teto de 150 KB (mantendo JPEG apenas como fallback de compatibilidade).`,
      });
    }
  }

  // Detecta referências estáticas a imagens pesadas em formatos legados (PNG/JPG/JPEG/BMP/TIFF)
  const legacyImgRegex =
    /(?:<img\b[^>]*\bsrc\s*=\s*["']|url\(\s*["']?)([^"')\s]+?\.(png|jpe?g|bmp|tiff)(?:\?[^"')\s]*)?)/gi;
  let legacyMatch: RegExpExecArray | null;
  const seenLegacyLines = new Set<number>();
  while ((legacyMatch = legacyImgRegex.exec(cleanContent)) !== null) {
    const src = legacyMatch[1];
    const fmt = legacyMatch[2].toLowerCase();
    // Ignora ícones PWA obrigatórios em PNG (apple-touch-icon / pwa-*)
    if (/(?:apple-touch-icon|pwa-\d|favicon)/i.test(src)) continue;
    const lineNum = getLineNumberFromIndex(cleanContent, legacyMatch.index);
    if (seenLegacyLines.has(lineNum)) continue;
    seenLegacyLines.add(lineNum);
    issues.push({
      line: lineNum,
      kind: 'legacy_image_ref',
      source: src.slice(0, 110),
      format: fmt,
      suggestion: `Converter "${src.slice(0, 60)}" de .${fmt} para WebP (<= 150 KB) com loading="lazy" para aliviar o Feed e o History.`,
    });
  }

  // Detecta data URIs inline acima de 150 KB ou em formato não-WebP acima de 40 KB
  const dataUriRegex = /data:image\/(png|jpe?g|bmp|gif|webp);base64,([A-Za-z0-9+/=\s]{64,})/gi;
  let dataMatch: RegExpExecArray | null;
  while ((dataMatch = dataUriRegex.exec(cleanContent)) !== null) {
    const mimeSub = dataMatch[1].toLowerCase();
    const estimatedBytes = estimateBase64Bytes(dataMatch[2]);
    const isOversized = estimatedBytes > IMAGE_COMPRESSION_MAX_BYTES;
    const isHeavyNonWebp = mimeSub !== 'webp' && estimatedBytes > 40 * 1024;
    if (isOversized || isHeavyNonWebp) {
      const lineNum = getLineNumberFromIndex(cleanContent, dataMatch.index);
      const kb = (estimatedBytes / 1024).toFixed(1);
      issues.push({
        line: lineNum,
        kind: 'oversized_data_uri',
        source: `data:image/${mimeSub};base64,... (~${kb} KB)`,
        format: `image/${mimeSub}`,
        estimatedBytes,
        suggestion: `Recomprimir a imagem inline (~${kb} KB, image/${mimeSub}) para WebP com limite estrito de 150 KB (153.600 bytes).`,
      });
    }
  }

  const compliant = issues.length === 0;
  const recommendation = compliant
    ? hasUploadFlow
      ? 'Pipeline em conformidade: compressão automática para WebP e limite de 150 KB (153.600 bytes) verificados.'
      : 'Nenhuma imagem legada ou data URI acima de 150 KB detectada neste arquivo. Manter padrão WebP <= 150 KB ao adicionar uploads.'
    : `Aplicar compressão automática no cliente para formato ${IMAGE_COMPRESSION_TARGET_FORMAT} com teto rigoroso de ${IMAGE_COMPRESSION_MAX_KB} KB (${IMAGE_COMPRESSION_MAX_BYTES} bytes) em ${issues.length} ponto(s) detectado(s).`;

  return {
    fileId: file.id,
    fileName: file.name,
    targetFormat: IMAGE_COMPRESSION_TARGET_FORMAT,
    maxSizeBytes: IMAGE_COMPRESSION_MAX_BYTES,
    hasUploadFlow,
    hasAutoWebpCompression,
    has150KbLimit,
    compliant,
    issues,
    recommendation,
  };
}

const MOJIBAKE_PATTERNS: Array<{ pattern: RegExp; expected: string }> = [
  { pattern: /Ã§/g, expected: 'ç' },
  { pattern: /Ã‡/g, expected: 'Ç' },
  { pattern: /Ã£/g, expected: 'ã' },
  { pattern: /Ãƒ/g, expected: 'Ã' },
  { pattern: /Ãµ/g, expected: 'õ' },
  { pattern: /Ã¡/g, expected: 'á' },
  { pattern: /Ã©/g, expected: 'é' },
  { pattern: /Ã­/g, expected: 'í' },
  { pattern: /Ã³/g, expected: 'ó' },
  { pattern: /Ãº/g, expected: 'ú' },
  { pattern: /Ã¢/g, expected: 'â' },
  { pattern: /Ãª/g, expected: 'ê' },
  { pattern: /Ã´/g, expected: 'ô' },
  { pattern: /Ã /g, expected: 'à' },
  { pattern: /â€œ|â€\u009d|â€"/g, expected: 'aspas/travessão UTF-8' },
  { pattern: /â€“|â€”/g, expected: '– / —' },
  { pattern: /â€¢/g, expected: '•' },
  { pattern: /Âº|Âª/g, expected: 'º / ª' },
  { pattern: /Â\s/g, expected: 'espaço não separável' },
  { pattern: /\uFFFD/g, expected: 'caractere inválido (U+FFFD)' },
];

const SAFE_EMAIL_DOMAINS = [
  'example.com',
  'example.org',
  'example.net',
  'test.com',
  'teste.com',
  'teste.com.br',
  'sousasphere.com',
  'sousasphere.local',
  'sousasphere.test',
  'seudominio.com',
  'dominio.com',
  'suaempresa.com',
  'localhost',
  'mock.local',
  'demo.local',
];

function getLineNumberFromIndex(text: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

function getLineText(lines: string[], lineNumber: number): string {
  const raw = lines[lineNumber - 1] ?? '';
  const trimmed = raw.trim();
  return trimmed.length > 140 ? `${trimmed.slice(0, 137)}...` : trimmed;
}

function maskSensitiveMatch(value: string): string {
  if (value.length <= 10) return value;
  return `${value.slice(0, 5)}***${value.slice(-3)}`;
}

export function detectExtension(name: string): AuditedFile['extension'] {
  const lower = name.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.js') || lower.endsWith('.mjs') || lower.endsWith('.ts')) return 'js';
  if (lower.endsWith('.json')) return 'json';
  return 'other';
}

export function detectLineEnding(content: string): AuditedFile['lineEnding'] {
  const hasCrlf = /\r\n/.test(content);
  const withoutCrlf = content.replace(/\r\n/g, '');
  const hasLf = /\n/.test(withoutCrlf);
  if (hasCrlf && hasLf) return 'MIXED';
  if (hasCrlf) return 'CRLF';
  if (hasLf) return 'LF';
  return 'NONE';
}

interface ExtractedBlock {
  content: string;
  startLine: number;
}

function extractTagBlocks(html: string, tagName: 'style' | 'script'): ExtractedBlock[] {
  const blocks: ExtractedBlock[] = [];
  const regex = new RegExp(`<${tagName}\\b([^>]*)>([\\s\\S]*?)<\\/${tagName}>`, 'gi');
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    const attrs = match[1] ?? '';
    if (tagName === 'script' && /\bsrc\s*=/i.test(attrs) && match[2].trim().length === 0) {
      continue;
    }
    const openTagEnd = match.index + match[0].indexOf('>') + 1;
    blocks.push({
      content: match[2],
      startLine: getLineNumberFromIndex(html, openTagEnd),
    });
  }
  return blocks;
}

function stripCssComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
}

function stripJsComments(js: string): string {
  return js
    .replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(^|[^:\\])\/\/[^\n]*/g, '$1');
}

function normalizeSsotBaseName(fileName: string): string {
  return fileName
    .toLowerCase()
    .replace(/\.[^.]+$/, '')
    .replace(/([_-]?(v\d+([._]\d+)*|copy|copia|backup|old|final|local|new|draft|tmp))+$/g, '');
}

const WOLVERINE_MOJIBAKE_REPAIRS: Array<{ pattern: RegExp; replacement: string }> = [
  { pattern: /Ã§/g, replacement: 'ç' },
  { pattern: /Ã‡/g, replacement: 'Ç' },
  { pattern: /Ã£/g, replacement: 'ã' },
  { pattern: /Ãƒ/g, replacement: 'Ã' },
  { pattern: /Ãµ/g, replacement: 'õ' },
  { pattern: /Ã¡/g, replacement: 'á' },
  { pattern: /Ã©/g, replacement: 'é' },
  { pattern: /Ã­/g, replacement: 'í' },
  { pattern: /Ã³/g, replacement: 'ó' },
  { pattern: /Ãº/g, replacement: 'ú' },
  { pattern: /Ã¢/g, replacement: 'â' },
  { pattern: /Ãª/g, replacement: 'ê' },
  { pattern: /Ã´/g, replacement: 'ô' },
  { pattern: /Ã /g, replacement: 'à' },
  { pattern: /â€“/g, replacement: '–' },
  { pattern: /â€”/g, replacement: '—' },
  { pattern: /â€¢/g, replacement: '•' },
];

/**
 * Função de Autocura e Autocorreção Wolverine (SOUSA 2.0 / SOUSA_GUARDIAN).
 * Aplica expressões regulares avançadas antes da auditoria para neutralizar:
 * 1) URLs de staging/homologação/dev/localhost vazando para produção;
 * 2) Chaves de API, tokens JWT, webhooks e credenciais hardcoded expostas;
 * 3) PII exposto (CPF, telefones privados, e-mails fora de domínios seguros);
 * 4) Grafia incorreta da marca ("Souza" -> "SOUSA");
 * 5) BOM UTF-8, Mojibake e finais de linha mistos.
 */
export function autoCorrecaoWolverine(
  content: string,
  fileName = 'arquivo-sem-nome'
): WolverineAutoFixResult {
  let current = content;
  const fixes: WolverineAutoFixItem[] = [];

  const applyRegexRule = (
    ruleCode: string,
    label: string,
    regex: RegExp,
    replacer: (...args: string[]) => string
  ) => {
    let count = 0;
    let sampleBefore = '';
    let sampleAfter = '';
    const next = current.replace(regex, (...args) => {
      const fullMatch = args[0];
      const replaced = replacer(...args);
      if (replaced !== fullMatch) {
        count += 1;
        if (!sampleBefore) {
          sampleBefore = maskSensitiveMatch(fullMatch.slice(0, 72));
          sampleAfter = replaced.slice(0, 72);
        }
      }
      return replaced;
    });
    if (count > 0) {
      current = next;
      fixes.push({ ruleCode, label, count, sampleBefore, sampleAfter });
    }
  };

  // 1. Remover BOM UTF-8
  if (current.startsWith('\uFEFF')) {
    current = current.slice(1);
    fixes.push({
      ruleCode: 'WOLV-UTF8-BOM',
      label: 'Marca BOM UTF-8 removida no início do arquivo',
      count: 1,
      sampleBefore: '\\uFEFF',
      sampleAfter: '(removido)',
    });
  }

  // 2. Corrigir URLs de staging / homologação / dev / qa / preprod em produção
  applyRegexRule(
    'WOLV-STAGING-URL',
    'URLs de staging/homologação normalizadas para produção',
    /https?:\/\/(?:staging|stage|homolog|homologacao|dev|qa|preprod|sandbox)[.-]([a-z0-9-]+(?:\.[a-z0-9-]+)+)(?::\d+)?/gi,
    (_m, domain) => `https://${domain}`
  );

  // 3. Neutralizar endpoints localhost / 127.0.0.1 / LAN hardcoded em chamadas HTTP
  applyRegexRule(
    'WOLV-LOCAL-API-URL',
    'URLs locais (localhost / 127.0.0.1 / rede interna) substituídas por rota relativa segura',
    /(["'`])https?:\/\/(?:localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(?::\d+)?(\/api\/[^"'`\s]*)?\1/gi,
    (_m, quote, apiPath) => `${quote}${apiPath || 'https://sousasphere.com'}${quote}`
  );

  // 4. Redigir chaves de API expostas (Google AIza, sk-, AWS AKIA, GitHub ghp_, JWT)
  applyRegexRule(
    'WOLV-API-KEY-GOOGLE',
    'Chave Google API (AIza...) redigida antes da auditoria',
    /AIza[0-9A-Za-z\-_]{35}/g,
    () => '[REDACTED_GOOGLE_API_KEY]'
  );

  applyRegexRule(
    'WOLV-API-KEY-SK',
    'Chave secreta de API (sk-...) redigida antes da auditoria',
    /\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{20,}\b/g,
    () => '[REDACTED_API_SECRET]'
  );

  applyRegexRule(
    'WOLV-API-KEY-AWS-GH',
    'Credencial AWS/GitHub (AKIA/ghp_) redigida antes da auditoria',
    /\b(?:AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/g,
    () => '[REDACTED_CLOUD_CREDENTIAL]'
  );

  applyRegexRule(
    'WOLV-JWT-TOKEN',
    'Token JWT literal redigido antes da auditoria',
    /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    () => '[REDACTED_JWT_TOKEN]'
  );

  applyRegexRule(
    'WOLV-WEBHOOK-URL',
    'URL de webhook sensível removida antes da auditoria',
    /https?:\/\/(?:hooks\.slack\.com\/services\/[^\s"'`]+|discord\.com\/api\/webhooks\/[^\s"'`]+|api\.telegram\.org\/bot[^\s"'`]+)/gi,
    () => '[REDACTED_WEBHOOK_URL]'
  );

  applyRegexRule(
    'WOLV-HARDCODED-CRED',
    'Atribuição literal de credencial/senha movida para variável de ambiente segura',
    /(\b(?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key|password|senha)\s*[:=]\s*)(["'])([^"'\r\n]{6,})\2/gi,
    (fullMatch, prefix, quote, rawVal) => {
      if (
        /^(?:your_|my_|placeholder|exemplo|teste|mock|demo|123456|\*+|x+|\[REDACTED|process\.env)/i.test(
          rawVal.trim()
        )
      ) {
        return fullMatch;
      }
      return `${prefix}${quote}[REDACTED_BY_WOLVERINE]${quote}`;
    }
  );

  // 5. Blindagem anti-PII LGPD (CPF, telefones privados, e-mails não seguros)
  applyRegexRule(
    'WOLV-LGPD-CPF',
    'CPF literal anonimizado conforme LGPD / SOUSA_GUARDIAN',
    /\b(?!000\.000\.000-00)\d{3}\.\d{3}\.\d{3}-\d{2}\b/g,
    () => '000.000.000-00'
  );

  applyRegexRule(
    'WOLV-LGPD-PHONE',
    'Telefone pessoal anonimizado conforme LGPD',
    /(?:\+55\s?)?\((?!00\))\d{2}\)\s?9?\d{4}-\d{4}/g,
    (m) => (/(?:90000-0000|99999-9999|1234-5678)/.test(m) ? m : '(11) 90000-0000')
  );

  applyRegexRule(
    'WOLV-LGPD-EMAIL',
    'E-mail pessoal fora de domínio reservado anonimizado',
    /\b([A-Za-z0-9._%+-]+)@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g,
    (fullMatch, _user, domain) => {
      const lowerDomain = domain.toLowerCase();
      const isSafe = SAFE_EMAIL_DOMAINS.some(
        (d) => lowerDomain === d || lowerDomain.endsWith(`.${d}`)
      );
      return isSafe ? fullMatch : 'usuario@sousasphere.local';
    }
  );

  // 6. Integridade da Marca SOUSA (sempre com "S", nunca "Souza")
  applyRegexRule(
    'WOLV-BRAND-SOUSA',
    'Grafia da marca corrigida para SOUSA (com S)',
    /\bSouza(\s+(?:Sphere|Messenger|IA|Ads|2\.0|20\s+Cronos|Guardian))\b/gi,
    (_m, suffix) => `SOUSA${suffix}`
  );

  // 7. Reparo de Mojibake UTF-8
  let mojibakeFixed = 0;
  let firstMojibakeBefore = '';
  let firstMojibakeAfter = '';
  for (const pair of WOLVERINE_MOJIBAKE_REPAIRS) {
    current = current.replace(pair.pattern, (m) => {
      mojibakeFixed += 1;
      if (!firstMojibakeBefore) {
        firstMojibakeBefore = m;
        firstMojibakeAfter = pair.replacement;
      }
      return pair.replacement;
    });
  }
  if (mojibakeFixed > 0) {
    fixes.push({
      ruleCode: 'WOLV-UTF8-MOJIBAKE',
      label: 'Sequências de Mojibake restauradas para UTF-8 limpo',
      count: mojibakeFixed,
      sampleBefore: firstMojibakeBefore,
      sampleAfter: firstMojibakeAfter,
    });
  }

  // 8. Normalização de finais de linha mistos (CRLF + LF -> LF)
  if (detectLineEnding(current) === 'MIXED') {
    current = current.replace(/\r\n/g, '\n');
    fixes.push({
      ruleCode: 'WOLV-EOL-LF',
      label: 'Quebras de linha mistas padronizadas para LF',
      count: 1,
      sampleBefore: 'CRLF + LF',
      sampleAfter: 'LF',
    });
  }

  const totalFixes = fixes.reduce((acc, item) => acc + item.count, 0);
  return {
    fileName,
    originalContent: content,
    correctedContent: current,
    changed: current !== content,
    totalFixes,
    fixes,
  };
}

export function runProjectAudit(
  files: AuditedFile[],
  options?: { applyWolverineAutoFix?: boolean }
): ProjectAuditReport {
  const applyWolverine = Boolean(options?.applyWolverineAutoFix);
  const wolverineByFile: Array<{
    fileId: string;
    fileName: string;
    fixes: WolverineAutoFixItem[];
  }> = [];

  const targetFiles: AuditedFile[] = applyWolverine
    ? files.map((file) => {
        const res = autoCorrecaoWolverine(file.content, file.name);
        if (res.changed) {
          wolverineByFile.push({
            fileId: file.id,
            fileName: file.name,
            fixes: res.fixes,
          });
          return {
            ...file,
            content: res.correctedContent,
            hasUtf8Bom: res.correctedContent.startsWith('\uFEFF'),
            lineEnding: detectLineEnding(res.correctedContent),
            size: res.correctedContent.length,
          };
        }
        return file;
      })
    : files;

  const findings: AuditFinding[] = [];
  const localBackendItems: LocalBackendItem[] = [];
  const fileSummaries: FileAuditSummary[] = [];
  const imageCompressionFileAudits: ImageCompressionFileAudit[] = [];
  let seq = 1;

  const pushFinding = (
    f: Omit<AuditFinding, 'id' | 'rootReport'> & { rootReport?: Partial<RootAuditReport4Points> }
  ) => {
    const location = `${f.fileName}:${f.line}${f.symbol ? ` (${f.symbol})` : ''}`;
    const rootReport: RootAuditReport4Points = {
      whereItBreaks: f.rootReport?.whereItBreaks ?? location,
      whyItBreaks: f.rootReport?.whyItBreaks ?? f.description,
      rootFix: f.rootReport?.rootFix ?? f.suggestion,
      founderAction:
        f.rootReport?.founderAction ??
        'Revisar e validar o ajuste no arquivo mestre único antes do commit/push (GitHub Free / editor local UTF-8).',
    };
    findings.push({
      ...f,
      rootReport,
      id: `F-${String(seq++).padStart(3, '0')}`,
    });
  };

  let lbSeq = 1;
  const pushLocalBackend = (item: Omit<LocalBackendItem, 'id'>) => {
    localBackendItems.push({ ...item, id: `LB-${String(lbSeq++).padStart(3, '0')}` });
  };

  const crossFileFunctions = new Map<string, Array<{ fileId: string; fileName: string; line: number }>>();
  const ssotGroups = new Map<string, AuditedFile[]>();
  const projectHasBackendRls = targetFiles.some((f) =>
    /\b(CREATE\s+POLICY|ROW\s+LEVEL\s+SECURITY|rls|enforce_ai_label)\b/i.test(f.content)
  );
  const projectHasAgeGate = targetFiles.some((f) =>
    /\b(birth_date|data_nascimento|age_gate|idade\s*>=\s*13|min_age_13|check_age_13|under13|confirmedAge13Plus|birthDateIso|validateBirthDateGuardian|signupDobMount)\b/i.test(
      f.content
    ) || /\/api\/auth\/register|ECA\s*13\+/i.test(f.content)
  );

  for (const file of targetFiles) {
    const ssotKey = `${normalizeSsotBaseName(file.name)}.${file.extension}`;
    const group = ssotGroups.get(ssotKey) ?? [];
    group.push(file);
    ssotGroups.set(ssotKey, group);

    const cleanContent = file.content.replace(/^\uFEFF/, '');
    const lines = cleanContent.split(/\r?\n/);
    const isHtml = file.extension === 'html';
    const isCss = file.extension === 'css';
    const isJs = file.extension === 'js';

    let mojibakeCount = 0;
    let hasCharsetMeta: boolean | null = isHtml ? false : null;
    let hasPtBrLang: boolean | null = isHtml ? false : null;

    // =========================================================================
    // PILLAR 0: DNA & SERVER SHIELDING (PROTOCOLO SOUSA 2.0 / REGRA 0800)
    // =========================================================================
    const jsBlocksForDna: ExtractedBlock[] = isHtml
      ? extractTagBlocks(cleanContent, 'script')
      : isJs
        ? [{ content: cleanContent, startLine: 1 }]
        : [];

    const combinedJs = jsBlocksForDna.map((b) => stripJsComments(b.content)).join('\n');

    // DNA-01: N+1 Queries inside loops
    for (const block of jsBlocksForDna) {
      const stripped = stripJsComments(block.content);
      const nPlusOneRegex =
        /\b(?:for\s*\(|while\s*\(|\.forEach\s*\(|\.map\s*\()[^{]{0,120}\{[^}]{0,400}\b(?:fetch|getDoc|getDocs|select|from\s*\(|query\s*\()\s*\(/g;
      let match: RegExpExecArray | null;
      while ((match = nPlusOneRegex.exec(stripped)) !== null) {
        const absLine = block.startLine + getLineNumberFromIndex(stripped, match.index) - 1;
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'dna_shield',
          severity: 'critical',
          preCommitAction: 'bloquear',
          ruleCode: 'DNA-N-PLUS-ONE',
          title: 'Consulta N+1 dentro de laço de repetição',
          description:
            'Uma consulta ou chamada assíncrona está sendo disparada item a item dentro de um loop, multiplicando leituras no banco.',
          line: absLine,
          excerpt: getLineText(lines, absLine),
          suggestion:
            'Consolidar em consulta única em lote (IN / JOIN / batch query) com paginação fixa.',
          rootReport: {
            whereItBreaks: `${file.name}:${absLine} (laço com consulta interna)`,
            whyItBreaks:
              'Sob carga real (ex.: 50 itens no feed), dispara 51 leituras por usuário e estoura a cota gratuita (Regra 0800) além de travar a latência.',
            rootFix:
              'Trocar a chamada dentro do loop por uma consulta única em lote (.in() no Supabase ou query composta) limitada por página.',
            founderAction:
              'Ativar monitoramento de leituras/egress no Supabase Free ou Firebase Spark e revisar índices da tabela alvo.',
          },
        });
      }

      // DNA-02: Database reads without pagination (.limit / .range / pageSize)
      const queryRegex = /\b(?:from\s*\(['"`][^'"`]+['"`]\)\.select\s*\(|getDocs\s*\(|collection\s*\()/g;
      let qMatch: RegExpExecArray | null;
      while ((qMatch = queryRegex.exec(stripped)) !== null) {
        const windowSlice = stripped.slice(qMatch.index, qMatch.index + 240);
        if (!/\.(?:limit|range)\s*\(|\blimit\s*\(|\bpageSize\b|\bcursor\b/i.test(windowSlice)) {
          const absLine = block.startLine + getLineNumberFromIndex(stripped, qMatch.index) - 1;
          pushFinding({
            fileId: file.id,
            fileName: file.name,
            category: 'dna_shield',
            severity: 'critical',
            preCommitAction: 'bloquear',
            ruleCode: 'DNA-NO-PAGINATION',
            title: 'Consulta de leitura sem paginação (.limit / .range)',
            description:
              'Leitura de coleção/tabela sem limite de registros por página.',
            line: absLine,
            excerpt: getLineText(lines, absLine),
            suggestion: 'Aplicar paginação por cursor com limite fixo (ex.: 20 itens por página).',
            rootReport: {
              whereItBreaks: `${file.name}:${absLine} (consulta de leitura sem limite)`,
              whyItBreaks:
                'Ao crescer a base de usuários, baixa a tabela inteira a cada acesso, drenando cota gratuita de leituras e banda (egress).',
              rootFix:
                'Adicionar .range(offset, offset + 19) ou limit(20) com paginação por cursor (created_at / id).',
              founderAction:
                'Criar índice composto (created_at DESC, id DESC) no painel SQL do Supabase Free (ou índice composto no Firestore Spark).',
            },
          });
        }
      }

      // DNA-03: Unbounded list rendering in feed/chat without slice/pagination
      const renderLoopRegex =
        /\bstate\.(posts|messages)\.(?:forEach|map)\s*\(/g;
      let rlMatch: RegExpExecArray | null;
      while ((rlMatch = renderLoopRegex.exec(stripped)) !== null) {
        const beforeSlice = stripped.slice(Math.max(0, rlMatch.index - 80), rlMatch.index + 40);
        if (!/\.slice\s*\(/.test(beforeSlice)) {
          const listName = rlMatch[1];
          const absLine = block.startLine + getLineNumberFromIndex(stripped, rlMatch.index) - 1;
          pushFinding({
            fileId: file.id,
            fileName: file.name,
            category: 'dna_shield',
            severity: 'warning',
            preCommitAction: 'revisar',
            ruleCode: 'DNA-UNBOUNDED-LIST',
            title: `Renderização integral sem paginação em state.${listName}`,
            description: `A lista state.${listName} é percorrida e recriada inteira no DOM a cada atualização sem fatiamento ou paginação.`,
            line: absLine,
            symbol: `state.${listName}`,
            excerpt: getLineText(lines, absLine),
            suggestion: `Limitar a janela visível com paginação (ex.: PAGE_SIZE = 20 com .slice(0, limit)) e exigir .range()/.limit() ao ligar no banco.`,
            rootReport: {
              whereItBreaks: `${file.name}:${absLine} (state.${listName} em renderização integral)`,
              whyItBreaks:
                'Sob uso contínuo ou ao plugar em banco real, renderizar todos os registros sem paginação congela o DOM em celulares e estoura leituras/egress da cota gratuita 0800.',
              rootFix:
                `Introduzir paginação por lote (ex.: const PAGE_SIZE = 20; state.${listName}.slice(0, visibleCount)) e botão "Carregar mais", espelhando .limit(20) no backend.`,
              founderAction:
                'Ao conectar o banco de produção (Supabase Free / Neon / Firestore Spark), configurar limite máximo de linhas por consulta (Max Rows) no painel da API.',
            },
          });
        }
      }

      // DNA-04: Write forms/handlers without Rate Limit / anti-bot protection
      const submitRegex =
        /getElementById\s*\(\s*['"]([^'"]+)['"]\s*\)\.addEventListener\s*\(\s*['"]submit['"]/g;
      let subMatch: RegExpExecArray | null;
      while ((subMatch = submitRegex.exec(stripped)) !== null) {
        const formId = subMatch[1];
        const handlerSlice = stripped.slice(subMatch.index, subMatch.index + 500);
        const hasThrottle = /cooldown|rateLimit|lastSubmit|turnstile|captcha|throttle/i.test(
          handlerSlice
        );
        if (!hasThrottle) {
          const absLine = block.startLine + getLineNumberFromIndex(stripped, subMatch.index) - 1;
          pushFinding({
            fileId: file.id,
            fileName: file.name,
            category: 'dna_shield',
            severity: 'warning',
            preCommitAction: 'revisar',
            ruleCode: 'DNA-NO-RATELIMIT',
            title: `Formulário #${formId} sem trava de cadência (Rate Limit / anti-bot)`,
            description: `O manipulador de submit de #${formId} aceita envios consecutivos ilimitados sem cooldown local nem verificação anti-bot/rate-limit no servidor.`,
            line: absLine,
            symbol: `#${formId}`,
            excerpt: getLineText(lines, absLine),
            suggestion: `Adicionar cooldown mínimo no cliente (ex.: 2s entre envios) e acoplar rate-limit + desafio anti-bot no servidor antes de ir para produção.`,
            rootReport: {
              whereItBreaks: `${file.name}:${absLine} (submit de #${formId} / futura rota POST)`,
              whyItBreaks:
                'Um script automatizado (bot) ou cliques repetidos inundam o feed/Sousa Messenger em segundos, esgotando a cota gratuita de escrita/armazenamento (Regra 0800).',
              rootFix:
                `Aplicar cooldown de envio no listener de #${formId} no cliente e impor Rate Limit por IP/usuário + verificação de token Turnstile no endpoint de escrita.`,
              founderAction:
                'Ativar Cloudflare Turnstile (gratuito) e Rate Limiting na borda (Cloudflare Free) ou Upstash Redis Free antes de abrir o cadastro público.',
            },
          });
        }
      }
    }

    // DNA-05: Client-side Media Compression (WebP <= 150 KB) via função utilitária dedicada
    const imageAudit = auditImageWebpCompression(file);
    imageCompressionFileAudits.push(imageAudit);

    if (!imageAudit.compliant) {
      const uploadIssues = imageAudit.issues.filter(
        (i) => i.kind === 'upload_missing_webp' || i.kind === 'upload_missing_limit'
      );
      if (uploadIssues.length > 0) {
        const lineNum = uploadIssues[0].line;
        const missingParts = [
          !imageAudit.hasAutoWebpCompression ? 'conversão automática para WebP (image/webp)' : null,
          !imageAudit.has150KbLimit ? 'limite máximo de 150 KB (153.600 bytes)' : null,
        ]
          .filter(Boolean)
          .join(' e ');

        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'dna_shield',
          severity: 'critical',
          preCommitAction: 'bloquear',
          ruleCode: 'DNA-MEDIA-WEBP-150KB',
          title: 'Upload de mídia sem compressão automática WebP <= 150 KB',
          description: `Fluxo de upload detectado sem ${missingParts} antes do envio ao Feed/History.`,
          line: lineNum,
          excerpt: getLineText(lines, lineNum),
          suggestion:
            'Redimensionar e converter imagens via Canvas (toBlob/toDataURL("image/webp", quality)) garantindo tamanho <= 150 KB (153.600 bytes).',
          rootReport: {
            whereItBreaks: `${file.name}:${lineNum} (fluxo de upload de arquivo/mídia)`,
            whyItBreaks:
              'Fotos brutas de celular (3–8 MB) pesam o Feed e o History e esgotam rapidamente a cota gratuita de armazenamento e banda (Regra 0800).',
            rootFix:
              'Implementar pipeline automático com Canvas -> image/webp e loop adaptativo de qualidade até <= 150 KB (153.600 bytes), validando Content-Length no servidor.',
            founderAction:
              'Configurar limite máximo de arquivo por bucket (150 KB) e MIME image/webp no storage gratuito antes do deploy.',
          },
        });
      }

      for (const issue of imageAudit.issues) {
        if (issue.kind === 'non_webp_canvas') {
          pushFinding({
            fileId: file.id,
            fileName: file.name,
            category: 'dna_shield',
            severity: 'warning',
            preCommitAction: 'revisar',
            ruleCode: 'DNA-MEDIA-NON-WEBP-CANVAS',
            title: `Exportação de imagem via Canvas em formato legado (${issue.format ?? 'não-WebP'})`,
            description:
              'A rotina de Canvas exporta imagens em formato mais pesado sem conversão prioritária para WebP <= 150 KB.',
            line: issue.line,
            excerpt: getLineText(lines, issue.line),
            suggestion: issue.suggestion,
          });
        } else if (issue.kind === 'legacy_image_ref') {
          pushFinding({
            fileId: file.id,
            fileName: file.name,
            category: 'dna_shield',
            severity: 'warning',
            preCommitAction: 'revisar',
            ruleCode: 'DNA-MEDIA-LEGACY-FORMAT',
            title: `Imagem estática em formato legado (.${issue.format ?? 'img'}) sem otimização WebP`,
            description: `Referência "${issue.source}" não utiliza formato WebP otimizado (limite recomendado: 150 KB).`,
            line: issue.line,
            excerpt: getLineText(lines, issue.line),
            suggestion: issue.suggestion,
          });
        } else if (issue.kind === 'oversized_data_uri') {
          const kb = issue.estimatedBytes ? (issue.estimatedBytes / 1024).toFixed(1) : '>150';
          pushFinding({
            fileId: file.id,
            fileName: file.name,
            category: 'dna_shield',
            severity: (issue.estimatedBytes ?? 0) > IMAGE_COMPRESSION_MAX_BYTES ? 'critical' : 'warning',
            preCommitAction: (issue.estimatedBytes ?? 0) > IMAGE_COMPRESSION_MAX_BYTES ? 'bloquear' : 'revisar',
            ruleCode: 'DNA-MEDIA-OVERSIZED-DATAURI',
            title: `Imagem inline excede recomendação WebP <= 150 KB (~${kb} KB)`,
            description: `Data URI (${issue.format ?? 'image'}) embutido diretamente no arquivo com ~${kb} KB aumenta o peso inicial da página.`,
            line: issue.line,
            excerpt: getLineText(lines, issue.line),
            suggestion: issue.suggestion,
          });
        }
      }
    }

    // SHIELD-01: AI Content Label enforced only on Frontend
    const aiFrontendMatch = /\b(aiToggle|isAi|ai_generated|conteudoIa)\b/.exec(cleanContent);
    if (aiFrontendMatch) {
      const hasBackendRls =
        projectHasBackendRls ||
        /\b(CREATE\s+POLICY|ROW\s+LEVEL\s+SECURITY|rls|enforce_ai_label)\b/i.test(cleanContent);
      if (!hasBackendRls) {
        const lineNum = getLineNumberFromIndex(cleanContent, aiFrontendMatch.index);
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'dna_shield',
          severity: 'critical',
          preCommitAction: 'bloquear',
          ruleCode: 'SHIELD-AI-FRONTEND-ONLY',
          title: 'Etiqueta de conteúdo gerado por IA controlada apenas no Frontend',
          description:
            'A marcação de conteúdo gerado/assistido por IA depende exclusivamente de um checkbox/variável no cliente (#aiToggle / isAi), sem blindagem no servidor/banco.',
          line: lineNum,
          symbol: aiFrontendMatch[1],
          excerpt: getLineText(lines, lineNum),
          suggestion:
            'No backend/banco (PostgreSQL + RLS), exigir coluna is_ai NOT NULL validada por política/trigger no servidor e metadados C2PA/assinatura de origem quando aplicável.',
          rootReport: {
            whereItBreaks: `${file.name}:${lineNum} (#aiToggle / campo isAi — futura tabela public.posts)`,
            whyItBreaks:
              'Qualquer usuário ou bot pode enviar payload JSON direto para a API com isAi: false ou alterar o DOM no DevTools, burlando a obrigatoriedade da etiqueta de IA.',
            rootFix:
              'Definir is_ai BOOLEAN NOT NULL no banco com validação server-side (Edge Function/RPC + RLS) que audita origem/metadados de mídia e impede remoção da flag após publicação.',
            founderAction:
              'Criar a tabela posts com coluna obrigatória is_ai + política RLS restritiva no Supabase Free (ou Neon + API server-side gratuita na Cloudflare Workers).',
          },
        });
      }
    }

    // SHIELD-02: Missing Server-Side Age Gate (< 13 years) and LGPD RLS in social forms
    const hasSocialInteraction =
      (isHtml || isJs) &&
      /\b(postForm|chatForm|signupForm|registerForm)\b/i.test(cleanContent);
    const hasAgeGateServer =
      projectHasAgeGate ||
      /\b(birth_date|data_nascimento|age_gate|idade\s*>=\s*13|min_age_13|check_age_13|under13|confirmedAge13Plus|birthDateIso|validateBirthDateGuardian|signupDobMount)\b/i.test(
        cleanContent
      ) ||
      /\/api\/auth\/register|ECA\s*13\+/i.test(cleanContent);
    if (hasSocialInteraction && !hasAgeGateServer) {
      const anchorLine =
        Math.max(
          1,
          lines.findIndex((l) => /postForm|chatForm/i.test(l)) + 1
        );
      pushFinding({
        fileId: file.id,
        fileName: file.name,
        category: 'dna_shield',
        severity: 'critical',
        preCommitAction: 'bloquear',
        ruleCode: 'SHIELD-AGE-GATE-13',
        title: 'Ausência de trava de idade (< 13 anos) e políticas LGPD/RLS no servidor',
        description:
          'O protótipo social (Feed e Sousa Messenger) ainda não possui verificação de idade mínima (13 anos) nem regras de privacidade LGPD aplicadas em banco/RLS (opera apenas em memória local).',
        line: anchorLine,
        symbol: 'public.profiles / public.posts / public.messages',
        excerpt: getLineText(lines, anchorLine),
        suggestion:
          'Antes de sair do standby local, criar CHECK constraint de idade >= 13 anos no banco, políticas RLS por auth.uid() e fluxo de exclusão/exportação LGPD no servidor.',
        rootReport: {
          whereItBreaks: `${file.name}:${anchorLine} (fluxos #postForm / #chatForm — futuras tabelas profiles, posts e messages)`,
          whyItBreaks:
            'Sem trava server-side/RLS, menores de 13 anos podem criar conta manipulando o formulário do navegador e dados privados do Sousa Messenger ficariam expostos a leitura cruzada (violação LGPD/ECA).',
          rootFix:
            'Implementar CHECK (birth_date <= CURRENT_DATE - INTERVAL \'13 years\') na tabela profiles e ativar RLS (ENABLE ROW LEVEL SECURITY) restringindo leitura/escrita ao auth.uid() autenticado e maior de 13 anos.',
          founderAction:
            'Habilitar Row Level Security (RLS) e Auth com validação de data de nascimento no Supabase Free (camada 0800) antes de conectar qualquer usuário real.',
        },
      });
    }

    // Check Cache strategy awareness when network fetches exist
    if (/\bfetch\s*\(/.test(combinedJs) && !/cache|stale-while-revalidate|etag|localStorage/i.test(combinedJs)) {
      const fetchLine = Math.max(1, lines.findIndex((l) => /\bfetch\s*\(/.test(l)) + 1);
      pushFinding({
        fileId: file.id,
        fileName: file.name,
        category: 'dna_shield',
        severity: 'warning',
        preCommitAction: 'revisar',
        ruleCode: 'DNA-NO-CACHE',
        title: 'Chamada fetch() sem estratégia explícita de cache',
        description:
          'Requisições repetidas sem cache no cliente/CDN aumentam o consumo de cota gratuita de leituras e banda.',
        line: fetchLine,
        excerpt: getLineText(lines, fetchLine),
        suggestion: 'Aplicar Cache-Control (CDN) + cache em memória/TTL curto no cliente.',
        rootReport: {
          whereItBreaks: `${file.name}:${fetchLine} (chamada fetch sem cache)`,
          whyItBreaks:
            'Cada troca de aba ou recarregamento reconsulta o banco/API do zero, multiplicando o consumo da cota 0800.',
          rootFix:
            'Adicionar cache em memória com TTL (ex.: 60s) para leituras de feed público e cabeçalho Cache-Control: public, s-maxage=60 nas respostas estáticas/públicas.',
          founderAction:
            'Ativar regras de Cache na Cloudflare Free (Cache Rules) para assets e rotas públicas somente leitura.',
        },
      });
    }

    // =========================================================================
    // PILLAR 3: ENCODING & TEXT INTEGRITY (UTF-8 / MOJIBAKE)
    // =========================================================================
    if (file.hasUtf8Bom) {
      pushFinding({
        fileId: file.id,
        fileName: file.name,
        category: 'encoding',
        severity: 'warning',
        preCommitAction: 'revisar',
        ruleCode: 'UTF8-BOM',
        title: 'Arquivo contém marca BOM UTF-8 no início',
        description:
          'Foi detectado byte order mark (EF BB BF) no início do arquivo. Em protótipos HTML/JS, o BOM pode causar falhas sutis em parsers ou diffs desnecessários no Git.',
        line: 1,
        excerpt: getLineText(lines, 1),
        suggestion: 'Salvar o arquivo como "UTF-8 sem BOM" antes do commit.',
      });
    }

    if (file.lineEnding === 'MIXED') {
      pushFinding({
        fileId: file.id,
        fileName: file.name,
        category: 'encoding',
        severity: 'optional',
        preCommitAction: 'opcional',
        ruleCode: 'EOL-MIXED',
        title: 'Quebras de linha mistas (CRLF e LF)',
        description:
          'O arquivo mistura finais de linha Windows (CRLF) e Unix (LF), o que gera ruído em revisões de commit/push.',
        line: 1,
        excerpt: `${lines.length} linhas com terminadores mistos`,
        suggestion: 'Padronizar o arquivo para LF (ou configurar .editorconfig no repositório).',
      });
    }

    if (isHtml) {
      const charsetMatch = /<meta\s+[^>]*charset\s*=\s*["']?\s*utf-8\s*["']?[^>]*>/i.exec(cleanContent);
      if (!charsetMatch) {
        hasCharsetMeta = false;
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'encoding',
          severity: 'critical',
          preCommitAction: 'bloquear',
          ruleCode: 'HTML-NO-CHARSET',
          title: 'Ausência de <meta charset="UTF-8">',
          description:
            'O documento HTML não declara <meta charset="UTF-8">. Ao abrir o arquivo localmente (file://), o navegador pode interpretar acentos em português incorretamente (Mojibake).',
          line: 1,
          excerpt: getLineText(lines, 1),
          suggestion: 'Inserir <meta charset="UTF-8"> como primeira tag dentro de <head>.',
        });
      } else {
        hasCharsetMeta = true;
        const charsetLine = getLineNumberFromIndex(cleanContent, charsetMatch.index);
        if (charsetMatch.index > 1024) {
          pushFinding({
            fileId: file.id,
            fileName: file.name,
            category: 'encoding',
            severity: 'warning',
            preCommitAction: 'revisar',
            ruleCode: 'HTML-CHARSET-LATE',
            title: '<meta charset="UTF-8"> declarado após os primeiros 1024 bytes',
            description:
              'A especificação HTML5 exige que <meta charset="UTF-8"> esteja nos primeiros 1024 bytes do documento para garantir detecção imediata pelo navegador.',
            line: charsetLine,
            excerpt: getLineText(lines, charsetLine),
            suggestion: 'Mover <meta charset="UTF-8"> para logo após a abertura de <head>.',
          });
        }
      }

      const langMatch = /<html\b[^>]*\blang\s*=\s*["']([^"']+)["']/i.exec(cleanContent);
      if (!langMatch) {
        hasPtBrLang = false;
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'encoding',
          severity: 'optional',
          preCommitAction: 'opcional',
          ruleCode: 'HTML-NO-LANG',
          title: 'Atributo lang ausente na tag <html>',
          description:
            'A tag <html> não especifica o idioma do documento, prejudicando leitores de tela e corretores ortográficos.',
          line: 1,
          excerpt: getLineText(lines, 1),
          suggestion: 'Definir <html lang="pt-BR"> na raiz do documento.',
        });
      } else {
        hasPtBrLang = langMatch[1].toLowerCase().startsWith('pt');
        if (!hasPtBrLang) {
          const langLine = getLineNumberFromIndex(cleanContent, langMatch.index);
          pushFinding({
            fileId: file.id,
            fileName: file.name,
            category: 'encoding',
            severity: 'optional',
            preCommitAction: 'opcional',
            ruleCode: 'HTML-LANG-MISMATCH',
            title: `Idioma HTML definido como "${langMatch[1]}"`,
            description:
              'Para o projeto SOUSA Sphere em português brasileiro, recomenda-se declarar lang="pt-BR".',
            line: langLine,
            excerpt: getLineText(lines, langLine),
            suggestion: 'Alterar para <html lang="pt-BR">.',
          });
        }
      }
    }

    lines.forEach((lineText, idx) => {
      const lineNum = idx + 1;
      const detectedTokens: string[] = [];
      for (const item of MOJIBAKE_PATTERNS) {
        item.pattern.lastIndex = 0;
        const m = item.pattern.exec(lineText);
        if (m) {
          detectedTokens.push(`"${m[0]}" (esperado: ${item.expected})`);
        }
      }
      if (detectedTokens.length > 0) {
        mojibakeCount += detectedTokens.length;
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'encoding',
          severity: 'critical',
          preCommitAction: 'bloquear',
          ruleCode: 'UTF8-MOJIBAKE',
          title: 'Possível texto corrompido (Mojibake) detectado',
          description: `Sequência de codificação quebrada encontrada nesta linha: ${detectedTokens.slice(0, 3).join(', ')}.`,
          line: lineNum,
          excerpt: getLineText(lines, lineNum),
          suggestion:
            'Reconverter o arquivo para UTF-8 puro e corrigir os caracteres acentuados corrompidos antes do commit.',
        });
      }
    });

    // =========================================================================
    // PILLAR 1: DUPLICATIONS & REDUNDANCIES
    // =========================================================================
    const htmlIds = new Map<string, number[]>();
    const inlineOnClickIds = new Map<string, number>();
    if (isHtml) {
      const htmlOnly = cleanContent
        .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, (m) => m.replace(/[^\n]/g, ' '))
        .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, (m) => m.replace(/[^\n]/g, ' '));

      const idRegex = /\bid\s*=\s*["']([^"'\s]+)["']/gi;
      let idMatch: RegExpExecArray | null;
      while ((idMatch = idRegex.exec(htmlOnly)) !== null) {
        const idVal = idMatch[1];
        const ln = getLineNumberFromIndex(htmlOnly, idMatch.index);
        const list = htmlIds.get(idVal) ?? [];
        list.push(ln);
        htmlIds.set(idVal, list);
      }

      htmlIds.forEach((lineList, idVal) => {
        if (lineList.length > 1) {
          pushFinding({
            fileId: file.id,
            fileName: file.name,
            category: 'duplications',
            severity: 'critical',
            preCommitAction: 'bloquear',
            ruleCode: 'DUP-HTML-ID',
            title: `ID HTML duplicado: #${idVal}`,
            description: `O atributo id="${idVal}" aparece ${lineList.length} vezes (linhas ${lineList.join(', ')}). Chamadas a document.getElementById("${idVal}") retornarão apenas o primeiro elemento.`,
            line: lineList[0],
            relatedLines: lineList.slice(1),
            symbol: `#${idVal}`,
            excerpt: getLineText(lines, lineList[0]),
            suggestion: `Tornar cada ID único ou migrar os elementos repetidos para uma classe CSS (.${idVal}) com delegação de eventos.`,
          });
        }
      });

      const inlineClickRegex = /<([a-z0-9-]+)([^>]*\bonclick\s*=\s*["'][^"']+["'][^>]*)>/gi;
      let icMatch: RegExpExecArray | null;
      while ((icMatch = inlineClickRegex.exec(htmlOnly)) !== null) {
        const attrs = icMatch[2];
        const idInTag = /\bid\s*=\s*["']([^"']+)["']/i.exec(attrs);
        if (idInTag) {
          inlineOnClickIds.set(idInTag[1], getLineNumberFromIndex(htmlOnly, icMatch.index));
        }
      }
    }

    const cssBlocks: ExtractedBlock[] = isHtml
      ? extractTagBlocks(cleanContent, 'style')
      : isCss
        ? [{ content: cleanContent, startLine: 1 }]
        : [];

    const selectorMap = new Map<string, number[]>();
    for (const block of cssBlocks) {
      const stripped = stripCssComments(block.content);
      const ruleRegex = /([^{}@]+)\{([^{}]+)\}/g;
      let ruleMatch: RegExpExecArray | null;
      while ((ruleMatch = ruleRegex.exec(stripped)) !== null) {
        const rawSelector = ruleMatch[1].trim().replace(/\s+/g, ' ');
        const body = ruleMatch[2];
        if (!rawSelector || /^(from|to|\d+%)$/.test(rawSelector)) continue;
        const ruleLine = block.startLine + getLineNumberFromIndex(stripped, ruleMatch.index) - 1;

        const list = selectorMap.get(rawSelector) ?? [];
        list.push(ruleLine);
        selectorMap.set(rawSelector, list);

        const propCounts = new Map<string, number[]>();
        const decls = body.split(';');
        let offset = 0;
        for (const decl of decls) {
          const colonIdx = decl.indexOf(':');
          if (colonIdx > 0) {
            const prop = decl.slice(0, colonIdx).trim().toLowerCase();
            if (prop && !prop.startsWith('--') && !prop.startsWith('-webkit-')) {
              const propLine = ruleLine + getLineNumberFromIndex(body, offset) - 1;
              const pList = propCounts.get(prop) ?? [];
              pList.push(propLine);
              propCounts.set(prop, pList);
            }
          }
          offset += decl.length + 1;
        }

        propCounts.forEach((pLines, prop) => {
          if (pLines.length > 1) {
            pushFinding({
              fileId: file.id,
              fileName: file.name,
              category: 'duplications',
              severity: 'warning',
              preCommitAction: 'revisar',
              ruleCode: 'DUP-CSS-PROP',
              title: `Propriedade CSS "${prop}" repetida em "${rawSelector}"`,
              description: `A propriedade "${prop}" foi declarada ${pLines.length} vezes no mesmo bloco CSS (linhas ${pLines.join(', ')}). A última declaração sobrescreve a anterior.`,
              line: pLines[0],
              relatedLines: pLines.slice(1),
              symbol: `${rawSelector} { ${prop} }`,
              excerpt: getLineText(lines, pLines[0]),
              suggestion: `Manter apenas a declaração efetiva de "${prop}" no seletor "${rawSelector}".`,
            });
          }
        });
      }
    }

    selectorMap.forEach((sLines, selector) => {
      if (sLines.length > 1) {
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'duplications',
          severity: 'warning',
          preCommitAction: 'revisar',
          ruleCode: 'DUP-CSS-SELECTOR',
          title: `Seletor CSS duplicado: ${selector}`,
          description: `O seletor "${selector}" aparece ${sLines.length} vezes (linhas ${sLines.join(', ')}). Regras fragmentadas dificultam manutenção e podem gerar sobrescritas inesperadas.`,
          line: sLines[0],
          relatedLines: sLines.slice(1),
          symbol: selector,
          excerpt: getLineText(lines, sLines[0]),
          suggestion: `Unificar as declarações de "${selector}" em um único bloco CSS (mantendo apenas overrides legítimos dentro de @media).`,
        });
      }
    });

    const fnDeclarations = new Map<string, number[]>();
    const eventListenerMap = new Map<string, number[]>();

    for (const block of jsBlocksForDna) {
      const strippedJs = stripJsComments(block.content);

      const fnRegex =
        /(?:^|[;\n\r])\s*(?:async\s+)?function\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*\(|(?:^|[;\n\r])\s*(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(?:async\s+)?(?:\([^)]*\)|[A-Za-z_$][A-Za-z0-9_$]*)\s*=>|(?:^|[;\n\r])\s*(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*(?:async\s+)?function\b/g;
      let fnMatch: RegExpExecArray | null;
      while ((fnMatch = fnRegex.exec(strippedJs)) !== null) {
        const fnName = fnMatch[1] || fnMatch[2] || fnMatch[3];
        if (!fnName) continue;
        const absLine = block.startLine + getLineNumberFromIndex(strippedJs, fnMatch.index) - 1;
        const list = fnDeclarations.get(fnName) ?? [];
        list.push(absLine);
        fnDeclarations.set(fnName, list);

        const globalList = crossFileFunctions.get(fnName) ?? [];
        globalList.push({ fileId: file.id, fileName: file.name, line: absLine });
        crossFileFunctions.set(fnName, globalList);
      }

      const listenerRegex =
        /([A-Za-z0-9_$.()'"\-[\]]+)\.addEventListener\s*\(\s*['"]([a-zA-Z]+)['"]/g;
      let lMatch: RegExpExecArray | null;
      while ((lMatch = listenerRegex.exec(strippedJs)) !== null) {
        const target = lMatch[1].trim();
        const eventType = lMatch[2].trim();
        const absLine = block.startLine + getLineNumberFromIndex(strippedJs, lMatch.index) - 1;
        const key = `${target}::${eventType}`;
        const list = eventListenerMap.get(key) ?? [];
        list.push(absLine);
        eventListenerMap.set(key, list);

        if (eventType === 'click') {
          const idRef = /getElementById\s*\(\s*['"]([^'"]+)['"]\s*\)/.exec(target);
          if (idRef && inlineOnClickIds.has(idRef[1])) {
            const inlineLine = inlineOnClickIds.get(idRef[1])!;
            pushFinding({
              fileId: file.id,
              fileName: file.name,
              category: 'duplications',
              severity: 'critical',
              preCommitAction: 'bloquear',
              ruleCode: 'DUP-INLINE-AND-LISTENER',
              title: `Clique duplicado em #${idRef[1]} (onclick inline + addEventListener)`,
              description: `O elemento #${idRef[1]} possui onclick inline na linha ${inlineLine} e também recebe addEventListener('click') na linha ${absLine}, podendo disparar ações em dobro.`,
              line: absLine,
              relatedLines: [inlineLine],
              symbol: `#${idRef[1]}`,
              excerpt: getLineText(lines, absLine),
              suggestion: `Remover o atributo onclick inline da linha ${inlineLine} e centralizar o manipulador em um único addEventListener.`,
            });
          }
        }
      }
    }

    fnDeclarations.forEach((fLines, fnName) => {
      if (fLines.length > 1) {
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'duplications',
          severity: 'critical',
          preCommitAction: 'bloquear',
          ruleCode: 'DUP-JS-FUNC',
          title: `Função JavaScript redeclarada: ${fnName}()`,
          description: `A função "${fnName}" foi declarada ${fLines.length} vezes neste arquivo (linhas ${fLines.join(', ')}). A última definição sobrescreve silenciosamente a anterior (ou lança SyntaxError se usar const/let).`,
          line: fLines[0],
          relatedLines: fLines.slice(1),
          symbol: `${fnName}()`,
          excerpt: getLineText(lines, fLines[0]),
          suggestion: `Unificar a lógica de ${fnName}() em uma única declaração e remover a cópia redundante.`,
        });
      }
    });

    eventListenerMap.forEach((lLines, key) => {
      if (lLines.length > 1) {
        const [target, eventType] = key.split('::');
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'duplications',
          severity: 'warning',
          preCommitAction: 'revisar',
          ruleCode: 'DUP-EVENT-LISTENER',
          title: `Múltiplos listeners "${eventType}" em ${target}`,
          description: `Foram encontrados ${lLines.length} registros de addEventListener('${eventType}') no mesmo alvo "${target}" (linhas ${lLines.join(', ')}).`,
          line: lLines[0],
          relatedLines: lLines.slice(1),
          symbol: `${target}.addEventListener('${eventType}')`,
          excerpt: getLineText(lines, lLines[0]),
          suggestion: `Consolidar os manipuladores de "${eventType}" em "${target}" em uma única função coordenadora para evitar execução duplicada.`,
        });
      }
    });

    // =========================================================================
    // PILLAR 2: SECURITY & PRIVACY (LGPD / PII / HARDCODED SECRETS)
    // =========================================================================
    lines.forEach((lineText, idx) => {
      const lineNum = idx + 1;

      const secretPatterns: Array<{ regex: RegExp; label: string; rule: string }> = [
        { regex: /AIza[0-9A-Za-z\-_]{35}/g, label: 'Chave Google API (AIza...)', rule: 'SEC-GOOGLE-KEY' },
        { regex: /sk-[A-Za-z0-9]{20,}/g, label: 'Chave secreta estilo API (sk-...)', rule: 'SEC-API-SK' },
        { regex: /AKIA[0-9A-Z]{16}/g, label: 'Chave AWS Access Key (AKIA...)', rule: 'SEC-AWS-KEY' },
        { regex: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, label: 'Token JWT hardcoded', rule: 'SEC-JWT' },
        {
          regex: /\b(?:api[_-]?key|secret[_-]?key|access[_-]?token|auth[_-]?token|private[_-]?key|password|senha)\s*[:=]\s*['"]([^'"]{6,})['"]/gi,
          label: 'Credencial/segredo hardcoded',
          rule: 'SEC-HARDCODED-CRED',
        },
      ];

      for (const sp of secretPatterns) {
        sp.regex.lastIndex = 0;
        const m = sp.regex.exec(lineText);
        if (m) {
          const captured = m[1] ?? m[0];
          if (/^(your_|my_|placeholder|exemplo|teste|mock|demo|123456|\*+|x+)$/i.test(captured.trim())) {
            continue;
          }
          pushFinding({
            fileId: file.id,
            fileName: file.name,
            category: 'security',
            severity: 'critical',
            preCommitAction: 'bloquear',
            ruleCode: sp.rule,
            title: `${sp.label} exposta no código`,
            description: `Foi encontrado valor sensível literal (${maskSensitiveMatch(captured)}) diretamente no código-fonte cliente. Nunca versione segredos em repositórios ou arquivos HTML locais.`,
            line: lineNum,
            symbol: maskSensitiveMatch(captured),
            excerpt: getLineText(lines, lineNum),
            suggestion:
              'Remover imediatamente a credencial hardcoded, revogar/rotacionar a chave se for real e mover para variável de ambiente no servidor.',
            rootReport: {
              whereItBreaks: `${file.name}:${lineNum} (${sp.rule})`,
              whyItBreaks:
                'Bots varrem repositórios públicos e bundles HTML/JS em minutos para sequestrar chaves e estourar cotas/faturas.',
              rootFix:
                'Excluir o segredo do cliente e proxyar chamadas autenticadas por rota server-side lendo process.env.',
              founderAction:
                'Revogar imediatamente a chave comprometida no console do provedor e cadastrar o novo segredo em Secrets/Environment Variables (Cloudflare Workers / GitHub Secrets).',
            },
          });
        }
      }

      const cpfMatch = /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/.exec(lineText);
      if (cpfMatch) {
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'security',
          severity: 'critical',
          preCommitAction: 'bloquear',
          ruleCode: 'LGPD-CPF',
          title: 'Possível CPF presente no código-fonte (LGPD)',
          description: `Padrão de CPF (${maskSensitiveMatch(cpfMatch[0])}) detectado no arquivo. Dados pessoais reais em protótipos violam princípios da LGPD ao subir para repositório.`,
          line: lineNum,
          symbol: maskSensitiveMatch(cpfMatch[0]),
          excerpt: getLineText(lines, lineNum),
          suggestion: 'Substituir por dado fictício claramente sintético (ex.: "000.000.000-00") antes do commit.',
        });
      }

      const phoneMatch = /(?:\+55\s?)?\(\d{2}\)\s?9?\d{4}-\d{4}/.exec(lineText);
      if (phoneMatch && !/\(00\)|90000-0000|99999-9999|1234-5678/.test(phoneMatch[0])) {
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'security',
          severity: 'warning',
          preCommitAction: 'revisar',
          ruleCode: 'LGPD-PHONE',
          title: 'Possível telefone pessoal encontrado (LGPD)',
          description: `Número no formato brasileiro (${maskSensitiveMatch(phoneMatch[0])}) encontrado no código. Verifique se pertence a uma pessoa real.`,
          line: lineNum,
          symbol: maskSensitiveMatch(phoneMatch[0]),
          excerpt: getLineText(lines, lineNum),
          suggestion: 'Caso seja um número real, anonimizar para padrão fictício (ex.: "(11) 90000-0000") antes do push.',
        });
      }

      const emailRegex = /\b[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b/g;
      let emailMatch: RegExpExecArray | null;
      while ((emailMatch = emailRegex.exec(lineText)) !== null) {
        const domain = emailMatch[1].toLowerCase();
        const isSafe = SAFE_EMAIL_DOMAINS.some((d) => domain === d || domain.endsWith(`.${d}`));
        if (!isSafe) {
          pushFinding({
            fileId: file.id,
            fileName: file.name,
            category: 'security',
            severity: 'critical',
            preCommitAction: 'bloquear',
            ruleCode: 'LGPD-EMAIL',
            title: `Endereço de e-mail possivelmente real (${maskSensitiveMatch(emailMatch[0])})`,
            description: `O domínio "@${domain}" não é um domínio reservado de teste. Expor e-mails reais no código do protótipo gera risco de LGPD/PII no Git.`,
            line: lineNum,
            symbol: maskSensitiveMatch(emailMatch[0]),
            excerpt: getLineText(lines, lineNum),
            suggestion: 'Trocar por um endereço fictício em domínio reservado (ex.: "usuario@sousasphere.local" ou "demo@example.com").',
          });
        }
      }

      if (/hooks\.slack\.com|discord\.com\/api\/webhooks|api\.telegram\.org\/bot/i.test(lineText)) {
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'security',
          severity: 'critical',
          preCommitAction: 'bloquear',
          ruleCode: 'SEC-WEBHOOK',
          title: 'URL de webhook sensível hardcoded',
          description: 'Endpoint de webhook exposto no código cliente permite envio não autorizado por terceiros.',
          line: lineNum,
          excerpt: getLineText(lines, lineNum),
          suggestion: 'Remover o webhook do protótipo estático imediatamente.',
        });
      }

      if (/https?:\/\/(?:192\.168\.|10\.\d+\.|172\.(?:1[6-9]|2\d|3[01])\.|127\.0\.0\.1|localhost:\d+)/i.test(lineText)) {
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'security',
          severity: 'warning',
          preCommitAction: 'revisar',
          ruleCode: 'SEC-LOCAL-URL',
          title: 'URL de host local ou rede interna hardcoded',
          description: 'O arquivo referencia um endereço local/interno que não funcionará fora da máquina de desenvolvimento.',
          line: lineNum,
          excerpt: getLineText(lines, lineNum),
          suggestion: 'Remover ou isolar atrás de uma flag de simulação local para não quebrar o protótipo standalone.',
        });
      }

      if (/\beval\s*\(|\bnew\s+Function\s*\(|\bdocument\.write\s*\(/.test(lineText)) {
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'security',
          severity: 'critical',
          preCommitAction: 'bloquear',
          ruleCode: 'SEC-UNSAFE-EXEC',
          title: 'Uso de execução dinâmica insegura (eval / Function / document.write)',
          description: 'Execução dinâmica de string como código aumenta a superfície de XSS e viola boas práticas de segurança.',
          line: lineNum,
          excerpt: getLineText(lines, lineNum),
          suggestion: 'Substituir por manipulação direta de DOM (createElement/textContent) ou JSON.parse.',
        });
      }

      if (/\.innerHTML\s*(\+=|=)\s*(`[^`]*\$\{[^}]+\}|[^;'"\n]+\+)/.test(lineText)) {
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'security',
          severity: 'warning',
          preCommitAction: 'revisar',
          ruleCode: 'SEC-INNERHTML-XSS',
          title: 'Interpolação dinâmica em innerHTML (risco de XSS)',
          description:
            'Atribuição de dados interpolados diretamente via innerHTML (comum em feeds e no Sousa Messenger). Se o conteúdo vier de input do usuário sem escape, permite injeção de HTML/JS.',
          line: lineNum,
          symbol: 'innerHTML',
          excerpt: getLineText(lines, lineNum),
          suggestion:
            'Usar textContent para texto de usuário ou aplicar uma função enxuta de escape HTML antes de interpolar.',
        });
      }

      // =========================================================================
      // PILLAR 4: LOCAL SIMULATION VS. REAL BACKEND (REGRA 0800)
      // =========================================================================
      if (/\b(localStorage|sessionStorage|indexedDB)\b/.test(lineText)) {
        const storageType = /\b(localStorage|sessionStorage|indexedDB)\b/.exec(lineText)?.[1] ?? 'localStorage';
        pushLocalBackend({
          fileId: file.id,
          fileName: file.name,
          line: lineNum,
          kind: 'local_storage',
          label: `Persistência local via ${storageType}`,
          excerpt: getLineText(lines, lineNum),
          regra0800Risk: 'seguro_local',
          note: 'Opera 100% no navegador sem custo (compatível com Regra 0800). Dados ficam restritos ao dispositivo/origem atual.',
        });
      }

      if (/\b(?:const|let|var)\s+[A-Za-z0-9_$]*(?:mock|fake|demo|seed|sample|posts|mensagens|messages|chats|usuarios|users|state)[A-Za-z0-9_$]*\s*=\s*[\[{]/i.test(lineText)) {
        const varName = /\b(?:const|let|var)\s+([A-Za-z0-9_$]+)/.exec(lineText)?.[1] ?? 'dados';
        pushLocalBackend({
          fileId: file.id,
          fileName: file.name,
          line: lineNum,
          kind: 'mock_data',
          label: `Estado/Mock em memória: ${varName}`,
          excerpt: getLineText(lines, lineNum),
          regra0800Risk: 'seguro_local',
          note: 'Dados simulados em memória local. Alterações não persistem após recarregar a página, salvo se sincronizadas com backend/storage.',
        });
      }

      if (/\b(fetch|XMLHttpRequest|WebSocket|EventSource)\s*\(/.test(lineText)) {
        const apiName = /\b(fetch|XMLHttpRequest|WebSocket|EventSource)\b/.exec(lineText)?.[1] ?? 'fetch';
        pushLocalBackend({
          fileId: file.id,
          fileName: file.name,
          line: lineNum,
          kind: 'network_call',
          label: `Chamada de rede: ${apiName}()`,
          excerpt: getLineText(lines, lineNum),
          regra0800Risk: 'pressupoe_backend',
          note: 'Pressupõe endpoint externo ou servidor ativo. Em modo file:// ou standby sem backend, pode falhar por CORS ou ausência de servidor.',
        });
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'local_vs_backend',
          severity: 'warning',
          preCommitAction: 'revisar',
          ruleCode: 'LOCAL-NETWORK-DEP',
          title: `Dependência de rede (${apiName}) em protótipo local`,
          description: `Uso de ${apiName} detectado. Como o SOUSA Sphere está em simulação local sem backend de produção conectado, essa chamada falhará se não houver fallback local.`,
          line: lineNum,
          symbol: `${apiName}()`,
          excerpt: getLineText(lines, lineNum),
          suggestion:
            'Garantir fallback em memória/localStorage ou remover a chamada até a fase de integração com backend.',
        });
      }

      if (/\b(firebase|supabase|amazonaws\.com|stripe\.com|openai\.com)\b/i.test(lineText)) {
        const vendor = /\b(firebase|supabase|amazonaws\.com|stripe\.com|openai\.com)\b/i.exec(lineText)?.[1] ?? 'serviço externo';
        pushLocalBackend({
          fileId: file.id,
          fileName: file.name,
          line: lineNum,
          kind: 'backend_sdk',
          label: `Referência a serviço externo: ${vendor}`,
          excerpt: getLineText(lines, lineNum),
          regra0800Risk: 'pressupoe_backend',
          note: 'Verifique conformidade com a Regra 0800 (custo zero, sem dependências pagas obrigatórias) e estado de standby do protótipo.',
        });
        pushFinding({
          fileId: file.id,
          fileName: file.name,
          category: 'local_vs_backend',
          severity: 'warning',
          preCommitAction: 'revisar',
          ruleCode: 'REGRA-0800-BACKEND',
          title: `Referência a backend/serviço externo (${vendor})`,
          description: `O código menciona "${vendor}". Confirme se não introduz dependência paga obrigatória ou pressupõe servidor conectado fora da Regra 0800.`,
          line: lineNum,
          symbol: vendor,
          excerpt: getLineText(lines, lineNum),
          suggestion: 'Manter desacoplado ou documentado como opcional enquanto o projeto operar em simulação local.',
        });
      }

      const cdnMatch = /<(?:script|link)\b[^>]+(?:src|href)\s*=\s*["'](https?:\/\/[^"']+)["']/i.exec(lineText);
      if (cdnMatch) {
        pushLocalBackend({
          fileId: file.id,
          fileName: file.name,
          line: lineNum,
          kind: 'external_cdn',
          label: `Dependência externa via CDN`,
          excerpt: cdnMatch[1],
          regra0800Risk: 'atencao_offline',
          note: 'Gratuito, porém exige conexão com a internet para carregar estilos/scripts ao abrir o protótipo localmente.',
        });
      }
    });

    const lowerContent = cleanContent.toLowerCase();
    const fileFindings = findings.filter((f) => f.fileId === file.id);

    fileSummaries.push({
      fileId: file.id,
      fileName: file.name,
      extension: file.extension,
      totalLines: lines.length,
      sizeBytes: file.size,
      hasCharsetMeta,
      hasPtBrLang,
      mojibakeCount,
      criticalCount: fileFindings.filter((f) => f.severity === 'critical').length,
      warningCount: fileFindings.filter((f) => f.severity === 'warning').length,
      optionalCount: fileFindings.filter((f) => f.severity === 'optional').length,
      detectedColors: {
        navy: lowerContent.includes('#0a1642') || lowerContent.includes('10, 22, 66'),
        gold: lowerContent.includes('#ffd700') || lowerContent.includes('255, 215, 0'),
        white: lowerContent.includes('#fff') || lowerContent.includes('white') || lowerContent.includes('255, 255, 255'),
      },
    });
  }

  // LEI SSOT: Detect duplicate/versioned file copies loaded together
  ssotGroups.forEach((group) => {
    if (group.length > 1) {
      const primary = group[0];
      const duplicates = group.slice(1).map((f) => f.name).join(', ');
      pushFinding({
        fileId: primary.id,
        fileName: primary.name,
        category: 'dna_shield',
        severity: 'critical',
        preCommitAction: 'bloquear',
        ruleCode: 'LEI-SSOT-DUPLICATE-FILE',
        title: `Violação da Lei SSOT: cópias duplicadas detectadas (${duplicates})`,
        description: `Foram carregadas múltiplas variantes do mesmo arquivo mestre (${group.map((g) => g.name).join(', ')}).`,
        line: 1,
        symbol: primary.name,
        excerpt: `Arquivos concorrentes: ${group.map((g) => g.name).join(' · ')}`,
        suggestion:
          'Consolidar todas as alterações em um único arquivo mestre e remover as cópias antigas/versionadas do repositório.',
        rootReport: {
          whereItBreaks: `${group.map((g) => g.name).join(' e ')}`,
          whyItBreaks:
            'Correções de segurança ou regras de negócio aplicadas em uma cópia deixam de ir para produção quando o deploy aponta para outra variante.',
          rootFix:
            'Manter um único arquivo mestre versionado via histórico do Git e deletar cópias paralelas (_v1, _copy, _backup).',
          founderAction:
            'Remover arquivos redundantes no GitHub / Google Drive mantendo apenas o arquivo mestre único (SSOT).',
        },
      });
    }
  });

  if (targetFiles.length > 1) {
    crossFileFunctions.forEach((occurrences, fnName) => {
      const distinctFiles = new Set(occurrences.map((o) => o.fileId));
      if (distinctFiles.size > 1) {
        const primary = occurrences[0];
        const others = occurrences
          .slice(1)
          .map((o) => `${o.fileName}:${o.line}`)
          .join(', ');
        pushFinding({
          fileId: primary.fileId,
          fileName: primary.fileName,
          category: 'duplications',
          severity: 'warning',
          preCommitAction: 'revisar',
          ruleCode: 'DUP-CROSS-FILE-FUNC',
          title: `Função "${fnName}()" definida em múltiplos arquivos`,
          description: `A função "${fnName}" aparece em ${primary.fileName} (linha ${primary.line}) e também em ${others}. Se ambos forem carregados na mesma página, haverá colisão no escopo global.`,
          line: primary.line,
          symbol: `${fnName}()`,
          excerpt: `Definida também em: ${others}`,
          suggestion: `Extrair ${fnName}() para um módulo compartilhado ou encapsular o escopo com IIFE/ES Modules.`,
        });
      }
    });
  }

  const severityRank: Record<AuditFinding['severity'], number> = {
    critical: 0,
    warning: 1,
    optional: 2,
  };
  const categoryRank: Record<AuditCategory, number> = {
    dna_shield: 0,
    security: 1,
    encoding: 2,
    duplications: 3,
    local_vs_backend: 4,
  };

  findings.sort((a, b) => {
    if (severityRank[a.severity] !== severityRank[b.severity]) {
      return severityRank[a.severity] - severityRank[b.severity];
    }
    if (categoryRank[a.category] !== categoryRank[b.category]) {
      return categoryRank[a.category] - categoryRank[b.category];
    }
    if (a.fileName !== b.fileName) return a.fileName.localeCompare(b.fileName);
    return a.line - b.line;
  });

  for (const summary of fileSummaries) {
    const ff = findings.filter((f) => f.fileId === summary.fileId);
    summary.criticalCount = ff.filter((f) => f.severity === 'critical').length;
    summary.warningCount = ff.filter((f) => f.severity === 'warning').length;
    summary.optionalCount = ff.filter((f) => f.severity === 'optional').length;
  }

  const byCategory: Record<AuditCategory, number> = {
    dna_shield: findings.filter((f) => f.category === 'dna_shield').length,
    duplications: findings.filter((f) => f.category === 'duplications').length,
    security: findings.filter((f) => f.category === 'security').length,
    encoding: findings.filter((f) => f.category === 'encoding').length,
    local_vs_backend: findings.filter((f) => f.category === 'local_vs_backend').length,
  };

  const compliantFiles = imageCompressionFileAudits.filter((a) => a.compliant).length;
  const nonCompliantFiles = imageCompressionFileAudits.length - compliantFiles;
  const totalImageIssues = imageCompressionFileAudits.reduce((sum, a) => sum + a.issues.length, 0);
  const imageCompression: ImageCompressionSummary = {
    targetFormat: IMAGE_COMPRESSION_TARGET_FORMAT,
    maxSizeBytes: IMAGE_COMPRESSION_MAX_BYTES,
    maxSizeKb: IMAGE_COMPRESSION_MAX_KB,
    totalFilesAudited: imageCompressionFileAudits.length,
    compliantFiles,
    nonCompliantFiles,
    totalIssues: totalImageIssues,
    fileAudits: imageCompressionFileAudits,
    generalRecommendation:
      nonCompliantFiles === 0
        ? `Todos os ${compliantFiles} arquivo(s) seguem a diretriz automática WebP <= 150 KB (153.600 bytes) da Regra 0800.`
        : `${nonCompliantFiles} arquivo(s) precisam de compressão automática para WebP (image/webp) com teto de 150 KB (${totalImageIssues} ponto(s) apontado(s)).`,
  };

  const totalWolverineFixes = wolverineByFile.reduce(
    (sum, item) => sum + item.fixes.reduce((s, f) => s + f.count, 0),
    0
  );

  return {
    generatedAt: new Date().toLocaleString('pt-BR'),
    files: fileSummaries,
    findings,
    localBackendItems,
    imageCompression,
    wolverineAutoFix: {
      applied: applyWolverine,
      totalFilesTouched: wolverineByFile.length,
      totalFixes: totalWolverineFixes,
      byFile: wolverineByFile,
    },
    counts: {
      total: findings.length,
      critical: findings.filter((f) => f.severity === 'critical').length,
      warning: findings.filter((f) => f.severity === 'warning').length,
      optional: findings.filter((f) => f.severity === 'optional').length,
      byCategory,
    },
  };
}

export function buildMarkdownReport(report: ProjectAuditReport): string {
  const lines: string[] = [];
  lines.push('# Relatório de Auditoria de Raiz — SOUSA Sphere (Sousa 2.0 / Regra 0800)');
  lines.push('');
  lines.push(`- **Data da análise:** ${report.generatedAt}`);
  lines.push(`- **Arquivos auditados (SSOT):** ${report.files.map((f) => `\`${f.fileName}\` (${f.totalLines} linhas)`).join(', ')}`);
  lines.push(
    `- **Resumo:** ${report.counts.critical} crítico(s) · ${report.counts.warning} atenção · ${report.counts.optional} melhoria(s) opcional(is)`
  );
  lines.push('');

  const productionRisks = report.findings.filter(
    (f) => f.severity === 'critical' || f.severity === 'warning'
  );
  const optionals = report.findings.filter((f) => f.severity === 'optional');

  lines.push('## Relatório Obrigatório de 4 Pontos (Riscos de Produção e Raiz)');
  if (productionRisks.length === 0) {
    lines.push('Nenhum risco crítico ou de atenção detectado nos arquivos analisados.');
  } else {
    productionRisks.forEach((f, idx) => {
      lines.push('');
      lines.push(`### ${idx + 1}. [${f.ruleCode}] ${f.title} (${f.severity === 'critical' ? 'CRÍTICO' : 'ATENÇÃO'})`);
      lines.push(`- **Onde vai quebrar na raiz:** ${f.rootReport.whereItBreaks}`);
      lines.push(`- **Por que vai quebrar:** ${f.rootReport.whyItBreaks}`);
      lines.push(`- **Correção milimétrica na raiz:** ${f.rootReport.rootFix}`);
      lines.push(`- **Ação do Fundador (0,01%) e ferramenta:** ${f.rootReport.founderAction}`);
    });
  }
  lines.push('');

  lines.push('## Inventário: Simulação Local vs. Backend Real (Regra 0800)');
  if (report.localBackendItems.length === 0) {
    lines.push('Nenhuma referência a armazenamento local, mocks explícitos, chamadas de rede ou CDNs detectada.');
  } else {
    report.localBackendItems.forEach((item) => {
      const status =
        item.regra0800Risk === 'seguro_local'
          ? 'Local/Regra 0800 OK'
          : item.regra0800Risk === 'atencao_offline'
            ? 'Depende de internet (CDN)'
            : 'Pressupõe backend/serviço externo';
      lines.push(`- \`${item.fileName}:${item.line}\` — **${item.label}** (${status}): ${item.note}`);
    });
  }
  lines.push('');

  lines.push('## Otimização Automática de Imagens (WebP <= 150 KB — Regra 0800)');
  lines.push(`- **Formato-alvo:** \`${report.imageCompression.targetFormat}\` · **Limite máximo:** ${report.imageCompression.maxSizeKb} KB (${report.imageCompression.maxSizeBytes} bytes)`);
  lines.push(`- **Status geral:** ${report.imageCompression.generalRecommendation}`);
  report.imageCompression.fileAudits.forEach((fa) => {
    const badge = fa.compliant ? 'CONFORME' : `${fa.issues.length} PENDÊNCIA(S)`;
    lines.push(`- \`${fa.fileName}\` — **${badge}**: ${fa.recommendation}`);
  });
  lines.push('');

  lines.push('## Melhorias Opcionais (Não bloqueiam commit/push)');
  if (optionals.length === 0) {
    lines.push('Nenhuma melhoria opcional listada.');
  } else {
    optionals.forEach((f, idx) => {
      lines.push(`${idx + 1}. **${f.title}** — \`${f.fileName}:${f.line}\`: ${f.suggestion}`);
    });
  }

  return lines.join('\n');
}

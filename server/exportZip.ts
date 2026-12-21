import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'dev-dist',
  '.sousa_checkpoints',
  '.aistudio',
  '__pycache__',
  '.api-anything',
]);

const SKIP_EXTS = new Set(['.key', '.pem', '.p12', '.pfx', '.keystore', '.jks', '.tfstate']);

const CHANGED_FILES = [
  '.env.example',
  '.gitignore',
  'DIRETRIZ_SSOT_SOUSA_SPHERE.json',
  'MANIFEST_SHA256_SOUSA_SPHERE.json',
  'scripts/pre-commit-hook.sh',
  'scripts/pre-push-hook.sh',
  'scripts/sousa_api_anything_bridge.py',
  'scripts/sousa_defensive_gate.py',
  'scripts/sousa_golive_cleanup.mjs',
  'scripts/backup_e_publicar_sousa_sphere.sh',
  'scripts/skills/sousa-sphere-backup-publish/SKILL.md',
  'server.ts',
  'server/exportZip.ts',
  'src/App.tsx',
  'src/components/Sidebar.tsx',
  'src/master/sousa_sphere_v2_1_local.html',
  'src/master/css/sphere-feed.css',
  'src/master/css/sphere-layout.css',
  'src/master/css/sphere-mobile.css',
  'src/master/js/feed-optimistic.js',
  'src/master/js/polls-hashtags.js',
  'src/master/js/sousa-dossie.js',
];

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function isSafeExportFile(name: string): boolean {
  const lower = name.toLowerCase();
  if (lower.startsWith('.env') && lower !== '.env.example') return false;
  if (lower === '.npmrc' || lower.startsWith('id_rsa') || lower.startsWith('id_ed25519')) return false;
  if (lower.includes('secret') || lower.includes('credentials')) return false;
  for (const ext of SKIP_EXTS) {
    if (lower.endsWith(ext)) return false;
  }
  return true;
}

function collectSafeFiles(rootDir: string, onlyChanged: boolean): Array<{ archivePath: string; diskPath: string }> {
  const rootReal = fs.realpathSync(rootDir);
  const out: Array<{ archivePath: string; diskPath: string }> = [];

  if (onlyChanged) {
    for (const rel of CHANGED_FILES) {
      const candidate = path.resolve(rootReal, rel);
      if (!candidate.startsWith(rootReal + path.sep) || !fs.existsSync(candidate)) continue;
      const st = fs.lstatSync(candidate);
      if (!st.isFile() || st.isSymbolicLink() || !isSafeExportFile(path.basename(candidate))) continue;
      out.push({ archivePath: `sousa-sphere/${rel.replace(/\\/g, '/')}`, diskPath: candidate });
    }
    return out;
  }

  const walk = (dir: string): void => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) walk(full);
      } else if (entry.isFile() && isSafeExportFile(entry.name)) {
        const rel = path.relative(rootReal, full).replace(/\\/g, '/');
        out.push({ archivePath: `sousa-sphere/${rel}`, diskPath: full });
      }
    }
  };
  walk(rootReal);
  return out;
}

function buildZipBuffer(entries: Array<{ archivePath: string; diskPath: string }>): Buffer {
  const now = new Date();
  const dosTime = ((now.getHours() & 0x1f) << 11) | ((now.getMinutes() & 0x3f) << 5) | ((now.getSeconds() >> 1) & 0x1f);
  const dosDate = (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) | (((now.getMonth() + 1) & 0x0f) << 5) | (now.getDate() & 0x1f);

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const item of entries) {
    const raw = fs.readFileSync(item.diskPath);
    const compressed = zlib.deflateRawSync(raw, { level: 6 });
    const nameBuf = Buffer.from(item.archivePath, 'utf8');
    const crc = crc32(raw);

    const localHdr = Buffer.alloc(30);
    localHdr.writeUInt32LE(0x04034b50, 0);
    localHdr.writeUInt16LE(20, 4);
    localHdr.writeUInt16LE(0x0800, 6);
    localHdr.writeUInt16LE(8, 8);
    localHdr.writeUInt16LE(dosTime, 10);
    localHdr.writeUInt16LE(dosDate, 12);
    localHdr.writeUInt32LE(crc, 14);
    localHdr.writeUInt32LE(compressed.length, 18);
    localHdr.writeUInt32LE(raw.length, 22);
    localHdr.writeUInt16LE(nameBuf.length, 26);
    localHdr.writeUInt16LE(0, 28);
    localParts.push(localHdr, nameBuf, compressed);

    const centralHdr = Buffer.alloc(46);
    centralHdr.writeUInt32LE(0x02014b50, 0);
    centralHdr.writeUInt16LE(20, 4);
    centralHdr.writeUInt16LE(20, 6);
    centralHdr.writeUInt16LE(0x0800, 8);
    centralHdr.writeUInt16LE(8, 10);
    centralHdr.writeUInt16LE(dosTime, 12);
    centralHdr.writeUInt16LE(dosDate, 14);
    centralHdr.writeUInt32LE(crc, 16);
    centralHdr.writeUInt32LE(compressed.length, 20);
    centralHdr.writeUInt32LE(raw.length, 24);
    centralHdr.writeUInt16LE(nameBuf.length, 28);
    centralHdr.writeUInt16LE(0, 30);
    centralHdr.writeUInt16LE(0, 32);
    centralHdr.writeUInt16LE(0, 34);
    centralHdr.writeUInt16LE(0, 36);
    centralHdr.writeUInt32LE(0, 38);
    centralHdr.writeUInt32LE(offset, 42);
    centralParts.push(centralHdr, nameBuf);

    offset += localHdr.length + nameBuf.length + compressed.length;
  }

  const centralSize = centralParts.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

export function buildExportArchiveInMemory(rootDir: string, onlyChanged: boolean): { zipBuffer: Buffer; sha256: string } {
  const entries = collectSafeFiles(rootDir, onlyChanged);
  const zipBuffer = buildZipBuffer(entries);
  const sha256 = crypto.createHash('sha256').update(zipBuffer).digest('hex');
  return { zipBuffer, sha256 };
}

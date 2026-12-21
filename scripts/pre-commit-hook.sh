#!/usr/bin/env bash
# SOUSA Sphere — Hook pre-commit bloqueador de chaves, tokens e segredos (Lei SSOT <= 350 linhas)
# Instalação no repositório local:
#   bash scripts/pre-commit-hook.sh --install
# Varredura manual completa:
#   bash scripts/pre-commit-hook.sh --scan-all
set -euo pipefail

MODE="staged"
if [[ "${1:-}" == "--install" ]]; then
  if [[ ! -d ".git/hooks" ]]; then
    echo "[ERRO] Diretorio .git/hooks nao encontrado. Execute na raiz do repositorio Git." >&2
    exit 1
  fi
  cp scripts/pre-commit-hook.sh .git/hooks/pre-commit
  chmod +x .git/hooks/pre-commit
  if [[ -f "scripts/pre-push-hook.sh" ]]; then
    cp scripts/pre-push-hook.sh .git/hooks/pre-push
    chmod +x .git/hooks/pre-push
  fi
  echo "[SOUSA GUARDIAN] Hooks pre-commit e pre-push instalados com sucesso em .git/hooks/."
  exit 0
elif [[ "${1:-}" == "--scan-all" ]]; then
  MODE="all"
fi

python3 - "$MODE" <<'PYEOF'
import os
import re
import subprocess
import sys
from pathlib import Path

mode = sys.argv[1] if len(sys.argv) > 1 else "staged"

SKIP_DIRS = {
    "node_modules", ".git", "dist", "dev-dist", ".sousa_checkpoints",
    ".aistudio", "__pycache__", ".api-anything",
}
SKIP_FILES = {"bun.lock", "package-lock.json", "MANIFEST_SHA256_SOUSA_SPHERE.json"}
BINARY_EXTS = {
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".ico", ".svg", ".woff", ".woff2",
    ".ttf", ".eot", ".mp3", ".wav", ".ogg", ".mp4", ".webm", ".zip", ".gz", ".br", ".pdf",
}

FORBIDDEN_KEY_EXTS = {".key", ".pem", ".p12", ".pfx", ".keystore", ".jks"}

SECRET_REGEXES = [
    ("Google_API_Key", re.compile(r"AIza[0-9A-Za-z\-_]{35}")),
    ("OpenAI_Or_Generic_SK", re.compile(r"\bsk-[A-Za-z0-9_\-]{20,}\b")),
    ("GitHub_Token", re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{22,})\b")),
    ("AWS_AccessKey", re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b")),
    ("MercadoPago_AccessToken", re.compile(r"\bAPP_USR-[A-Za-z0-9\-]{20,}\b")),
    ("Slack_Token", re.compile(r"\bxox[baprs]-[0-9A-Za-z\-]{12,}\b")),
    ("Google_OAuth_Token", re.compile(r"\bya29\.[0-9A-Za-z\-_]{20,}\b")),
    ("SendGrid_Or_HF_Or_GitLab", re.compile(r"\b(?:SG\.[0-9A-Za-z\-_]{20,}|hf_[A-Za-z0-9]{20,}|glpat-[A-Za-z0-9\-_]{20,})\b")),
    ("Telegram_Bot_Token", re.compile(r"\b[0-9]{8,10}:AA[0-9A-Za-z_\-]{30,}\b")),
    ("JWT_Token", re.compile(r"\beyJ[A-Za-z0-9_\-]{12,}\.[A-Za-z0-9_\-]{12,}\.[A-Za-z0-9_\-]{10,}\b")),
    ("Private_Key_Block", re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----")),
    (
        "Hardcoded_Secret_Assignment",
        re.compile(
            r"""(?i)\b(?:api[_-]?key|client[_-]?secret|access[_-]?token|refresh[_-]?token|webhook[_-]?secret|private[_-]?key|password|passwd|pix[_-]?key|founder[_-]?secret)\s*[:=]\s*["'](?!MY_|YOUR_|CHANGE_?ME|PLACEHOLDER|EXAMPLE|NONE|NULL|<)[A-Za-z0-9_\-+/=.$]{10,}["']"""
        ),
    ),
]

PUBLIC_FIREBASE_CONFIG = "firebase-applet-config.json"


def is_forbidden_filename(rel_path: str) -> str | None:
    name = os.path.basename(rel_path)
    lower = name.lower()
    if lower.startswith(".env") and lower != ".env.example":
        return "Arquivo .env privado nao pode ser commitado"
    if lower in {"id_rsa", "id_ed25519", ".npmrc"} or lower.endswith(".tfstate"):
        return "Arquivo de credencial sensivel nao pode ser commitado"
    for ext in FORBIDDEN_KEY_EXTS:
        if lower.endswith(ext):
            return f"Arquivo de chave privada ({ext}) nao pode ser commitado"
    return None


def scan_line(rel_path: str, lineno: int, line: str) -> list[str]:
    hits = []
    # Ignora linhas de comentario puro contendo exemplos regex dos proprios auditores
    if rel_path.endswith(("pre-commit-hook.sh", "sousa_defensive_gate.py")) and "re.compile" in line:
        return hits
    for label, pat in SECRET_REGEXES:
        # firebase-applet-config.json contem apenas a config publica do cliente Web Firebase
        if label == "Google_API_Key" and rel_path == PUBLIC_FIREBASE_CONFIG:
            continue
        if pat.search(line):
            hits.append(f"{rel_path}:{lineno} [{label}]")
    return hits


findings: list[str] = []

if mode == "staged":
    proc = subprocess.run(
        ["git", "diff", "--cached", "--name-only", "--diff-filter=ACM"],
        capture_output=True, text=True, check=False,
    )
    if proc.returncode != 0:
        print("[SOUSA PRE-COMMIT] Repositorio Git nao inicializado. Use --scan-all para varrer arquivos locais.", file=sys.stderr)
        sys.exit(1)
    staged_files = [f.strip() for f in proc.stdout.splitlines() if f.strip()]
    for rel in staged_files:
        norm_rel = rel.replace("\\", "/")
        bad_file = is_forbidden_filename(norm_rel)
        if bad_file:
            findings.append(f"{norm_rel}: {bad_file}")
            continue
        if os.path.basename(norm_rel) in SKIP_FILES or Path(norm_rel).suffix.lower() in BINARY_EXTS:
            continue
        diff_proc = subprocess.run(
            ["git", "diff", "--cached", "-U0", "--", rel],
            capture_output=True, text=True, errors="replace", check=False,
        )
        lineno = 0
        for dline in diff_proc.stdout.splitlines():
            if dline.startswith("@@"):
                m = re.search(r"\+(\d+)", dline)
                lineno = int(m.group(1)) - 1 if m else 0
            elif dline.startswith("+") and not dline.startswith("+++"):
                lineno += 1
                findings.extend(scan_line(norm_rel, lineno, dline[1:]))
else:
    root = Path(".").resolve()
    for base, dirs, files in os.walk(root):
        dirs[:] = [d for d in sorted(dirs) if d not in SKIP_DIRS]
        for fname in sorted(files):
            full = Path(base) / fname
            rel = str(full.relative_to(root)).replace("\\", "/")
            if fname in SKIP_FILES or full.suffix.lower() in BINARY_EXTS:
                continue
            bad_file = is_forbidden_filename(rel)
            if bad_file:
                findings.append(f"{rel}: {bad_file}")
                continue
            try:
                content = full.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            for idx, line in enumerate(content.splitlines(), start=1):
                findings.extend(scan_line(rel, idx, line))

if findings:
    print("[SOUSA PRE-COMMIT] BLOQUEADO — Possiveis chaves ou segredos detectados (valores ocultados):", file=sys.stderr)
    for item in findings:
        print(f"  - {item}", file=sys.stderr)
    print("Remova os segredos do codigo e mova-os para variaveis de ambiente (.env).", file=sys.stderr)
    sys.exit(1)

print(f"[SOUSA PRE-COMMIT] APROVADO (modo={mode}) — Nenhum segredo ou arquivo .env privado detectado.")
PYEOF

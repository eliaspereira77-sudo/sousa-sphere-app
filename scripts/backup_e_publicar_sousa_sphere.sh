#!/usr/bin/env bash
# SOUSA Sphere — Rotina Reutilizavel de Backup (.zip + SHA-256 + Google Drive) e Publicacao GitHub
# Uso:
#   bash scripts/backup_e_publicar_sousa_sphere.sh
#   bash scripts/backup_e_publicar_sousa_sphere.sh --dry-run
#   bash scripts/backup_e_publicar_sousa_sphere.sh --prod-dir /caminho/SOUSA_2.0_PRODUCAO --message "chore(sousa-sphere): release"

set -euo pipefail

PROD_DIR="${SOUSA_PROD_DIR:-SOUSA_2.0_PRODUCAO}"
REPO_DIR="${SOUSA_REPO_DIR:-}"
BACKUP_OUT_DIR="${SOUSA_BACKUP_DIR:-}"
RCLONE_DEST="${SOUSA_RCLONE_DEST:-SOUSA_DRIVE:SOUSA_2.0_BACKUPS/SOUSA_SPHERE}"
GITHUB_URL="${SOUSA_GITHUB_URL:-https://github.com/eliaspereira77-sudo/sousa-sphere.git}"
BRANCH="${SOUSA_GIT_BRANCH:-main}"
COMMIT_MSG="${SOUSA_COMMIT_MSG:-chore(sousa-sphere): backup e publicacao oficial}"
PUSH_FORCE=1
DRY_RUN=0
SKIP_GATES=0

while [[ $# -gt 0 ]]; do
  case "$1" in
    --prod-dir) PROD_DIR="$2"; shift 2 ;;
    --repo-dir) REPO_DIR="$2"; shift 2 ;;
    --out-dir) BACKUP_OUT_DIR="$2"; shift 2 ;;
    --remote) RCLONE_DEST="$2"; shift 2 ;;
    --github-url) GITHUB_URL="$2"; shift 2 ;;
    --branch) BRANCH="$2"; shift 2 ;;
    --message|-m) COMMIT_MSG="$2"; shift 2 ;;
    --no-force) PUSH_FORCE=0; shift ;;
    --skip-gates) SKIP_GATES=1; shift ;;
    --dry-run) DRY_RUN=1; shift ;;
    -h|--help)
      sed -n '2,6p' "$0"
      exit 0
      ;;
    *)
      echo "[ERRO] Parametro desconhecido: $1" >&2
      exit 1
      ;;
  esac
done

# Auto-deteccao se executado diretamente dentro da pasta sousa-sphere
if [[ -z "$REPO_DIR" ]]; then
  if [[ -d "${PROD_DIR}/sousa-sphere" ]]; then
    REPO_DIR="${PROD_DIR}/sousa-sphere"
  elif [[ -f "DIRETRIZ_SSOT_SOUSA_SPHERE.json" ]]; then
    REPO_DIR="$(pwd)"
    PROD_DIR="$(dirname "$REPO_DIR")"
  else
    echo "[ERRO] Pasta sousa-sphere nao encontrada. Informe --prod-dir ou --repo-dir." >&2
    exit 1
  fi
fi

REPO_DIR="$(cd "$REPO_DIR" && pwd)"
PROD_DIR="$(cd "$PROD_DIR" && pwd)"
BACKUP_OUT_DIR="${BACKUP_OUT_DIR:-$(dirname "$PROD_DIR")}"
TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
ZIP_NAME="sousa-sphere_backup_${TIMESTAMP}.zip"
ZIP_PATH="${BACKUP_OUT_DIR}/${ZIP_NAME}"
SHA_PATH="${ZIP_PATH}.sha256"

for cmd in git rclone; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "[ERRO] Ferramenta obrigatoria ausente no ambiente: $cmd" >&2
    exit 1
  fi
done

echo "[1/5] Removendo travas .git/index.lock em ${PROD_DIR}..."
if [[ "$DRY_RUN" -eq 0 ]]; then
  rm -f "${PROD_DIR}/.git/index.lock" "${REPO_DIR}/.git/index.lock"
else
  echo "  [DRY-RUN] rm -f ${PROD_DIR}/.git/index.lock ${REPO_DIR}/.git/index.lock"
fi

if [[ "$SKIP_GATES" -eq 0 && -f "${REPO_DIR}/scripts/sousa_defensive_gate.py" ]]; then
  echo "[2/5] Validando SOUSA_GUARDIAN e manifesto SHA-256..."
  if [[ "$DRY_RUN" -eq 0 ]]; then
    python3 "${REPO_DIR}/scripts/sousa_defensive_gate.py" --write-manifest
  else
    echo "  [DRY-RUN] python3 ${REPO_DIR}/scripts/sousa_defensive_gate.py --write-manifest"
  fi
else
  echo "[2/5] Gates ignorados (--skip-gates ou script ausente)."
fi

echo "[3/5] Gerando backup .zip datado e calculando SHA-256..."
if [[ "$DRY_RUN" -eq 0 ]]; then
  REPO_BASE="$(basename "$REPO_DIR")"
  REPO_PARENT="$(dirname "$REPO_DIR")"
  if command -v zip >/dev/null 2>&1; then
    (
      cd "$REPO_PARENT"
      zip -rq "$ZIP_PATH" "$REPO_BASE" \
        -x "${REPO_BASE}/node_modules/*" "${REPO_BASE}/.git/*" "${REPO_BASE}/dist/*" "${REPO_BASE}/.env" "${REPO_BASE}/.env.local"
    )
  else
    python3 - "$REPO_DIR" "$ZIP_PATH" "$REPO_BASE" <<'PYEOF'
import os, sys, zipfile
repo_dir, zip_path, repo_base = sys.argv[1], sys.argv[2], sys.argv[3]
skip_dirs = {"node_modules", ".git", "dist", "dev-dist", "__pycache__"}
with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as zf:
    for root, dirs, files in os.walk(repo_dir):
        dirs[:] = [d for d in sorted(dirs) if d not in skip_dirs]
        for fname in sorted(files):
            if fname.startswith(".env") and fname != ".env.example":
                continue
            full = os.path.join(root, fname)
            rel = os.path.join(repo_base, os.path.relpath(full, repo_dir))
            zf.write(full, rel)
PYEOF
  fi

  if command -v sha256sum >/dev/null 2>&1; then
    SHA256_HASH="$(sha256sum "$ZIP_PATH" | awk '{print $1}')"
  else
    SHA256_HASH="$(shasum -a 256 "$ZIP_PATH" | awk '{print $1}')"
  fi
  printf "%s  %s\n" "$SHA256_HASH" "$ZIP_NAME" > "$SHA_PATH"
else
  SHA256_HASH="DRY_RUN_SEM_HASH"
  echo "  [DRY-RUN] Criaria ${ZIP_PATH} e ${SHA_PATH}"
fi

echo "[4/5] Enviando backup para Google Drive (${RCLONE_DEST})..."
if [[ "$DRY_RUN" -eq 0 ]]; then
  rclone copy "$ZIP_PATH" "$RCLONE_DEST" --progress
  rclone copy "$SHA_PATH" "$RCLONE_DEST"
else
  echo "  [DRY-RUN] rclone copy ${ZIP_PATH} ${RCLONE_DEST}"
fi

echo "[5/5] Executando git add, commit e push para ${GITHUB_URL} (${BRANCH})..."
PUSH_STATUS="NAO_EXECUTADO"
if [[ "$DRY_RUN" -eq 0 ]]; then
  (
    cd "$REPO_DIR"
    if git remote get-url origin >/dev/null 2>&1; then
      git remote set-url origin "$GITHUB_URL"
    else
      git remote add origin "$GITHUB_URL"
    fi
    git add -A
    if ! git diff --cached --quiet; then
      git commit -m "$COMMIT_MSG"
    else
      echo "  [INFO] Nenhuma alteracao nova para commit; mantendo HEAD atual."
    fi
    if [[ "$PUSH_FORCE" -eq 1 ]]; then
      git push -u origin "$BRANCH" --force
    else
      git push -u origin "$BRANCH"
    fi
  )
  PUSH_STATUS="SUCESSO (${BRANCH} -> ${GITHUB_URL})"
else
  PUSH_STATUS="DRY_RUN"
fi

echo ""
echo "=== RESUMO OFICIAL SOUSA SPHERE ==="
echo "BACKUP_ZIP: ${ZIP_NAME}"
echo "DRIVE_DESTINO: ${RCLONE_DEST}"
echo "SHA256_DRIVE: ${SHA256_HASH}"
echo "GITHUB_PUSH: ${PUSH_STATUS}"

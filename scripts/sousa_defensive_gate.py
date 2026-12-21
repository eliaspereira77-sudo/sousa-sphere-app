#!/usr/bin/env python3
"""SOUSA Sphere Defensive Gate — Monitor de Sintaxe, Lei SSOT (<=350 linhas) & SOUSA_GUARDIAN Anti-PII."""
import hashlib
import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAX_LINES = 350
SKIP_DIRS = {"node_modules", "dist", ".git", ".sousa_checkpoints", "__pycache__"}
MODULAR_DIRS = [
    ROOT / "src" / "master" / "js",
    ROOT / "src" / "master" / "css",
    ROOT / "shared",
    ROOT / "data",
    ROOT / "server",
]
SCAN_EXTS = {".js", ".mjs", ".ts", ".tsx", ".css", ".html", ".json", ".sql", ".py", ".sh"}
SECRET_PATTERNS = [
    ("MercadoPago_AccessToken", re.compile(r"APP_USR-[A-Za-z0-9\-]{20,}")),
    ("Google_API_Key", re.compile(r"AIza[0-9A-Za-z\-_]{35}")),
    ("OpenAI_Or_Generic_SK", re.compile(r"\bsk-[A-Za-z0-9_\-]{20,}\b")),
    ("GitHub_Token", re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{22,})\b")),
    ("AWS_AccessKey", re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b")),
    ("Slack_Token", re.compile(r"\bxox[baprs]-[0-9A-Za-z\-]{12,}\b")),
    ("Google_OAuth_Token", re.compile(r"\bya29\.[0-9A-Za-z\-_]{20,}\b")),
    ("SendGrid_Or_HF_Or_GitLab", re.compile(r"\b(?:SG\.[0-9A-Za-z\-_]{20,}|hf_[A-Za-z0-9]{20,}|glpat-[A-Za-z0-9\-_]{20,})\b")),
    ("Telegram_Bot_Token", re.compile(r"\b[0-9]{8,10}:AA[0-9A-Za-z_\-]{30,}\b")),
    ("JWT_Token", re.compile(r"\beyJ[A-Za-z0-9_\-]{12,}\.[A-Za-z0-9_\-]{12,}\.[A-Za-z0-9_\-]{10,}\b")),
    ("Private_Key_Block", re.compile(r"-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----")),
    ("Hardcoded_Pix_UUID", re.compile("7d3c65c6" + "-a9c5-418f-8aab-" + "49dfd08c836c", re.IGNORECASE)),
]
BRAND_Z_RE = re.compile(r"\bSou" + r"za\b")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def collect_interface_files() -> list[Path]:
    files: list[Path] = []
    for base, dirs, names in os.walk(ROOT):
        dirs[:] = [d for d in dirs if d not in SKIP_DIRS]
        for name in sorted(names):
            p = Path(base) / name
            if name.startswith(".env") and name != ".env.example":
                continue
            if p.suffix.lower() in SCAN_EXTS:
                files.append(p)
    return sorted(files)


def run_gate(write_manifest: bool = False) -> int:
    errors: list[str] = []
    warnings: list[str] = []

    # 1. Lei SSOT <= 350 lines on modular directories
    for mdir in MODULAR_DIRS:
        if not mdir.exists():
            continue
        for p in sorted(mdir.rglob("*")):
            if not p.is_file() or p.suffix.lower() not in {".js", ".css", ".sql", ".ts"}:
                continue
            lines = p.read_text(encoding="utf-8", errors="replace").splitlines()
            if len(lines) > MAX_LINES:
                errors.append(f"SSOT_MAX_LINES: {p.relative_to(ROOT)} tem {len(lines)} linhas (limite {MAX_LINES})")

    # 2. JS Syntax check (node -c)
    js_files = list((ROOT / "src" / "master" / "js").glob("*.js")) + list((ROOT / "shared").glob("*.js"))
    for jf in sorted(js_files):
        proc = subprocess.run(["node", "-c", str(jf)], capture_output=True, text=True)
        if proc.returncode != 0:
            errors.append(f"JS_SYNTAX: {jf.relative_to(ROOT)} -> {proc.stderr.strip()}")

    # 3. JSON parse check
    for jp in [
        ROOT / "DIRETRIZ_SSOT_SOUSA_SPHERE.json",
        ROOT / "data" / "sousa_sphere_guia_rotas.json",
        ROOT / "firebase-blueprint.json",
        ROOT / "metadata.json",
    ]:
        if jp.exists():
            try:
                json.loads(jp.read_text(encoding="utf-8"))
            except Exception as exc:
                errors.append(f"JSON_INVALID: {jp.relative_to(ROOT)} -> {exc}")

    # 4. SOUSA_GUARDIAN Anti-Secrets & Anti-Grafia-Incorreta scan
    manifest_entries: dict[str, str] = {}
    for fp in collect_interface_files():
        rel = str(fp.relative_to(ROOT))
        if rel in {"MANIFEST_SHA256_SOUSA_SPHERE.json", "scripts/sousa_defensive_gate.py"}:
            continue
        text = fp.read_text(encoding="utf-8", errors="replace")
        for label, pat in SECRET_PATTERNS:
            if label == "Google_API_Key" and rel == "firebase-applet-config.json":
                continue
            if pat.search(text):
                errors.append(f"SECRET_LEAK ({label}): {rel}")
        if fp.suffix.lower() in {".js", ".css", ".sql", ".json"} and not rel.startswith("scripts/"):
            if BRAND_Z_RE.search(text) and "auditor" not in rel.lower():
                warnings.append(f"GRAFIA_MARCA_Z: {rel}")
        manifest_entries[rel] = sha256_file(fp)

    # 5. Verify Standby / Authorized Export & Liquidity Gate defaults
    ssot_path = ROOT / "DIRETRIZ_SSOT_SOUSA_SPHERE.json"
    if ssot_path.exists():
        cfg = json.loads(ssot_path.read_text(encoding="utf-8"))
        status_op = cfg.get("status_operacional")
        ext_allowed = cfg.get("external_deploy_allowed")
        if not ((status_op == "AUTHORIZED_EXPORT" and ext_allowed is True) or (status_op == "ARMED_STANDBY" and ext_allowed is False)):
            errors.append("STANDBY_BREACH: status_operacional e external_deploy_allowed inconsistentes na DIRETRIZ_SSOT_SOUSA_SPHERE.json")
        liq = cfg.get("matriz_rea_clean_room", {}).get("recursos_obrigatorios", {}).get("trava_liquidez_ads", {})
        if liq.get("ads_pago_ativo") is not False:
            errors.append("LIQUIDITY_BREACH: ads_pago_ativo deve iniciar como false")

    if write_manifest and not errors:
        manifest = {
            "schema": "SOUSA_SPHERE_CHECKPOINT_MANIFEST_V1",
            "status": "STANDBY_PRIVADO_BLINDADO",
            "generated_at_utc": datetime.now(timezone.utc).isoformat(),
            "founder": "Elias Pereira de Sousa (#001)",
            "total_files": len(manifest_entries),
            "files_sha256": manifest_entries,
        }
        out_path = ROOT / "MANIFEST_SHA256_SOUSA_SPHERE.json"
        out_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    print(f"[SOUSA_DEFENSIVE_GATE] arquivos_verificados={len(manifest_entries)} erros={len(errors)} avisos={len(warnings)}")
    for w in warnings:
        print(f"  WARN: {w}")
    for e in errors:
        print(f"  FAIL: {e}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(run_gate(write_manifest="--write-manifest" in sys.argv))

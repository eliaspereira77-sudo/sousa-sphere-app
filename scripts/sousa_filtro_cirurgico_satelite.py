#!/usr/bin/env python3
"""SOUSA 2.0 — Filtro Cirurgico Satelite (SSOT, Regra 0800, <= 350 linhas).
Audita modularidade (MAX_LINES <= 350), grafia SOUSA, zero segredos e zero residuos.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parent.parent
MAX_LINES = 350

SECRET_RE = re.compile(r"\b(?:AIza[0-9A-Za-z\-_]{20,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,})\b")
DUPLICATE_NAME_RE = re.compile(r"(?:_v2|_novo|_backup|_copy|copia)\.(?:js|ts|tsx|css|py|html)$", re.I)
SOUZA_Z_RE = re.compile(r"\bSouza\b")

ALLOWED_SOUZA_FILES = {
    "auditor.ts",
    "sousa_filtro_cirurgico_satelite.py",
    "test_sousa_ia_proportionality.mjs",
    "test_sousa_sphere_k3_integration.py",
}


def scan_workspace() -> Dict[str, Any]:
    line_violations: List[str] = []
    secret_hits: List[str] = []
    souza_hits: List[str] = []
    duplicate_files: List[str] = []
    scanned = 0

    targets = [
        ROOT / "src" / "master" / "js",
        ROOT / "src" / "master" / "css",
        ROOT / "scripts",
    ]
    for folder in targets:
        if not folder.exists():
            continue
        for path in sorted(folder.rglob("*")):
            if not path.is_file():
                continue
            rel = str(path.relative_to(ROOT))
            scanned += 1
            if DUPLICATE_NAME_RE.search(path.name):
                duplicate_files.append(rel)
            try:
                text = path.read_text(encoding="utf-8")
            except (OSError, UnicodeDecodeError):
                continue
            lines = len(text.splitlines())
            if lines > MAX_LINES:
                line_violations.append(f"{rel}:{lines}")
            if SECRET_RE.search(text):
                secret_hits.append(rel)
            if path.name not in ALLOWED_SOUZA_FILES and SOUZA_Z_RE.search(text):
                souza_hits.append(rel)

    ok = not (line_violations or secret_hits or souza_hits or duplicate_files)
    return {
        "ok": ok,
        "scanned_files": scanned,
        "max_lines_limit": MAX_LINES,
        "line_violations": line_violations,
        "secret_hits": secret_hits,
        "souza_z_hits": souza_hits,
        "duplicate_files": duplicate_files,
    }


def main() -> int:
    report = scan_workspace()
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())

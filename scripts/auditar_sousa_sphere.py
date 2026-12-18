#!/usr/bin/env python3
"""SOUSA Sphere — Auditor Recursivo SSOT (.html, .js, .sql, .gs · MAX_LINES <= 350 · RLS FOR INSERT)."""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path
from typing import Any, Dict, List

TARGET_EXTS = {".html", ".js", ".sql", ".gs"}
SKIP_DIRS = {"node_modules", "dist", "dev-dist", ".git", "__pycache__", ".api-anything"}
MAX_LINES = 350

SECRET_RE = re.compile(r"\b(?:AIza[0-9A-Za-z\-_]{20,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,})\b")
BRAND_TYPO_RE = re.compile(r"\b" + "Sou" + r"za\b")
RLS_ENABLE_RE = re.compile(r"ENABLE\s+ROW\s+LEVEL\s+SECURITY", re.IGNORECASE)
FOR_INSERT_POLICY_RE = re.compile(r"CREATE\s+POLICY\b[\s\S]*?\bFOR\s+INSERT\b", re.IGNORECASE)
RLS_TABLE_RE = re.compile(
    r"ALTER\s+TABLE\s+(?:ONLY\s+)?([a-zA-Z0-9_.\"]+)\s+ENABLE\s+ROW\s+LEVEL\s+SECURITY",
    re.IGNORECASE,
)
HTTPS_CHECK_RE = re.compile(r"~\s*'\^https://", re.IGNORECASE)


def audit_directory(base_dir: Path, ignore_monolith: bool = False) -> Dict[str, Any]:
    scanned_files: List[str] = []
    line_violations: List[str] = []
    rls_insert_violations: List[str] = []
    https_sql_violations: List[str] = []
    secret_hits: List[str] = []
    brand_typo_hits: List[str] = []

    for path in sorted(base_dir.rglob("*")):
        if not path.is_file():
            continue
        if any(part in SKIP_DIRS for part in path.parts):
            continue
        if path.suffix.lower() not in TARGET_EXTS:
            continue

        rel = str(path.relative_to(base_dir))
        scanned_files.append(rel)
        try:
            text = path.read_text(encoding="utf-8")
        except (OSError, UnicodeDecodeError):
            continue

        line_count = len(text.splitlines())
        is_legacy_monolith = ignore_monolith and path.name == "sousa_sphere_v2_1_local.html"
        if line_count > MAX_LINES and not is_legacy_monolith:
            line_violations.append(f"{rel}:{line_count}")

        if SECRET_RE.search(text):
            secret_hits.append(rel)
        if BRAND_TYPO_RE.search(text):
            brand_typo_hits.append(rel)

        if path.suffix.lower() == ".sql" and RLS_ENABLE_RE.search(text):
            rls_tables = [m.group(1).strip('"') for m in RLS_TABLE_RE.finditer(text)]
            if not FOR_INSERT_POLICY_RE.search(text):
                rls_insert_violations.append(rel)
            else:
                for tbl in rls_tables:
                    if tbl.lower().endswith("audit_logs"):
                        continue
                    pat = re.compile(
                        rf"CREATE\s+POLICY\b[\s\S]*?\bON\s+{re.escape(tbl)}\b[\s\S]*?\bFOR\s+INSERT\b",
                        re.IGNORECASE,
                    )
                    if not pat.search(text):
                        rls_insert_violations.append(f"{rel}:{tbl}")
            if ("avatar_url" in text or "media_url" in text) and not HTTPS_CHECK_RE.search(text):
                https_sql_violations.append(rel)

    ok = not (
        line_violations
        or rls_insert_violations
        or https_sql_violations
        or secret_hits
        or brand_typo_hits
    )
    return {
        "ok": ok,
        "root": str(base_dir),
        "extensions": sorted(TARGET_EXTS),
        "scanned_count": len(scanned_files),
        "max_lines_limit": MAX_LINES,
        "line_violations": line_violations,
        "rls_insert_violations": rls_insert_violations,
        "https_sql_violations": https_sql_violations,
        "secret_hits": secret_hits,
        "brand_typo_hits": brand_typo_hits,
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Auditor recursivo SOUSA Sphere (.html, .js, .sql, .gs)")
    parser.add_argument("--path", default=".", help="Diretório raiz a auditar")
    parser.add_argument(
        "--ignore-legacy-monolith",
        action="store_true",
        help="Ignora apenas o arquivo legado sousa_sphere_v2_1_local.html na trava de 350 linhas",
    )
    args = parser.parse_args()
    root = Path(args.path).resolve()
    report = audit_directory(root, ignore_monolith=args.ignore_legacy_monolith)
    print(json.dumps(report, indent=2, ensure_ascii=False))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())

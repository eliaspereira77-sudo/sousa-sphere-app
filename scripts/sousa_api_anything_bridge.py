#!/usr/bin/env python3
"""SOUSA 2.0 — Ponte Unificada API Anything (SSOT, Regra 0800, <= 350 linhas).
Biblioteca padrao Python apenas (urllib, json, pathlib, hashlib, re).
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional

ROOT_DIR = Path(__file__).resolve().parent.parent
API_HOME = Path(os.environ.get("API_ANYTHING_HOME", str(ROOT_DIR / ".api-anything")))
MCP_CONFIG = ROOT_DIR / "SOUSA_CONECTORES_MCP_CONFIG.json"
MAX_TIER = int(os.environ.get("API_ANYTHING_MAX_TIER", "1"))

PII_PATTERNS = [
    re.compile(r"\b\d{3}\.\d{3}\.\d{3}-\d{2}\b"),
    re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"),
    re.compile(r"\b(?:sk-|AIza|ghp_|gho_|xoxb-)[A-Za-z0-9_\-]{10,}\b"),
]

ALLOWED_PUBLIC_HOSTS = {
    "api.github.com",
    "viacep.com.br",
    "brasilapi.com.br",
    "servicodados.ibge.gov.br",
    "dadosabertos.camara.leg.br",
    "en.wikipedia.org",
    "pt.wikipedia.org",
}


def sanitize_guardian(text: str) -> str:
    clean = str(text or "")
    for pat in PII_PATTERNS:
        clean = pat.sub("[REDIGIDO_GUARDIAN]", clean)
    return clean


def sha256_json(payload: Any) -> str:
    raw = json.dumps(payload, sort_keys=True, ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def ensure_api_home() -> Path:
    API_HOME.mkdir(parents=True, exist_ok=True)
    return API_HOME


def list_api_specs() -> List[Dict[str, Any]]:
    ensure_api_home()
    specs: List[Dict[str, Any]] = []
    for item in sorted(API_HOME.glob("*.api.json")):
        try:
            data = json.loads(item.read_text(encoding="utf-8"))
            specs.append({
                "file": item.name,
                "name": data.get("name", item.stem),
                "tier": int(data.get("tier", 1)),
                "sha256": sha256_json(data),
            })
        except (OSError, ValueError):
            continue
    return specs


def register_api_spec(name: str, base_url: str, endpoints: List[Dict[str, str]], tier: int = 1) -> Dict[str, Any]:
    if tier > MAX_TIER:
        raise ValueError(f"Tier {tier} bloqueado pela Regra 0800 (MAX_TIER={MAX_TIER}).")
    slug = re.sub(r"[^a-z0-9_-]+", "_", name.strip().lower()).strip("_") or "api_padrao"
    ensure_api_home()
    spec = {
        "name": slug,
        "base_url": sanitize_guardian(base_url.rstrip("/")),
        "tier": tier,
        "cost_usd": 0.0,
        "endpoints": endpoints,
        "owner": "SOUSA 2.0 SSOT",
    }
    target = API_HOME / f"{slug}.api.json"
    target.write_text(json.dumps(spec, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return {"path": str(target.relative_to(ROOT_DIR)), "sha256": sha256_json(spec), "tier": tier}


def safe_public_get(url: str, timeout: int = 8) -> Dict[str, Any]:
    parsed = urllib.request.urlparse(url)
    if parsed.scheme != "https" or parsed.hostname not in ALLOWED_PUBLIC_HOSTS:
        return {"ok": False, "error": "Host fora da lista publica permitida (SOUSA_GUARDIAN)."}
    req = urllib.request.Request(url, headers={"User-Agent": "SOUSA-2.0-Bridge/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            body = resp.read(65536).decode("utf-8", errors="replace")
            return {"ok": True, "status": resp.status, "body_preview": sanitize_guardian(body[:500])}
    except urllib.error.URLError as exc:
        return {"ok": False, "error": sanitize_guardian(str(exc.reason))}


def verify_mcp_config() -> Dict[str, Any]:
    if not MCP_CONFIG.exists():
        return {"ok": False, "error": "SOUSA_CONECTORES_MCP_CONFIG.json ausente"}
    cfg = json.loads(MCP_CONFIG.read_text(encoding="utf-8"))
    servers = cfg.get("mcpServers", {})
    has_firecrawl = "firecrawl" in servers
    has_api_anything = "api-anything" in servers
    return {
        "ok": has_firecrawl and has_api_anything,
        "firecrawl": has_firecrawl,
        "api_anything": has_api_anything,
        "max_tier": servers.get("api-anything", {}).get("env", {}).get("API_ANYTHING_MAX_TIER"),
    }


def run_selftest() -> int:
    ensure_api_home()
    mcp_status = verify_mcp_config()
    fake_key = "sk-" + "1234567890abcdef"
    redacted = sanitize_guardian(f"Contato teste@example.com CPF 123.456.789-00 {fake_key}")
    pii_ok = "[REDIGIDO_GUARDIAN]" in redacted and "123.456.789-00" not in redacted and fake_key not in redacted

    tier_blocked = False
    try:
        register_api_spec("teste_pago", "https://example.com", [], tier=2)
    except ValueError:
        tier_blocked = True

    blocked_host = safe_public_get("http://169.254.169.254/latest/meta-data/")
    ssrf_ok = blocked_host.get("ok") is False

    report = {
        "bridge": "sousa_api_anything_bridge.py",
        "regra_0800": True,
        "mcp_config": mcp_status,
        "guardian_pii_redaction": pii_ok,
        "tier_2_blocked": tier_blocked,
        "ssrf_blocked": ssrf_ok,
        "specs_count": len(list_api_specs()),
    }
    print(json.dumps(report, indent=2, ensure_ascii=False))
    all_ok = bool(mcp_status["ok"] and pii_ok and tier_blocked and ssrf_ok)
    return 0 if all_ok else 1


def main(argv: Optional[List[str]] = None) -> int:
    args = argv if argv is not None else sys.argv[1:]
    if "--selftest" in args:
        return run_selftest()
    print(json.dumps({"mcp": verify_mcp_config(), "specs": list_api_specs()}, indent=2, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

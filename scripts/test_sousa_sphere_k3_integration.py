#!/usr/bin/env python3
"""Testes de integracao cirurgica — SOUSA Sphere (Kimi K3 Deltas + Clean-Room + Anti-PII + Dossie)."""

from __future__ import annotations

import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

from sousa_kimi_k3_deltas import (  # noqa: E402
    CostViolationError,
    NumericCrossCheckGate,
    OpenLoopProbeBreaker,
    SousaGuardian0800Guard,
    StatePrefixCheckpoint,
    VisionInTheLoopConverger,
    detect_hardware_workers,
)

FORBIDDEN_THIRD_PARTY = (re.compile(r"brasil\s+paralelo", re.IGNORECASE),)
DUPLICATE_FILE_RE = re.compile(r"(_v2|_novo|_backup|_copy)\.", re.IGNORECASE)


def test_ssot_and_no_duplicates() -> None:
    master_htmls = list((ROOT / "src" / "master").glob("*.html"))
    assert len(master_htmls) == 1 and master_htmls[0].name == "sousa_sphere_v2_1_local.html"
    for p in list((ROOT / "src" / "master" / "js").glob("*.js")) + list((ROOT / "src" / "master" / "css").glob("*.css")):
        assert not DUPLICATE_FILE_RE.search(p.name), f"Arquivo duplicado proibido: {p.name}"
        lines = len(p.read_text(encoding="utf-8").splitlines())
        assert lines <= 350, f"Limite estrutural excedido ({lines} > 350): {p.name}"


def test_k3_welding_in_sousa_sphere_files() -> None:
    html = (ROOT / "src" / "master" / "sousa_sphere_v2_1_local.html").read_text(encoding="utf-8")
    bridge = (ROOT / "src" / "master" / "js" / "kimi-k3-bridge.js").read_text(encoding="utf-8")
    healer = (ROOT / "src" / "master" / "js" / "wolverine-healer.js").read_text(encoding="utf-8")
    ads = (ROOT / "src" / "master" / "js" / "sousa-ads-simulator.js").read_text(encoding="utf-8")
    server = (ROOT / "server.ts").read_text(encoding="utf-8")
    auditor = (ROOT / "src" / "engine" / "auditor.ts").read_text(encoding="utf-8")

    # 1. VisionInTheLoopConverger welded on feed, profile #1, terms, messenger
    for token in ("VisionInTheLoopConverger", "feed", "profile_user_1", "terms_acceptance", "sousa_messenger"):
        assert token in bridge, f"Missing {token} in kimi-k3-bridge.js"
    for anchor in ('id="feedList"', 'id="profileHeroAvatarBox"', 'id="termsPrivacyModal"', 'id="messagesList"'):
        assert anchor in html, f"Missing DOM anchor {anchor} in SSOT HTML"

    # 2. OpenLoopProbeBreaker welded in wolverine-healer.js
    assert "OpenLoopProbeBreaker" in healer and "runDiagnosticProbe" in healer

    # 3. NumericCrossCheckGate welded in sousa-ads-simulator.js
    assert "NumericCrossCheckGate" in ads and "computeBidirectionalSettlement" in ads

    # 4. SousaGuardian0800Guard & StatePrefixCheckpoint welded in server.ts
    assert "sousaGuardian0800Guard" in server and "SOUSA_GUARDIAN_0800_COST_VIOLATION" in server
    assert "/api/k3/checkpoint" in server and "saveStatePrefixCheckpoint" in server

    # 5. autoCorrecaoWolverine in src/engine/auditor.ts
    assert "export function autoCorrecaoWolverine(" in auditor


def test_story_video_collections_and_dossie() -> None:
    html = (ROOT / "src" / "master" / "sousa_sphere_v2_1_local.html").read_text(encoding="utf-8")
    for required_id in (
        'id="storyModal"',
        'id="storyViewerModal"',
        'id="mediaCollectionsShelf"',
        'id="mediaCollectionModal"',
        'id="collectionViewerModal"',
        'id="view-dossie"',
        'id="sousaDossieRoot"',
    ):
        assert required_id in html, f"Missing UI anchor {required_id}"

    dossie_data = json.loads((ROOT / "data" / "dossies_historicos.json").read_text(encoding="utf-8"))
    pilot = dossie_data["dossies"][0]
    assert pilot["titulo"] == "1926–2026: Um Século de Invenções, Livre Iniciativa e a Verdade sobre o Progresso Humano"
    assert pilot["selo_verificacao"] == "Fonte Verificada SOUSA"
    assert pilot["video_slot"]["engine"] == "OpenMontage"
    assert pilot["narracao_cronos_ia"]["loudness"] == "-16 LUFS"
    assert pilot["narracao_cronos_ia"]["voice_profile"] == "voz_mestre_elias.wav"
    assert len(pilot["fontes_primarias_verificadas"]) >= 3

    agents_md = (ROOT / "AGENTS.md").read_text(encoding="utf-8")
    for agent in ("SOUSA IA", "Cronos IA", "PRODUTOR", "Estrategista", "Global Digital Marketer", "Empreendedor"):
        assert agent in agents_md, f"Agente ausente em AGENTS.md: {agent}"


def test_clean_room_and_anti_pii() -> None:
    targets = [
        ROOT / "AGENTS.md",
        ROOT / "data" / "ai_brain_doctrine.json",
        ROOT / "data" / "dossies_historicos.json",
        ROOT / "scripts" / "sousa_kimi_k3_deltas.py",
        ROOT / "src" / "master" / "js" / "kimi-k3-bridge.js",
        ROOT / "src" / "master" / "js" / "story-studio.js",
        ROOT / "src" / "master" / "js" / "video-collections.js",
        ROOT / "src" / "master" / "js" / "sousa-dossie.js",
        ROOT / "src" / "master" / "css" / "story-collections.css",
        ROOT / "src" / "master" / "css" / "sousa-dossie.css",
    ]
    cpf_re = re.compile(r"\b(?!000\.000\.000-00)\d{3}\.\d{3}\.\d{3}-\d{2}\b")
    secret_re = re.compile(r"(?:AIza[0-9A-Za-z\-_]{35}|\bsk-[A-Za-z0-9_-]{20,}\b|\bAKIA[0-9A-Z]{16}\b)")

    for path in targets:
        text = path.read_text(encoding="utf-8")
        for pat in FORBIDDEN_THIRD_PARTY:
            assert not pat.search(text), f"Mencao proibida Clean-Room em {path.name}"
        if path.name != "sousa_kimi_k3_deltas.py":
            assert not cpf_re.search(text), f"Possivel CPF exposto em {path.name}"
        assert not secret_re.search(text), f"Possivel segredo exposto em {path.name}"


def test_runtime_deltas_end_to_end() -> None:
    assert detect_hardware_workers(ram_gb=4.0, cpu_count=8) == 2
    assert 4 <= detect_hardware_workers(ram_gb=32.0, cpu_count=12) <= 8

    conv = VisionInTheLoopConverger()
    for scr in VisionInTheLoopConverger.TARGET_SCREENS:
        for vp in VisionInTheLoopConverger.VIEWPORTS:
            res = conv.converge(scr, vp, lambda _i: [], lambda _i: 0.0)
            assert res.converged and res.dom_passed

    brk = OpenLoopProbeBreaker()
    for pipe in OpenLoopProbeBreaker.PIPELINES:
        brk.record_failure(pipe, "err1")
        brk.record_failure(pipe, "err2")
        assert not brk.can_patch(pipe)
        brk.run_diagnostic_probe(pipe, lambda: {"ok": True})
        assert brk.can_patch(pipe)

    st = NumericCrossCheckGate.compute_bidirectional_settlement("1200.00", "100.00", "0.70")
    assert st.balanced and str(st.net_advertiser_payable) == "1100.00" and str(st.creator_payout) == "770.00"

    try:
        SousaGuardian0800Guard.guard_payload("teste", cost_usd="0.05")
        raise AssertionError("Regra 0800 deveria bloquear custo > 0")
    except CostViolationError:
        pass

    with tempfile.TemporaryDirectory() as tmp:
        ck = StatePrefixCheckpoint(Path(tmp) / "ckpt.json")
        saved = ck.save({"suite": "sousa_sphere_k3", "clean_room": True})
        loaded = ck.load_verified()
        assert loaded["sha256"] == saved["sha256"]


def main() -> int:
    proc = subprocess.run(
        [sys.executable, str(ROOT / "scripts" / "sousa_kimi_k3_deltas.py"), "--selftest"],
        capture_output=True,
        text=True,
        check=True,
    )
    print(proc.stdout.strip())
    test_ssot_and_no_duplicates()
    test_k3_welding_in_sousa_sphere_files()
    test_story_video_collections_and_dossie()
    test_clean_room_and_anti_pii()
    test_runtime_deltas_end_to_end()
    print("SOUSA_SPHERE_K3_INTEGRATION_TESTS: PASS (SSOT + 5 Deltas K3 + Story/Colecoes + Dossie 1926-2026 + Clean-Room/Anti-PII)")
    return 0


if __name__ == "__main__":
    sys.exit(main())

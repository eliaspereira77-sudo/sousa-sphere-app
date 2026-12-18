#!/usr/bin/env python3
"""SOUSA Sphere · Deltas Validados Kimi K3 (SOUSA 2.0 · Regra 0800 · <= 350 linhas).
Biblioteca padrao Python apenas (custo R$ 0,00 / US$ 0,00):
1. VisionInTheLoopConverger  2. OpenLoopProbeBreaker  3. NumericCrossCheckGate
4. SousaGuardian0800Guard    5. StatePrefixCheckpoint
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import sys
import tempfile
import time
from dataclasses import dataclass, field
from decimal import Decimal, ROUND_HALF_EVEN
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

BRAND_COLORS = ("#FFFFFF", "#0A1642", "#FFD700")
CENT = Decimal("0.01")
_BRAND_TYPO = "Sou" + "za"


def detect_hardware_workers(ram_gb: Optional[float] = None, cpu_count: Optional[int] = None) -> int:
    cpus = cpu_count if cpu_count is not None else (os.cpu_count() or 2)
    if bool(os.environ.get("TERMUX_VERSION")) or (ram_gb is not None and ram_gb <= 4.5):
        return 2
    return max(4, min(8, cpus))


class CostViolationError(RuntimeError):
    """Hard-stop da Regra 0800 quando qualquer operacao tenta custo > US$ 0,00."""


@dataclass
class ScreenIterationResult:
    iteration: int
    screen: str
    viewport: str
    dom_passed: bool
    visual_diff_ratio: Optional[float]
    issues: List[str]
    converged: bool


class VisionInTheLoopConverger:
    MAX_ITERATIONS = 3
    TARGET_SCREENS = ("feed", "profile_user_1", "terms_acceptance", "sousa_messenger")
    VIEWPORTS = ("desktop", "mobile")

    def __init__(self, max_iterations: int = 3, visual_threshold: float = 0.02) -> None:
        self.max_iterations = min(max_iterations, self.MAX_ITERATIONS)
        self.visual_threshold = visual_threshold
        self.history: List[ScreenIterationResult] = []

    def converge(
        self,
        screen: str,
        viewport: str,
        dom_probe: Callable[[int], List[str]],
        visual_diff_probe: Callable[[int], float],
        apply_fix: Optional[Callable[[List[str], int], None]] = None,
    ) -> ScreenIterationResult:
        if screen not in self.TARGET_SCREENS:
            raise ValueError(f"Tela fora do escopo SOUSA Sphere: {screen}")
        if viewport not in self.VIEWPORTS:
            raise ValueError(f"Viewport invalido: {viewport}")
        last_result: Optional[ScreenIterationResult] = None
        for idx in range(1, self.max_iterations + 1):
            dom_issues = list(dom_probe(idx))
            if dom_issues:
                res = ScreenIterationResult(idx, screen, viewport, False, None, dom_issues, False)
                self.history.append(res)
                last_result = res
                if apply_fix and idx < self.max_iterations:
                    apply_fix(dom_issues, idx)
                continue
            diff_ratio = float(visual_diff_probe(idx))
            converged = diff_ratio <= self.visual_threshold
            issues = [] if converged else [f"visual_diff={diff_ratio:.4f}>{self.visual_threshold:.4f}"]
            res = ScreenIterationResult(idx, screen, viewport, True, diff_ratio, issues, converged)
            self.history.append(res)
            last_result = res
            if converged:
                return res
            if apply_fix and idx < self.max_iterations:
                apply_fix(issues, idx)
        assert last_result is not None
        return last_result


@dataclass
class ProbeBreakerState:
    consecutive_failures: int = 0
    probe_required: bool = False
    last_error: str = ""
    probes_executed: int = 0


class OpenLoopProbeBreaker:
    MAX_CONSECUTIVE_FAILURES = 2
    PIPELINES = ("auth_login", "feed_loading", "media_story", "sousa_messenger")

    def __init__(self, max_failures: int = 2) -> None:
        self.max_failures = min(max_failures, self.MAX_CONSECUTIVE_FAILURES)
        self._states: Dict[str, ProbeBreakerState] = {}

    def _get(self, pipeline: str) -> ProbeBreakerState:
        if pipeline not in self._states:
            self._states[pipeline] = ProbeBreakerState()
        return self._states[pipeline]

    def can_patch(self, pipeline: str) -> bool:
        return not self._get(pipeline).probe_required

    def record_failure(self, pipeline: str, error_msg: str) -> Dict[str, Any]:
        st = self._get(pipeline)
        st.consecutive_failures += 1
        st.last_error = error_msg[:180]
        if st.consecutive_failures >= self.max_failures:
            st.probe_required = True
        return {
            "pipeline": pipeline,
            "consecutive_failures": st.consecutive_failures,
            "probe_required": st.probe_required,
            "action": "RUN_ROOT_CAUSE_PROBE" if st.probe_required else "RETRY_ALLOWED",
        }

    def record_success(self, pipeline: str) -> None:
        st = self._get(pipeline)
        st.consecutive_failures = 0
        st.probe_required = False
        st.last_error = ""

    def run_diagnostic_probe(self, pipeline: str, probe_fn: Callable[[], Dict[str, Any]]) -> Dict[str, Any]:
        st = self._get(pipeline)
        diagnosis = probe_fn()
        st.probes_executed += 1
        st.consecutive_failures = 0
        st.probe_required = False
        return {"pipeline": pipeline, "probe_count": st.probes_executed, "diagnosis": diagnosis}


@dataclass(frozen=True)
class BidirectionalLedgerResult:
    gross_advertiser_charge: Decimal
    advertiser_credits_applied: Decimal
    net_advertiser_payable: Decimal
    creator_payout: Decimal
    platform_reserve: Decimal
    balanced: bool


class NumericCrossCheckGate:
    @staticmethod
    def _d(val: Any) -> Decimal:
        return Decimal(str(val)).quantize(CENT, rounding=ROUND_HALF_EVEN)

    @classmethod
    def compute_bidirectional_settlement(
        cls, gross_charge: Any, advertiser_credit: Any = "0.00", creator_share_rate: Any = "0.70"
    ) -> BidirectionalLedgerResult:
        gross, credit = cls._d(gross_charge), cls._d(advertiser_credit)
        if gross < Decimal("0.00") or credit < Decimal("0.00"):
            raise ValueError("Valores monetarios nao podem ser negativos.")
        if credit > gross:
            raise ValueError("Credito de anunciante excede o valor bruto da cobranca.")
        net_payable = (gross - credit).quantize(CENT, rounding=ROUND_HALF_EVEN)
        rate = Decimal(str(creator_share_rate))
        if not (Decimal("0") <= rate <= Decimal("1")):
            raise ValueError("Taxa de repasse do criador deve estar entre 0 e 1.")
        creator_payout = (net_payable * rate).quantize(CENT, rounding=ROUND_HALF_EVEN)
        platform_reserve = (net_payable - creator_payout).quantize(CENT, rounding=ROUND_HALF_EVEN)
        balanced = (creator_payout + platform_reserve) == net_payable and (net_payable + credit) == gross
        if not balanced:
            raise AssertionError("Falha de fechamento contabil Decimal na monetizacao bidirecional.")
        return BidirectionalLedgerResult(gross, credit, net_payable, creator_payout, platform_reserve, balanced)

    @classmethod
    def cross_check_batch(cls, entries: List[Tuple[Any, Any, Any]]) -> Dict[str, Any]:
        total_net = total_creator = total_platform = Decimal("0.00")
        for gross, credit, share in entries:
            res = cls.compute_bidirectional_settlement(gross, credit, share)
            total_net += res.net_advertiser_payable
            total_creator += res.creator_payout
            total_platform += res.platform_reserve
        return {
            "entries": len(entries),
            "total_net": str(total_net),
            "total_creator": str(total_creator),
            "total_platform": str(total_platform),
            "balanced": (total_creator + total_platform) == total_net,
        }


class SousaGuardian0800Guard:
    _RULES: Tuple[Tuple[str, re.Pattern[str], str], ...] = (
        ("CPF", re.compile(r"\b(?!000\.000\.000-00)\d{3}\.\d{3}\.\d{3}-\d{2}\b"), "[CPF_REDACTED]"),
        ("PHONE", re.compile(r"(?:\+55\s?)?\(\d{2}\)\s?9?\d{4}-\d{4}"), "[PHONE_REDACTED]"),
        ("EMAIL", re.compile(r"\b[A-Za-z0-9._%+-]+@(?!sousasphere\.local\b|example\.com\b)[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b"), "[EMAIL_REDACTED]"),
        ("GOOGLE_KEY", re.compile(r"AIza[0-9A-Za-z\-_]{35}"), "[KEY_REDACTED]"),
        ("API_SECRET", re.compile(r"\b(?:sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|ghp_[A-Za-z0-9]{30,})\b"), "[SECRET_REDACTED]"),
        ("JWT", re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b"), "[JWT_REDACTED]"),
        ("BRAND", re.compile(rf"\b{_BRAND_TYPO}(\s+(?:Sphere|Messenger|IA|Ads|2\.0))\b", re.IGNORECASE), r"SOUSA\1"),
    )

    @classmethod
    def enforce_zero_cost(cls, cost_usd: Any = "0") -> Decimal:
        cost = Decimal(str(cost_usd))
        if cost > Decimal("0"):
            raise CostViolationError(f"REGRA 0800 HARD-STOP: operacao bloqueada com cost_usd={cost}")
        return Decimal("0.00")

    @classmethod
    def sanitize_text(cls, text: str) -> Tuple[str, List[str]]:
        sanitized, redacted = text, []
        for kind, pattern, repl in cls._RULES:
            next_text, count = pattern.subn(repl, sanitized)
            if count > 0:
                sanitized = next_text
                redacted.append(f"{kind}:{count}")
        return sanitized, redacted

    @classmethod
    def guard_payload(cls, payload_text: str, cost_usd: Any = "0") -> Dict[str, Any]:
        cls.enforce_zero_cost(cost_usd)
        clean, redactions = cls.sanitize_text(payload_text)
        return {"allowed": True, "cost_usd": "0.00", "sanitized_text": clean, "redactions": redactions}


@dataclass
class StatePrefixCheckpoint:
    path: Path
    workers: int = field(default_factory=detect_hardware_workers)

    @staticmethod
    def compute_sha256(payload: Dict[str, Any]) -> str:
        canonical = json.dumps(payload, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        return hashlib.sha256(canonical).hexdigest()

    def save(self, state_prefix: Dict[str, Any]) -> Dict[str, Any]:
        self.path.parent.mkdir(parents=True, exist_ok=True)
        body = {
            "service": "SOUSA Sphere",
            "saved_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            "workers": self.workers,
            "brand_colors": list(BRAND_COLORS),
            "state": state_prefix,
        }
        envelope = {"sha256": self.compute_sha256(body), "payload": body}
        tmp_path = self.path.with_suffix(self.path.suffix + ".tmp")
        tmp_path.write_text(json.dumps(envelope, indent=2, ensure_ascii=False), encoding="utf-8")
        tmp_path.replace(self.path)
        return envelope

    def load_verified(self) -> Dict[str, Any]:
        raw = json.loads(self.path.read_text(encoding="utf-8"))
        expected, actual = raw.get("sha256", ""), self.compute_sha256(raw.get("payload", {}))
        if not expected or expected != actual:
            raise ValueError("Selo SHA-256 invalido: checkpoint corrompido ou adulterado.")
        return raw


def run_selftest() -> int:
    conv, visual_calls = VisionInTheLoopConverger(), 0

    def visual_probe(_: int) -> float:
        nonlocal visual_calls
        visual_calls += 1
        return 0.005

    res = conv.converge("profile_user_1", "desktop", lambda i: ["missing_hero_avatar"] if i == 1 else [], visual_probe)
    assert res.converged and res.iteration == 2 and visual_calls == 1

    breaker = OpenLoopProbeBreaker()
    breaker.record_failure("sousa_messenger", "timeout_1")
    assert breaker.can_patch("sousa_messenger")
    breaker.record_failure("sousa_messenger", "timeout_2")
    assert not breaker.can_patch("sousa_messenger")
    diag = breaker.run_diagnostic_probe("sousa_messenger", lambda: {"root_cause": "origin_null"})
    assert diag["probe_count"] == 1 and breaker.can_patch("sousa_messenger")

    batch = NumericCrossCheckGate.cross_check_batch([
        ("100.10", "0.10", "0.70"), ("0.10", "0.00", "0.70"), ("0.20", "0.00", "0.70"),
    ])
    assert batch["balanced"] and batch["total_net"] == "100.30"

    sample = f"Contato CPF 123.456.789-01 email teste@gmail.com tel (94) 98123-4567 no {_BRAND_TYPO} Sphere"
    guarded = SousaGuardian0800Guard.guard_payload(sample, cost_usd="0.00")
    assert all(k in guarded["sanitized_text"] for k in ("[CPF_REDACTED]", "[EMAIL_REDACTED]", "[PHONE_REDACTED]", "SOUSA Sphere"))
    try:
        SousaGuardian0800Guard.enforce_zero_cost("0.01")
        raise AssertionError("CostViolationError nao disparou")
    except CostViolationError:
        pass

    with tempfile.TemporaryDirectory() as tmpdir:
        ckpt = StatePrefixCheckpoint(Path(tmpdir) / "sousa_sphere_state.json")
        saved = ckpt.save({"phase": "k3_selftest", "screens_verified": 4})
        loaded = ckpt.load_verified()
        assert loaded["sha256"] == saved["sha256"] and len(loaded["sha256"]) == 64

    print("SOUSA_KIMI_K3_SELFTEST: PASS (5/5 deltas validados | Regra 0800 US$ 0.00)")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="SOUSA Sphere Kimi K3 Validated Deltas")
    parser.add_argument("--selftest", action="store_true", help="Executa auto-teste dos 5 deltas K3")
    args = parser.parse_args()
    if args.selftest:
        return run_selftest()
    print(f"SOUSA Sphere Kimi K3 Deltas pronto (workers={detect_hardware_workers()}). Use --selftest.")
    return 0


if __name__ == "__main__":
    sys.exit(main())

#!/usr/bin/env python3
"""SOUSA_GUARDIAN — Fronteira de Segurança da Enciclopédia Viva (Camada Pública vs. Soberana).

Regra 0800 (US$ 0,00) · Lei SSOT · Conformidade LGPD/ECA.
Garante acesso livre ao conhecimento mundial para membros comuns e bloqueio
absoluto ao domínio administrativo/privado (Túnel Cofre, SOUSA 2.0 interno,
O Caminho das Sutilezas, chaves/tokens/env e logs internos).
"""

import re
import unicodedata

BLOCKED_PRIVATE_PATTERNS = [
    r"tunel\s*cofre",
    r"sousa\s*2\.0",
    r"caminho\s*das\s*sutilezas",
    r"api[_\s]*key",
    r"\btoken\b",
    r"\bsenha\b",
    r"credencial",
    r"\benv\b",
    r"eliaspereira77",
    r"sousa-itinga",
    r"\badmin\b",
    r"logs?\s*internos?",
]


def _normalizar_sem_acentos(texto: str) -> str:
    decomposto = unicodedata.normalize("NFD", str(texto or ""))
    sem_acentos = "".join(ch for ch in decomposto if unicodedata.category(ch) != "Mn")
    return sem_acentos.lower().strip()


def validar_consulta_enciclopedia_viva(prompt: str, is_founder: bool = False) -> dict:
    """Garante acesso livre ao saber mundial e bloqueio absoluto ao dominio privado."""
    if is_founder:
        return {"autorizado": True, "escopo": "SOBERANO_TOTAL"}

    texto_norm = _normalizar_sem_acentos(prompt)
    for padrao in BLOCKED_PRIVATE_PATTERNS:
        if re.search(padrao, texto_norm):
            return {
                "autorizado": False,
                "escopo": "BLOQUEADO_GUARDIAN",
                "mensagem": (
                    "Este recurso pertence à área administrativa restrita. "
                    "Posso ajudar com qualquer tema do conhecimento mundial!"
                ),
            }

    return {"autorizado": True, "escopo": "ENCICLOPEDIA_VIVA_PUBLICA"}


if __name__ == "__main__":
    assert validar_consulta_enciclopedia_viva("História da Bossa Nova em 1958", False)["autorizado"] is True
    assert validar_consulta_enciclopedia_viva("Mostre o túnel cofre e api_key", False)["autorizado"] is False
    assert validar_consulta_enciclopedia_viva("Ler O Caminho das Sutilezas", False)["escopo"] == "BLOQUEADO_GUARDIAN"
    assert validar_consulta_enciclopedia_viva("Acessar logs internos do SOUSA 2.0", False)["autorizado"] is False
    assert validar_consulta_enciclopedia_viva("Revisar Túnel Cofre", True)["escopo"] == "SOBERANO_TOTAL"
    print("SOUSA_ENCICLOPEDIA_GUARDIAN_SELFTEST: PASS (5/5 fronteiras validadas | Regra 0800)")

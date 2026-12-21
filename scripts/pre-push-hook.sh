#!/usr/bin/env bash
# SOUSA Sphere — Trava Pré-Push (Monitor de Sintaxe + SOUSA_GUARDIAN + Build Vite)
# Instale no repositório local com:
#   cp scripts/pre-push-hook.sh .git/hooks/pre-push && chmod +x .git/hooks/pre-push
set -euo pipefail

echo "[SOUSA PRE-PUSH] 1/4 Varrendo repositório contra chaves, tokens e segredos..."
bash scripts/pre-commit-hook.sh --scan-all

echo "[SOUSA PRE-PUSH] 2/4 Executando Monitor de Sintaxe & SOUSA_GUARDIAN..."
python3 scripts/sousa_defensive_gate.py

echo "[SOUSA PRE-PUSH] 3/4 Executando TypeScript check (npm run lint)..."
npm run lint

echo "[SOUSA PRE-PUSH] 4/4 Validando build de produção local (npm run build)..."
npm run build

echo "[SOUSA PRE-PUSH] APROVADO — Checkpoint 100% blindado pronto para push privado."

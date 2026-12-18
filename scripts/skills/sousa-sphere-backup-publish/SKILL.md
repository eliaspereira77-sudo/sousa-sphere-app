---
name: sousa-sphere-backup-publish
description: Rotina reutilizável de trava limpa, backup datado (.zip + SHA-256) para Google Drive via rclone e publicação oficial no GitHub para a plataforma SOUSA Sphere.
---

# Skill: Backup e Publicação Oficial — SOUSA Sphere

Esta skill define o procedimento padrão, seguro e reutilizável para backup no Google Drive e publicação do repositório `sousa-sphere` no GitHub, respeitando a **Regra 0800** e a blindagem **SOUSA_GUARDIAN**.

## Pré-requisitos do Ambiente Local
- Pasta local `SOUSA_2.0_PRODUCAO/sousa-sphere` com repositório Git inicializado e credenciais válidas para `https://github.com/eliaspereira77-sudo/sousa-sphere.git`.
- `rclone` configurado com o remote `SOUSA_DRIVE` apontando para o Google Drive oficial.
- `python3`, `git` e (`zip` ou módulo `zipfile` do Python + `sha256sum`/`shasum`).

## Script Reutilizável
O script executável oficial está salvo em:
- `scripts/backup_e_publicar_sousa_sphere.sh`

### Execução Padrão
Na pasta raiz contendo `SOUSA_2.0_PRODUCAO` (ou dentro de `sousa-sphere`):

```bash
bash scripts/backup_e_publicar_sousa_sphere.sh
```

### Opções Disponíveis
- `--prod-dir <caminho>`: define a pasta `SOUSA_2.0_PRODUCAO`.
- `--repo-dir <caminho>`: define diretamente a pasta `sousa-sphere`.
- `--out-dir <caminho>`: diretório local onde o `.zip` e o `.sha256` temporários serão gravados.
- `--remote <remote>`: destino rclone (padrão: `SOUSA_DRIVE:SOUSA_2.0_BACKUPS/SOUSA_SPHERE`).
- `--github-url <url>`: repositório remoto GitHub (padrão: `https://github.com/eliaspereira77-sudo/sousa-sphere.git`).
- `--branch <branch>`: branch de publicação (padrão: `main`).
- `--message "<msg>"`: mensagem de commit (padrão: `"chore(sousa-sphere): backup e publicacao oficial"`).
- `--no-force`: executa `git push -u origin main` sem `--force`.
- `--skip-gates`: pula o gate `sousa_defensive_gate.py`.
- `--dry-run`: simula todos os passos sem alterar arquivos ou enviar dados.

## Etapas Executadas Automaticamente
1. **Remoção de Travas:** Remove `.git/index.lock` em `SOUSA_2.0_PRODUCAO` e `sousa-sphere`.
2. **Validação SOUSA_GUARDIAN:** Executa `python3 scripts/sousa_defensive_gate.py --write-manifest` para garantir zero segredos, zero PII e integridade SSOT (`<= 350` linhas por módulo).
3. **Compactação Segura & Hash:** Gera `sousa-sphere_backup_YYYYMMDD_HHMMSS.zip` excluindo `node_modules/`, `.git/`, `dist/` e arquivos `.env*` privados (preservando `.env.example`), e calcula o `SHA-256`.
4. **Envio ao Google Drive:** Copia o `.zip` e o `.sha256` para `SOUSA_DRIVE:SOUSA_2.0_BACKUPS/SOUSA_SPHERE` via `rclone copy`.
5. **Publicação GitHub:** Executa `git add -A`, `git commit` (quando houver mudanças) e `git push -u origin main --force`.

## Critério de Confirmação
Ao concluir no ambiente local, o script imprime no terminal o bloco final com:
- `SHA256_DRIVE` (hash SHA-256 exato do backup enviado ao Google Drive)
- `GITHUB_PUSH` (status confirmado do push na branch `main`)

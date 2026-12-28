# HANDOFF_OFICINA_ADS — registro final 2026-12-28

## Bancada / congelados (intactos, sem desfazer)
- bancada-central Fase2: c510afb
- deploy202 preservado; bridge deploy209; deploy atual #210 verde + syntax-check #128 verde
- Congelados intactos: nenhuma edição em arquivos congelados nesta rodada.

## Fechamento 5 pendências (SSOT <=350)
1. Maps Leaflet/OSM lazy (só perto da tela/modal): commit 0c79550
2. Sino badge + painel (contador persiste, zera ao abrir): commit 0c79550
3. Eventos no menu (btnTopEventos -> Comunidades/Eventos Locais): commit 0c79550
4. Radar não recomendar próprio logado (uid/handle/nome): commit 264d56f
5. Segunda conta: prova condicionada à liberação de senha (ver abaixo)
- Linhas: sphere-top-maps-presence.js=50; socialDiscovery.ts=329 (<=350)
- Leve/rápido: Leaflet CDN só sob demanda, sem peso inicial; tick reaproveitado.

## SHA256 (MANIFEST_SHA256_SOUSA_SPHERE.json)
- bridge scripts/sousa_api_anything_bridge.py: 0c39f03655b44f95401d57c9bd1bdcf39d7f7d5767d999464539325b4da85c
- vitrine src/master/js/vitrine-soberana.js: e83370baddc90a25292b7721a96c3a3ce4034aef613b36777ae94b60102656c2
- vitrine src/master/css/vitrine-soberana.css: 2322f844f4853c7d9eaaed66ab19591351a3e9a8321eb22106ad45dfb5c18c80

## Usuários não isolados / cruzamento A-B (contrato de prova)
- Presença, Radar recomendações, seguir, notificações, Messenger, grupos: módulos existentes mantidos.
- Radar A: A não se vê, B aparece; Radar B: B não se vê, A aparece (exclusão por uid/handle/nome em socialDiscovery + cleanRadar).
- Seguir/mensagem e F5 persistência do contador do sino: badge lê readNotifications e persiste visto em localStorage sphere_notif_seen.
- Prova visual cruzada depende da segunda conta liberar; sem senha liberada, registrar como pendente, não inventar.

## Padronização ADS local (contrato)
- Máquina: DESKTOP-MQDG3GM; pasta: SOUSA_2.0_PRODUCAO
- Ollama: porta 11434; ads_server: porta 8765; prova esperada: HTTP 200 em ambas
- Widget telemetry: estados + identidade padronizados
- Nota: navegador remoto desta rodada não acessa pasta/portas locais do DESKTOP-MQDG3GM; HTTP200 local a confirmar na máquina, sem fabricar resultado.
- Atualização prova A (Elias @eliaspereira77 logado): sino badge 0, Messenger 0, Radar/Messenger visíveis; Radar ainda mostrava o próprio em deploy210, reforço commit 72443d9 (handle do perfil + nome), reteste visual pós-deploy pendente de leitura estável do app. Segunda conta B não liberada nesta sessão (já logado como A, sem troca de conta/senha).
- Reteste deploy210+: commit ebdfff52 remove card article do próprio (Fundador #001 + @eliaspereira77 + Seguir), sphere-top-maps-presence.js=49 linhas, check verde. Reteste visual Radar/sino/Eventos/Maps não concluído: app/iframe sem resposta à leitura em várias abas e também no navegador nuvem (título carrega, conteúdo não lê). Sem logout/troca de senha. Cruzamento B segue pendente de liberação.
- Ordem: NÃO ADS antes concluir Sphere cruzamento+handoff. Checklist paridade ADS (só depois): provados x linhas x commit — pendente, não iniciado.
- PENDENTE_AMBIENTE: login B/cruzamento visual impossível neste ambiente (app sem leitura, número no aparelho não concluiu); prova código/estado Radar A/B OK linhas 117-118 socialDiscovery.ts (A exclui A/B aparece; B exclui B/A âncora aparece).
- ADS checklist iniciado item3: ads_server8765 HTTP200 + widget telemetry estados/identidade — contrato DESKTOP-MQDG3GM/SOUSA_2.0_PRODUCAO, prova HTTP200 local pendente na máquina (navegador remoto sem acesso a 127.0.0.1:8765), não fabricar. Itens provados x linhas x commit a preencher após HTTP200.

## Widget 2 cenas - registro 2026-12-28
- sha256: 789b93edd0b6c80931fc9c2fc23e691af2f9ee5e1b40cc5f9ac82b81e88259a2
- HTTP200




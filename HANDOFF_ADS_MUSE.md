# HANDOFF_ADS_MUSE.md — Ponte de continuidade SOUSA Ads (Muse)

> Documento de passagem na raiz do repositório. Ele **não substitui** o SSOT anterior, **não reescreve código** e **não constitui prova visual** de nenhuma tela. Sua função é apontar, em um só lugar, onde a verdade já mora e quais coleções reais alimentam métricas/anúncios, para a próxima sessão continuar sem inventar dado nem duplicar módulo.

- **Repositório:** `eliaspereira77-sudo/sousa-sphere-app` (branch `main`)
- **Projeto:** SOUSA Sphere + Sousa Messenger
- **Fundador:** Elias Pereira de Sousa (Usuário #001)
- **Estado herdado do SSOT:** `STANDBY_LOCAL_0800` — deploy externo bloqueado sem ordem direta do fundador; Regra 0800 (US$ 0,00).

## 1. Ponte para o SSOT anterior (ler antes de agir)

Em caso de divergência entre este handoff e os documentos abaixo, prevalece o SSOT anterior até atualização expressa do fundador. Não criar cópias `_v2`, `_novo` ou `_backup`; edição estritamente *in-place*, `MAX_LINES <= 350` por módulo.

| Arquivo (raiz) | Papel canônico |
| --- | --- |
| `MASTER.md` | Índice canônico SSOT: governança, módulos ativos, links permanentes, auditoria e trava de deploy. |
| `DIRETRIZ_SSOT_SOUSA_SPHERE.json` | Contrato estruturado legível por máquina (status Standby Local 0800, paleta `#FFFFFF` / `#0A1642` / `#FFD700`, tag `ELIASPEREIRADESOUSA`, teto `MAX_LINES: 350`, mapa de módulos, incluindo os de Ads). |
| `CARTA_ARQUITETURAL_SOUSA_SPHERE.md` | Carta Arquitetural Soberana: Matriz REA, 5 Pilares de Excelência, paleta oficial e regras jurídicas. |
| `AGENTS.md` | Doutrina editorial SOUSA 2.0, Quote-Verification Gate e matriz de agentes. |
| `MANIFEST_SHA256_SOUSA_SPHERE.json` | Manifesto de hashes dos módulos (conferir antes/depois de qualquer edição futura). |
| `firestore.rules` + `firestore.rules.test.ts` | Regras de segurança do Firestore e seus testes — fonte de verdade de permissão das coleções da seção 3. |
| `firebase-blueprint.json` + `security_spec.md` | Blueprint e especificação de segurança do Firebase. |

Ordem de leitura sugerida para retomar Ads: `MASTER.md` → `DIRETRIZ_SSOT_SOUSA_SPHERE.json` → este handoff → `firestore.rules` → módulos da seção 2.

## 2. SOUSA Ads — onde já está (não reescrever)

Superfícies e motores já existentes no repositório; qualquer evolução futura deve ser cirúrgica e *in-place* nestes arquivos, nunca uma reescrita paralela:

- **Visual:** `src/master/css/sousa-ads.css` (Central Executiva SOUSA Sphere Ads & Patrocinadores), `src/master/css/marketplace-ads.css` (Classificados).
- **Cliente:** `src/master/js/sousa-ads-simulator.js`, `src/master/js/sousa-ads-boost.js`, `src/master/js/anunciante-metricas.js`, `src/master/js/marketplace-classificados.js`, `src/master/js/metrics_hub.js` (métricas sociais reais — ver seção 3).
- **Servidor:** `server/sousaAdsPix.ts` e `server/sousaAdsWebhook.ts` (gateway Mercado Pago Pix; plano de referência no `MASTER.md`: R$ 6,00/dia), `src/lib/sousaAdsStore.ts` (store Firestore de Ads).
- **Rotas/vistas já mapeadas:** vista `sousa-ads`; `/anuncios/impulsionar` (seletor `#btn-impulsionar-pix`) e `/anuncios/metricas` (seletor `#painel-metricas-anunciante`) — ver `data/sousa_sphere_guia_rotas.json`.
- **Endpoints já expostos:** `GET /api/sousa-ads/stream` (SSE, evento `boost-approved`), `GET /api/sousa-ads/status/:intentId`, `POST /api/sousa-ads/pix-intent`, `POST /api/sousa-ads/config`.

> Este handoff não altera nenhum desses arquivos, não valida Pix/webhook em produção e não anexa captura de tela: **sem prova visual** nesta entrega.

## 3. Coleções Firestore (fonte real de métricas)

Regra herdada de `src/master/js/metrics_hub.js`: métrica só vem de dado real do host — **sem dado do host, não inventa** (exibir ausência, nunca número fabricado). Permissões exatas: sempre conferir `firestore.rules` antes de ler/escrever; este resumo não substitui as regras.

### 3.1 `public_profiles`

- Coleção de topo com os perfis públicos; é a base do **total de perfis** exibido nas métricas (`metrics_hub.js`).
- Consumidores conhecidos: `src/lib/followStore.ts`, `src/lib/socialDiscovery.ts`, `src/master/js/metrics_hub.js`; citada também em `scripts/cleanup_firestore_virtual_data.mjs`.
- Uso em Ads: denominador/alcance potencial só a partir da contagem real de documentos; perfil sem documento aqui não entra em métrica.

### 3.2 `users/{uid}/socialConnections`

- Subcoleção por usuário com as relações sociais; campo de relação conhecido: `relation` ∈ {`follower`, `following`} (contagens de seguidores/seguindo em `metrics_hub.js`).
- Consumidores conhecidos: `src/lib/followStore.ts` (escrita/leitura da relação), `src/master/js/metrics_hub.js` (agregação).
- Uso em Ads: audiência/segmentação por grafo social somente com relações reais gravadas; relação ausente ≠ zero inventado para o anunciante — reportar como sem dado.

### 3.3 `users/{uid}/notifications`

- Subcoleção por usuário com as notificações; campo conhecido: `read` (base de total e não lidas em `metrics_hub.js`).
- Tipos conhecidos: `follow` e `unfollow`, com `actorUid`; IDs determinísticos `follow_<actorUid>` e `unfollow_<actorUid>` escritos em `src/lib/followStore.ts` (`subscribeFollowNotifications`, `markFollowNotificationsRead`).
- Leitura ampla de interações (sininho/banner): `subscribeNotifications` / `markNotificationsRead` em `src/lib/socialDiscovery.ts`; ponte para a vitrine em `src/lib/socialGraph.ts` (`notifications-request` / `notifications-result`).
- Regra correspondente em `firestore.rules`: `match /notifications/{notifId}` dentro do documento do usuário (leitura restrita ao dono autenticado — confirmar o texto vigente nas regras antes de qualquer mudança).
- Uso em Ads: notificação de campanha só deve nascer de evento real gravado nesta subcoleção; não criar notificação sintética para inflar engajamento.

## 4. Guardrails para a próxima sessão (Muse)

1. Ler a seção 1 antes de tocar em Ads; se algo aqui divergir do SSOT anterior, seguir o SSOT e registrar a divergência neste arquivo.
2. Não reescrever código existente nem criar módulo paralelo de Ads/métricas; correções cirúrgicas *in-place*, respeitando `MAX_LINES <= 350`.
3. Não inventar métrica: `public_profiles`, `users/{uid}/socialConnections` e `users/{uid}/notifications` são a fonte; sem dado real, mostrar ausência.
4. Não fazer deploy externo nem cobrar Pix real: vigora `STANDBY_LOCAL_0800` até ordem direta do fundador.
5. Antes de marco local, rodar as auditorias listadas no `MASTER.md` (seção 4) e conferir `MANIFEST_SHA256_SOUSA_SPHERE.json`.
6. Prova visual, quando exigida em tarefa futura, deve ser produzida e anexada naquela tarefa — este handoff, sozinho, não prova tela nenhuma.

## 5. Estado desta entrega

- Criado apenas este arquivo (`HANDOFF_ADS_MUSE.md`) na raiz, como ponte para o SSOT anterior.
- Nenhum código foi reescrito, nenhuma regra do Firestore foi alterada e nenhuma coleção foi criada/migrada nesta entrega.
- Sem prova visual anexada, por desenho do escopo.

## 6. Confirmação `firestore.rules` — gravações do autenticado (commit `172cc2b`)

Verificado contra `firestore.rules` e o payload atual de `src/lib/followStore.ts`. Correção pontual aplicada somente onde faltava, sem reescrever código e sem prova visual:

| Gravação | Estado |
| --- | --- |
| `users/{targetUid}/socialConnections/follower_${uid}` | Já permitido (`allow create, update` com `connId == 'follower_' + request.auth.uid`, `ownerId == userId`, `relation == 'follower'`, `targetId == request.auth.uid`). Ajuste: `updatedAt` virou opcional, pois um caminho do `followStore.ts` não o envia e a regra o exigia. |
| `users/{targetUid}/notifications/follow_${uid}` | Já permitido (`allow create, update` com ID casando `follow_<auth.uid>`, `actorUid == request.auth.uid`, `read == false`, `targetId == userId`; payload precisa trazer `actorName`, `actorHandle`, `actorPhoto` e `createdAt`, como o cliente já faz). Sem alteração. |
| `followersCount` em `public_profiles/{targetUid}` | **Faltava**: só o dono podia atualizar o perfil. Adicionado `allow update` para outro autenticado restrito a diff somente em `followersCount`/`updatedAt`, inteiro `>= 0`, delta exatamente `+1` ou `-1` (ausente = 0); nenhum outro campo do perfil alvo pode mudar. Vale para documento existente (update); criar perfil de terceiro continua negado. |

Nota: a frase da seção 5 sobre não alterar regra fica superada por esta seção — a única alteração de regra foi a correção acima, no commit `172cc2b`.


## Recibo — Módulo 2 `recommendations_hub.js` (2026-12-27)

- **Commit do módulo: não realizado.** Na branch `main`, a busca "Go to file" retornou o erro exato **`No matches found`** para `recommendations_hub.js` e também para `follow_service.js`; portanto não há arquivo-fonte no repositório para commitar no mesmo diretório de `follow_service.js`, e nenhum conteúdo foi reescrito/inventado.
- **Identificação em `public_profiles`:** `eliaspereira77` é o identificador canônico de perfil em `handle` (`ANCHOR_HANDLE = 'eliaspereira77'` em `src/lib/followStore.ts`), convergindo com `username`/`slug` (fallback `username || handle` em `scripts/cleanup-duplicate-profiles.mjs`; chave `slug` em `OFFICIAL_PUBLIC_PROFILES`, `src/master/js/metrics_hub.js`).
- **Diferente:** o ID do documento `public_profiles/{uid}` e o campo `uid` são o UID do Firebase Auth, distintos de `eliaspereira77` (valor não consta no repositório). `email` é campo permitido em `public_profiles` (`firestore.rules`), mas não é o identificador canônico e seu valor não foi confirmado no repositório.
- **Próximo passo:** fornecer/commitar previamente o `recommendations_hub.js` original (e confirmar o diretório de `follow_service.js`, também ausente) para commit sem reescrita.


## Recibo atualizado — Módulo 2 (2026-12-27)

- `services/follow_service.js` commitado em `69ae777`: imports `firebase/firestore`, contrato `SOUSA_SCAN.registerLoop`, coleções `public_profiles`/`socialConnections`/`notifications`, render de counters, `isFollowing`, `getRealConnectionCounts` (`type` `follower`/`following`), `sync`/`syncFollowCounts`, `toggleFollow` em transação (`following_`/`follower_`/counts/notificação `follow_`) e `mountFollowService`.
- `services/recommendations_hub.js` (mesmo diretório) commitado em `4f4c4f4`: importa `toggleFollow`, fallback de handle `eliaspereira77`, `fetchRecommendations` em `public_profiles` excluindo ator e quem já segue (founder primeiro), cards com Seguir/Deixar de seguir e `mountRecommendationsHub`.
- Identificação: `eliaspereira77` é `public_profiles.handle` (convergindo com `username`/`slug`); ID do documento/`uid` é o UID do Firebase Auth, distinto; `email` não é o identificador canônico.
- Alinhamento final às subcoleções `users/{uid}/socialConnections` e `users/{uid}/notifications`: `follow_service.js` em `c3bb146`, `recommendations_hub.js` em `57a2f79`.


## Recibo — `services/metrics_hub.js` (2026-12-27)

- `services/metrics_hub.js` salvo e commitado na `main` em `9ff646c` (`feat(metrics): adiciona services/metrics_hub.js com contadores reais isolados`).
- Importa `getRealConnectionCounts` de `./follow_service.js` (e `auth`/`db`/`COLLECTIONS` de `./firebase.js`, mesmo padrão de `follow_service.js`/`recommendations_hub.js`).
- `fetchRealMetrics(targetUid?)`: resolve `authUid`/`targetUid` (sem target, usa o autenticado) e busca em paralelo, com `Promise.allSettled`, perfis (`public_profiles`), conexões do target (`getRealConnectionCounts`) e notificações (`users/{targetUid}/notifications`, total e não lidas por `read !== true`).
- Contadores isolados: cada fonte que falhar fica `null` sem bloquear/apagar os demais; nenhum número é inventado. Retorna aliases `profilesCount`, `followersCount`, `followingCount`, `notificationsCount` e `unread`/`unreadNotifications`.
- Render: `renderMetrics`/`renderMetricCounters` atualizam os IDs conhecidos (`topProfileFollowersCounter`, `menuFollowersCount`, `menuFollowingCount`, `metricsProfilesCount`, `metricsNotificationsCount` etc.) e `[data-metric]`, e disparam `sousa:metrics`.
- `refresh`/`refreshMetricsHub` e `mountMetricsHub(container, { targetUid })`: montagem registra o loop `metrics-hub` no `SOUSA_SCAN.registerLoop` (uma vez) e faz o refresh inicial.


## 5. Memória Persistente — Erros & Soluções

1. **ADS sem repo — ponte handoff/recibo.** Erro: tratar o ADS como se não houvesse repositório/ponte. Solução: usar este `HANDOFF_ADS_MUSE.md` no repo `eliaspereira77-sudo/sousa-sphere-app` como ponte, registrando recibo de cada entrega.
2. **Coleções reais (seção 1).** Erro: inventar coleção/métrica. Solução: usar somente as coleções reais — `public_profiles`, `users/{uid}/socialConnections` e `users/{uid}/notifications`.
3. **`followersCount` ±1, nunca absoluto.** Erro: gravar valor absoluto do contador. Solução: atualizar `followersCount` sempre por incremento/decremento (±1) na transação de seguir/deixar de seguir.
4. **Top/menu separados.** Erro: atualizar o top sobrescrevendo o menu. Solução: manter top e menu separados; seguir/deixar atualiza o top sem sobrescrever o menu.
5. **Handle Perfil #1.** Erro: confundir identificador do perfil. Solução: fallback de handle `eliaspereira77` (Perfil #1/fundador primeiro), convergindo com `public_profiles.handle`.
6. **Metrics 124 aceito — SSOT 350.** Erro: recusar/reescrever o módulo de métricas por tamanho. Solução: `services/metrics_hub.js` com 124 linhas está aceito, dentro do limite SSOT de 350 linhas (`MAX_LINES`).
7. **Módulos órfãos sem import, IDs ausentes, caminho Firebase errado.** Solução: conectar imports, garantir IDs e corrigir `db`. Regra: nenhum módulo concluído sem import, IDs e caminho validado.


## Recibo — plug 3 módulos services no principal pós-login (2026-12-27)

- `services/metrics_hub.js`: corrigido `./firebase.js` (inexistente) e import gstatic para `firebase/firestore` + `../src/lib/firebase.ts`; `COLLECTIONS` definido localmente (`public_profiles`/`users`/`notifications`). Commit `cf38862`.
- `services/wire_sousa_sphere_modules.js` (novo): `wireSousaSphereModules({ db, user, targetUid })` monta `mountFollowService`, `mountMetricsHub(doc, { targetUid })` e `mountRecommendationsHub(#recommendations-hub, { actorUid: user.uid })` no documento principal (iframe com `menuFollowersCount`/`topProfileFollowersCounter`, com retry; fallback documento atual), criando só os IDs faltantes top/menu e demais contadores (`topProfileFollowersCounter`, `topProfileFollowersText`, `menuFollowersCount`, `menuFollowingCount`, `metricsFollowers`, `metricsFollowing`, `metricsNotifications`) e `#recommendations-hub`. Commit `f4e7d7a`.
- `src/main.tsx`: pós-login via `subscribeToAuth`, chama `wireSousaSphereModules({ db, user, targetUid: user.uid })` com `db` real de `./lib/firebase`; logout/troca de usuário chama `destroy()`. Commit `1d6d8ed`.
- Não alterados: login, ponte (`LivePreviewFrame`/postMessage) e Perfil #1/master.
- Erro/ressalva: build/testes não executados nesta sessão (sem terminal); validar `npm run build`/`npm run lint` localmente. Editor web VS Code falhou ao salvar (`Failed to save... IndexedDB is closing`), por isso commits foram feitos pelo editor web do GitHub em 3 commits.

## Status final — 3 módulos services (27/12/2026)

- **Commit de ligação:** `1d6d8ed` — `feat(main): plugar 3 módulos services pós-login com wireSousaSphereModules`
- `services/follow_service.js` — **LIGADO/OK**
- `services/metrics_hub.js` — **LIGADO/OK**
- `services/recommendations_hub.js` — **LIGADO/OK**
- **Build/deploy atual:** sem erro vermelho nas execuções mais recentes da `main` verificadas em 27/12/2026 — `syntax-check` #116, `deploy` #198 e `pages-build-deployment` #124 verdes.






- Ligação via `wireSousaSphereModules` em `src/main.tsx`, após login, sem alterar login/ponte/handle.

- 2026-12-27 Sphere monitoramento: Maps abaixo do perfil com mapa real; SOUSA IA ao lado do Messenger visivel/clicavel sem flutuantes cobrindo seguidores; Messenger online real via presenca public profiles. Agentes SOUSA 2.0/handoff/ADS heartbeat devem verificar deploy verde e contagem perfis publicos sem dados pessoais.

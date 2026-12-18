# MASTER.md — Índice Canônico SSOT (SOUSA Sphere & Sousa Messenger)

**Projeto:** SOUSA Sphere (`sousasphere.com`) + Sousa Messenger  
**Fundador:** Elias Pereira de Sousa (Usuário `#001`)  
**Estado Operacional:** `STANDBY_LOCAL_0800` (Banho-Maria Local — **DEPLOY EXTERNO BLOQUEADO**)  
**Regra Pétrea:** Lei SSOT (`MAX_LINES <= 350` por módulo, edição estritamente *in-place*, zero cópias `_v2`/`_novo`/`_backup`) · Regra 0800 (`US$ 0,00`)

---

## 1. Documentos Mestres de Governança (Raiz)
| Arquivo | Função Canônica |
| :--- | :--- |
| `/CARTA_ARQUITETURAL_SOUSA_SPHERE.md` | Carta Arquitetural Soberana: Matriz REA (10 redes + WebRTC), 5 Pilares de Excelência, paleta oficial `#FFFFFF / #0A1642 / #FFD700` e regras jurídicas. |
| `/DIRETRIZ_SSOT_SOUSA_SPHERE.json` | Contrato estruturado legível por máquina (status Standby Local 0800, paleta, links oficiais, tag `ELIASPEREIRADESOUSA`, teto `MAX_LINES: 350`). |
| `/AGENTS.md` | Doutrina editorial SOUSA 2.0, Quote-Verification Gate e matriz de agentes. |
| `/MASTER.md` | Este índice canônico de fonte única da verdade (SSOT). |

---

## 2. Arquitetura Ativa da Vitrine & Módulos SSOT (`<= 350` linhas)
### 2.1 Camada Visual e Tokens (`#FFFFFF` / `#0A1642` / `#FFD700`)
- `/src/master/css/sphere-tokens.css` — Variáveis oficiais de tema claro obrigatório (`#FFFFFF` canvas, `#0A1642` Azul Soberano, `#FFD700` Dourado) e modo escuro opcional.
- `/src/master/css/sphere-layout.css`, `/src/master/css/sphere-ux-shell.css` & `/src/master/css/sphere-mobile.css` — Barra superior soberana, grade 3 colunas, gavetas e responsividade mobile (realme Note 50).
- `/public/assets/images/sousa_2_0_brasao_oficial.svg` & `/public/icon.svg` — Brasão Oficial SOUSA 2.0 (escudo azul-marinho e ouro com cruz radiante, faixa curva e `0` hexagonal facetado).
- `/src/master/css/vitrine-soberana.css` — Vitrine de abertura Anti-Slop (Brasão Oficial, 5 Pilares, acessos rápidos REA e prévia interativa do Sousa Messenger).
- `/src/master/css/top-cover-banner.css` & `/src/master/css/profile-showcase.css` — Capa de perfil em bloco único, vitrine de perfil e selos oficiais.
- `/src/master/css/sousa-messenger-pro.css` & `/src/master/css/sphere-messenger-dock.css` — Interface de chat, áudio e vídeo WebRTC do Sousa Messenger.
- `/src/master/css/enciclopedia-viva.css` — Drawer lateral do Agente Saber/Conhecimento (`@Saber`).
- `/src/master/css/signup-multichannel.css` & `/src/master/css/account-lifecycle.css` — Cadastro global unificado de 6 campos, calendário interativo DIA/MÊS/ANO, verificação multi-canal e ciclo de conta LGPD.
- `/src/master/css/session-role-filter.css` — Isolamento de interface entre Usuário `#001` (100% intacto) e usuários comuns/visitantes (experiência social limpa).
- `/src/master/css/legal-center.css` & `/src/master/css/settings-refined.css` — Central Legal (Seção 230, Quinta Emenda/Due Process, LGPD, GDPR, DMCA, ECA Digital) e Central de Configurações.
- `/src/master/css/social-metrics.css`, `/src/master/css/universal-share.css`, `/src/master/css/marketplace-ads.css` & `/src/master/css/sousa-ads.css` — Métricas sociais, compartilhamento universal, Classificados e SOUSA Ads.

### 2.2 Motores Interativos da Vitrine (`src/master/js/`)
- `/src/master/js/vitrine-soberana.js` & `/src/master/js/sphere-ux-shell.js` — Orquestrador da Vitrine Soberana, prévia viva do Sousa Messenger WebRTC, conversão para Página Comercial (5.000 seguidores) e tag AfiliadosPro (`ELIASPEREIRADESOUSA`).
- `/src/master/js/session-role-filter.js` & `/src/master/js/guest-and-account.js` — Filtro de sessão Usuário `#001` vs. usuário comum/visitante, Modo Visitante somente leitura e exportação/encerramento LGPD.
- `/src/master/js/feed-optimistic.js`, `/src/master/js/community-events-b2b.js` & `/src/master/js/polls-hashtags.js` — Feed cronológico anti-shadowban, Eventos Locais, Portfólio B2B/Artigos, enquetes e hashtags em alta.
- `/src/master/js/social-metrics.js` & `/src/master/js/universal-share.js` — Métricas nativas e compartilhamento universal multi-redes (Telegram, WhatsApp, X, Facebook, LinkedIn, Threads, Bluesky, Reddit, etc.).
- `/shared/sousa_hospitality_ssot.js`, `/src/master/js/sousa-demand-router.js` & `/src/master/js/wolverine-healer.js` — Lei Dale Carnegie & Hospitalidade Soberana, roteador proporcional SOUSA IA (incluindo modo `ultraconcise` e multilíngue global), filtro `SOUSA_GUARDIAN` e autocura de rede/estado.
- `/src/master/js/marketplace-classificados.js`, `/src/master/js/sousa-ads-boost.js` & `/src/master/js/anunciante-metricas.js` — Classificados gratuitos, trava de liquidez e SOUSA Ads via Mercado Pago Pix.
- `/src/master/js/enciclopedia-viva.js`, `/src/master/js/sousa-dossie.js` & `/src/master/js/legal-center.js` — Consulta pública `@Saber`, Dossiês Históricos 1926–2026 e Central Legal `1.0-US-BR-2026`.
- `/src/master/js/signup-multichannel.js`, `/src/master/js/signup-dob-calendar.js` & `/src/master/js/settings-center.js` — Cadastro planetário (DDIs globais + todos os alfabetos), trava ECA/LGPD 13+ e preferências dinâmicas.
- `/src/master/js/sousa-messenger-pro.js` & `/src/master/js/messenger-ui.js` — Mensageria em tempo real, dock flutuante, áudio/vídeo WebRTC e contato fixado `SOUSA IA & Enciclopédia Viva`.

### 2.3 Backend Local, Go-Live & Clientes Nativos (Sincronizados)
- `/server/enciclopediaViva.ts` & `/server/enciclopediaCache.ts` — Barreira `saber_guard` entre Camada Pública (`role: member`) e Camada Soberana (`role: founder`), cache semântico local e roteamento 0800.
- `/server/sousaAdsPix.ts` & `/server/sousaAdsWebhook.ts` — Gateway Mercado Pago Pix (planos R$ 6,00/dia, Comprovante Dia Zero e Webhook HMAC-ready).
- `/server/authSignupStore.ts` & `/server/authSignupVerify.ts` — Cadastro global SSOT, validação E.164/Unicode, token SHA-256, OTP WhatsApp/SMS e trava ECA/LGPD.
- `/scripts/sousa_golive_cleanup.mjs` — Rotina de limpeza Go-Live (`--dry-run` padrão / `--apply`) preservando integralmente o Usuário `#001`.
- `/mobile/android/SousaSignupContract.kt`, `/mobile/android/SousaSignupVerifyScreen.kt` & `/mobile/android/SousaDobCalendar.kt` — Fluxo nativo Android (Kotlin / Jetpack Compose).
- `/mobile/ios/SousaSignupVerifyView.swift` — Fluxo nativo iOS (SwiftUI).

---

## 3. Links Permanentes & Monetização Oficial
- **Sousa 20 Cronos:** `https://www.sousa20cronos.com.br`
- **Blog Tecnologia Viva:** `https://eliaspereiradesousa77.blogspot.com/`
- **AfiliadosPro (Tag Oficial):** `ELIASPEREIRADESOUSA`
- **Publicidade Nativa:** Sousa Ads acessível + Selo Dourado de Verificação (`#FFD700`).

---

## 4. Auditoria e Trava de Deploy
Antes de qualquer marco local, validar com:
1. `python3 scripts/auditar_sousa_sphere.py --path . --ignore-legacy-monolith`
2. `python3 scripts/sousa_filtro_cirurgico_satelite.py`
3. `python3 scripts/test_sousa_sphere_k3_integration.py`
4. `node scripts/test_sousa_ia_proportionality.mjs --live`

**TRAVA ATIVA:** Ambiente mantido estritamente em **Standby Local (`0800`)**. Nenhum deploy externo autorizado sem ordem direta de Elias Pereira de Sousa.

# CARTA ARQUITETURAL SOBERANA — SOUSA SPHERE & SOUSA MESSENGER

**Ecossistema:** SOUSA 2.0 (`sousasphere.com`)  
**Fundador:** Elias Pereira de Sousa (Usuário `#001` · grafia oficial sempre **SOUSA** com **S**)  
**Estado Operacional:** `STANDBY_LOCAL_0800` (Banho-Maria Local — deploy externo estritamente bloqueado até ordem expressa do Fundador)  
**Regimes Obrigatórios:** Lei SSOT (`MAX_LINES <= 350`, edição in-place, zero duplicatas) · Regra 0800 (`R$ 0,00 / US$ 0,00`) · Blindagem `SOUSA_GUARDIAN` + `saber_guard`

---

## 1. Identidade, Nomenclatura e Paleta Oficial (WCAG AA/AAA)
- **Marca Única:** **SOUSA Sphere** (praça digital) e **Sousa Messenger** (mensageria e chamadas WebRTC integradas).
- **Substituição de Legados:** Nomenclaturas legadas (`SOUSA Connect` e qualquer grafia incorreta com `Z`) estão definitivamente revogadas em toda a vitrine, código ativo e documentação SSOT.
- **Paleta Oficial (Tema Claro Obrigatório na Abertura):**
  - Fundo de Leitura Principal: **Branco Puro (`#FFFFFF`)** e superfície auxiliar neutra (`#F8FAFC`).
  - Cor Estrutural e Tipografia: **Azul Soberano (`#0A1642`)** — contraste superior a 15:1 sobre `#FFFFFF` (WCAG AAA).
  - Destaques, Selos e CTAs Estratégicos: **Dourado (`#FFD700`)** — uso cirúrgico em selos de verificação, ações primárias e acentos de hierarquia.
- **Disciplina Anti-Slop:** Zero excesso de pílulas estáticas, zero gradientes ruidosos no fundo de leitura, zero bordas laterais grossas, tipografia legível, respiro generoso e interatividade real em cada elemento clicável.

---

## 2. Matriz de Engenharia Reversa Limpa (REA — 10 Redes + Mensageria)
A arquitetura da **SOUSA Sphere** e do **Sousa Messenger** absorve, em implementação original (*clean-room*), o melhor funcional de **10 redes sociais** mais mensageria em tempo real:

| Referência Funcional (Clean-Room REA) | Capacidade Absorvida na SOUSA Sphere |
| :--- | :--- |
| **Facebook** | Perfil completo em bloco único, conversão instantânea para Página Comercial/Profissional, grupos e eventos comunitários. |
| **Instagram** | Vitrine visual limpa com compressão nativa WebP/AVIF, galerias de alta nitidez e carrosséis leves para mobile. |
| **X (Twitter)** | Feed dinâmico de baixa latência, respostas encadeadas (*threads*) e busca rápida em tempo real. |
| **Gettr** | Soberania editorial com transparência de moderação e ausência de bloqueio algorítmico arbitrário. |
| **LinkedIn** | Vitrine profissional, portfólio, conexões de negócio e trilha de mérito para empreendedores. |
| **Orkut** | Comunidades temáticas regionais, recados afetivos e descoberta orgânica de conexões locais. |
| **Threads** | Conversas fluidas encadeadas com transição suave entre feed principal e respostas. |
| **Truth Social** | Identidade editorial soberana com selo verificado e linha do tempo cronológica clara. |
| **Parler** | Autonomia de expressão dentro da lei, combinada à proteção rígida contra ilícitos graves (`SOUSA_GUARDIAN`). |
| **Gab** | Independência de infraestrutura local/aberta e autonomia de distribuição sem intermediários hostis. |
| **Sousa Messenger (WebRTC)** | Chat instantâneo, chamadas de áudio e vídeo WebRTC, sincronia entre dispositivos e contato fixado `SOUSA IA & Enciclopédia Viva`. |

---

## 3. Recursos Obrigatórios na Vitrine e Fluxos Ativos
1. **Perfil em Bloco Único + Página Comercial (Meta: 5.000 seguidores):** Visualização unificada do cidadão/empreendedor com liberação da conversão de perfil pessoal em Página Comercial/Profissional somente após completar **5.000 seguidores**.
2. **Comunidades Regionais & Sincronia USB de Contatos:** Descoberta de conexões locais, comunidades temáticas e importação/sincronia segura de contatos via USB/VCF local.
3. **Feed Dinâmico de Baixa Latência:**
   - Respostas encadeadas em tempo real.
   - Pipeline de mídia leve com compressão nativa (**WebP/AVIF** para imagem, **Opus/AAC** para áudio, **H.264/HEVC** para vídeo).
   - Desduplicação criptográfica via **SHA-256** e **selo transparente de conteúdo gerado ou assistido por IA**.
4. **Autenticação Universal & Recuperação Multi-Canal:**
   - OAuth integrado + cadastro tradicional SSOT de 6 campos (Nome Completo, E-mail, Telefone, WhatsApp com auto-preenchimento, Data de Nascimento com calendário interativo DIA/MÊS/ANO e trava ECA/LGPD, Senha com exibição segura).
   - Confirmação e recuperação via **WhatsApp (prioritário)**, **E-mail (token SHA-256)**, **Telegram** e **SMS (contingência)**.
5. **Sousa Messenger + Enciclopédia Viva (`@Saber`):**
   - Chat, áudio e vídeo WebRTC integrados sem tirar o usuário do contexto do feed.
   - Invocação por `@Saber` / `@Enciclopedia` e botão fixo na barra superior.
   - Links permanentes oficiais do ecossistema:
     - **Sousa 20 Cronos:** `https://www.sousa20cronos.com.br`
     - **Blog Tecnologia Viva:** `https://eliaspereiradesousa77.blogspot.com/`
   - Isolamento criptográfico e semântico via `saber_guard` bloqueando totalmente rotas, credenciais, logs administrativos e manuscritos privados para usuários comuns (`role: member`).
6. **Monetização Nativa & AfiliadosPro:**
   - **Sousa Ads** acessível para pequenos e médios empreendedores.
   - **Selo Dourado de Verificação** (`#FFD700` sobre `#0A1642`).
   - Links rastreados de afiliados com tag oficial **`ELIASPEREIRADESOUSA`**.

---

## 4. Os 5 Pilares de Excelência Aplicados à Vitrine
1. **Operacionalidade:** Módulos leves (`<= 350` linhas por arquivo), resposta rápida em smartphones modestos (ex.: realme Note 50 / Termux) e execução 100% aderente à Regra 0800.
2. **Aplicabilidade:** Cada bloco da vitrine resolve uma ação real do dia a dia — conversar, vender, estudar, organizar comunidade ou pesquisar conhecimento verificado.
3. **Interatividade:** Transição orgânica entre Feed, Comunidades, Enciclopédia Viva e Sousa Messenger sem recarregamento brusco e com zero botões decorativos sem ação.
4. **Encantamento Humano:** Primeiro contato acolhedor, claro e sem poluição visual — linguagem direta em português do Brasil, foco na convivência real e no mérito.
5. **Design Profissional (Anti-Slop):** Contraste WCAG AA/AAA, `#FFFFFF` + `#0A1642` + `#FFD700`, hierarquia tipográfica limpa e alinhamento rigoroso entre desktop e mobile.

---

## 5. Conformidade Jurídica & Governança de Standby
- **Cláusulas Oficiais Integradas (`1.0-US-BR-2026`):** Hospedagem em nuvem nos EUA com TLS, LGPD Art. 33 (Lei nº 13.709/2018), Marco Civil da Internet (Lei nº 12.965/2014), Seção 230 (EUA), ECA e canal DMCA (Lei nº 9.610/1998 e 17 U.S.C. § 512).
- **Trava de Standby Local (`0800`):** Nenhuma publicação externa, deploy em nuvem ou exposição pública de produção será executada sem ordem explícita do Fundador **Elias Pereira de Sousa**.

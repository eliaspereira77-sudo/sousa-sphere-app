(function () {
  "use strict";

  var PROGRESS_KEY = "sousa_sphere_merit_tracks_v1";
  var SEASONS = ["Todas as Temporadas", "História Mundial sem Filtro", "Capitalismo, Mérito & Riqueza", "Tecnologia & Soberania", "Filosofia, Valores & Direito Romano"];
  var TRILHAS_FALLBACK = [
    { id: "trilha-historia-sem-filtro", titulo: "História Mundial sem Filtro (1926–2026)", temporada: "História Mundial sem Filtro", descricao: "Patentes originais, atas científicas e arquivos históricos sem censura ideológica.", consulta_saber: "História século XX invenções patentes", episodios: 1 },
    { id: "trilha-capitalismo-merito", titulo: "Capitalismo Produtivo, Mérito & Riqueza", temporada: "Capitalismo, Mérito & Riqueza", descricao: "Poupança, livre iniciativa, propriedade e segurança jurídica.", consulta_saber: "Ludwig Erhard reforma monetária livre iniciativa", episodios: 1 },
    { id: "trilha-tech-soberania", titulo: "Tecnologia, Código Aberto & Soberania 0800", temporada: "Tecnologia & Soberania", descricao: "Protocolos RFC, Linux e independência digital sem nuvens pagas.", consulta_saber: "World Wide Web Tim Berners-Lee Linux 1991", episodios: 1 },
    { id: "trilha-valores-direito-romano", titulo: "Filosofia Clássica, Família & Direito Romano", temporada: "Filosofia, Valores & Direito Romano", descricao: "Virtude cívica, contratos romanos e proteção constitucional sem censura.", consulta_saber: "Direito Romano Corpus Juris Civilis ética aristotélica", episodios: 1 }
  ];
  var CATALOG_FALLBACK = [
    {
      id: "dossie-piloto-1926-2026", titulo: "1926–2026: Um Século de Invenções, Livre Iniciativa e a Verdade sobre o Progresso Humano",
      temporada: "História Mundial sem Filtro", episodio: "Piloto T1·E01", periodo: "1926–2026", duracao_estimada: "42 min", selo_verificacao: "Fonte Verificada SOUSA",
      resumo: "Investigação documental de 100 anos conectando saltos tecnológicos, livre iniciativa e cultura com registros primários auditáveis.",
      narracao_cronos_ia: { voice_profile: "voz_mestre_elias.wav", loudness: "-16 LUFS", roteiro_abertura: "Entre 1926 e 2026, a humanidade saiu da televisão mecânica para a soberania digital. Auditamos cada marco com fontes primárias." },
      marcos_linha_do_tempo: [
        { ano: 1926, eixo: "Tecnologia", evento: "Televisão mecânica de John Logie Baird", impacto: "Era audiovisual em massa." },
        { ano: 1928, eixo: "Ciência", evento: "Penicilina por Alexander Fleming", impacto: "Salto na expectativa de vida." },
        { ano: 1947, eixo: "Indústria", evento: "Transistor nos laboratórios Bell", impacto: "Base da computação moderna." },
        { ano: 1989, eixo: "Conectividade", evento: "World Wide Web (Tim Berners-Lee)", impacto: "Empreendedorismo digital global." },
        { ano: 2026, eixo: "Soberania", evento: "Ecossistema SOUSA 2.0 & IA Transparente", impacto: "Verdade verificada e Regra 0800." }
      ],
      fontes_primarias_verificadas: [
        { titulo_fonte: "Royal Institution Archive — Baird TV", autor_ou_instituicao: "John Logie Baird", ano: 1926, tipo_documento: "Arquivo Histórico", citacao_literal: "Members of the Royal Institution witnessed a demonstration of apparatus for the transmission of living human faces.", referencia_auditavel: "Royal Institution, Jan 1926" },
        { titulo_fonte: "Patente US2524035A (Transistor)", autor_ou_instituicao: "Bardeen & Brattain", ano: 1947, tipo_documento: "Patente Original USPTO", citacao_literal: "This invention relates to circuit elements which utilize semiconductive materials.", referencia_auditavel: "USPTO US2524035A" },
        { titulo_fonte: "Information Management: A Proposal", autor_ou_instituicao: "Tim Berners-Lee · CERN", ano: 1989, tipo_documento: "Proposta Técnica CERN", citacao_literal: "This proposal concerns the management of general information about accelerators and experiments at CERN.", referencia_auditavel: "CERN DD/89/01, Mar 1989" }
      ]
    },
    {
      id: "dossie-merito-riqueza-02", titulo: "Capitalismo Produtivo, Poupança e Mérito: Como Nações e Famílias Constroem Riqueza Real",
      temporada: "Capitalismo, Mérito & Riqueza", episodio: "T2·E01", periodo: "1945–2026", duracao_estimada: "36 min", selo_verificacao: "Fonte Verificada SOUSA",
      resumo: "Análise comparada de estabilidade monetária, poupança disciplinada e criação de valor no pós-guerra até a economia digital.",
      narracao_cronos_ia: { voice_profile: "voz_mestre_elias.wav", loudness: "-16 LUFS", roteiro_abertura: "Riqueza real nasce da poupança, segurança jurídica, produtividade e mérito." },
      marcos_linha_do_tempo: [{ ano: 1948, eixo: "Economia", evento: "Reforma Monetária de Ludwig Erhard", impacto: "Estabilidade e livre iniciativa." }],
      fontes_primarias_verificadas: [{ titulo_fonte: "Wohlstand für Alle", autor_ou_instituicao: "Ludwig Erhard", ano: 1957, tipo_documento: "Obra Econômica", citacao_literal: "Prosperity for all and prosperity through competition belong inseparably together.", referencia_auditavel: "Econ-Verlag 1957" }]
    },
    {
      id: "dossie-tech-soberania-03", titulo: "Arquitetura Custo Zero: Código Aberto, Soberania de Dados e Infraestrutura Independente",
      temporada: "Tecnologia & Soberania", episodio: "T3·E01", periodo: "1969–2026", duracao_estimada: "31 min", selo_verificacao: "Fonte Verificada SOUSA",
      resumo: "Como protocolos abertos, hardware local e engenharia disciplinada libertam empreendedores da dependência de monopólios.",
      narracao_cronos_ia: { voice_profile: "voz_mestre_elias.wav", loudness: "-16 LUFS", roteiro_abertura: "Soberania tecnológica começa quando o criador domina seus próprios dados e custos." },
      marcos_linha_do_tempo: [{ ano: 1991, eixo: "Software", evento: "Lançamento do kernel Linux", impacto: "Infraestrutura aberta global." }],
      fontes_primarias_verificadas: [{ titulo_fonte: "Linux 0.01 Release Notes", autor_ou_instituicao: "Linus Torvalds", ano: 1991, tipo_documento: "Registro Usenet", citacao_literal: "I'm doing a (free) operating system for 386(486) AT clones.", referencia_auditavel: "comp.os.minix, Aug 1991" }]
    },
    {
      id: "dossie-filosofia-valores-04", titulo: "Direito Romano, Virtude Cívica, Família e Liberdade de Expressão na Ordem Constitucional",
      temporada: "Filosofia, Valores & Direito Romano", episodio: "T4·E01", periodo: "Clássico–2026", duracao_estimada: "38 min", selo_verificacao: "Fonte Verificada SOUSA",
      resumo: "Dos contratos romanos (pacta sunt servanda) à preservação da família e liberdade de manifestação sem censura prévia.",
      narracao_cronos_ia: { voice_profile: "voz_mestre_elias.wav", loudness: "-16 LUFS", roteiro_abertura: "Sem contratos respeitados, valores familiares e liberdade de expressão, nenhum mercado prospera." },
      marcos_linha_do_tempo: [{ ano: 529, eixo: "Direito", evento: "Corpus Juris Civilis", impacto: "Segurança jurídica ocidental." }, { ano: 1988, eixo: "Constituição", evento: "CF/88 Art. 220 §2º", impacto: "Vedação a toda censura ideológica." }],
      fontes_primarias_verificadas: [{ titulo_fonte: "Corpus Juris Civilis & CF/88 Art. 220", autor_ou_instituicao: "Ulpiano / Constituinte BR", ano: 1988, tipo_documento: "Código & Constituição", citacao_literal: "É vedada toda e qualquer censura de natureza política, ideológica e artística.", referencia_auditavel: "Digesto D.1.1.10 / CF/88 Art. 220" }]
    }
  ];
  var FOUNDATIONAL_TRACKS = [
    { id: "ob-01", title: "Pai Rico, Pai Pobre", author: "Robert Kiyosaki", challenge: "Mapear ativos produtivos vs. passivos no orçamento mensal." },
    { id: "ob-02", title: "O Homem Mais Rico da Babilônia", author: "George S. Clason", challenge: "Aplicar reserva mínima de 10% com controle em centavos exatos." },
    { id: "ob-03", title: "Pense e Enriqueça", author: "Napoleon Hill", challenge: "Redigir plano escrito de metas mensuráveis de 90 dias." },
    { id: "ob-04", title: "A Arte da Guerra", author: "Sun Tzu", challenge: "Diagnóstico estratégico de mercado antes de investir recursos." },
    { id: "ob-05", title: "O Príncipe", author: "Nicolau Maquiavel", challenge: "Governança pragmática de riscos, alianças e execução." },
    { id: "ob-06", title: "A Riqueza das Nações", author: "Adam Smith", challenge: "Especialização produtiva e redução de gargalos operacionais." },
    { id: "ob-07", title: "Os Segredos da Mente Milionária", author: "T. Harv Eker", challenge: "Auditar hábitos financeiros e metas de criação de valor." },
    { id: "ob-08", title: "Como Fazer Amigos e Influenciar Pessoas", author: "Dale Carnegie", challenge: "Conduzir 3 negociações éticas com escuta ativa na comunidade." },
    { id: "ob-09", title: "Meditações", author: "Marco Aurélio", challenge: "Protocolo diário de clareza mental e disciplina sob pressão." },
    { id: "ob-10", title: "Ética a Nicômaco", author: "Aristóteles", challenge: "Definir padrão de excelência prática (arete) no seu ofício." },
    { id: "ob-11", title: "O Caminho da Sutileza (Volumes SOUSA)", author: "Elias Pereira de Sousa", challenge: "Aplicar diplomacia estratégica, constância silenciosa e execução impecável no seu negócio." }
  ];

  var dossiers = CATALOG_FALLBACK.slice();
  var trilhasTematicas = TRILHAS_FALLBACK.slice();
  var activeSeason = "Todas as Temporadas";
  var selectedDossierId = dossiers[0].id;
  var showAuditSources = false;
  var meritSortActive = false;
  var completedTracks = {};
  try { completedTracks = JSON.parse(window.localStorage.getItem(PROGRESS_KEY) || "{}") || {}; } catch (_e) { completedTracks = {}; }

  function saveTrackProgress() { try { window.localStorage.setItem(PROGRESS_KEY, JSON.stringify(completedTracks)); } catch (_e) {} }
  function clearEl(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }
  function getApi() { return window.SousaSphereAPI || null; }
  function mk(tag, cls, txt) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (txt !== undefined) el.textContent = txt;
    return el;
  }
  function openSaberCheck(query, area) {
    if (window.SousaEnciclopediaViva && typeof window.SousaEnciclopediaViva.open === "function") {
      window.SousaEnciclopediaViva.open(query, area || "História");
      return;
    }
    var inp = document.getElementById("saberQueryInput");
    if (inp) { inp.value = query; inp.focus(); }
  }

  function speakCronosNarration(dossie) {
    var api = getApi();
    var text = (dossie.narracao_cronos_ia && dossie.narracao_cronos_ia.roteiro_abertura) || dossie.resumo;
    if (window.speechSynthesis && typeof window.SpeechSynthesisUtterance !== "undefined") {
      try {
        window.speechSynthesis.cancel();
        var utt = new SpeechSynthesisUtterance(text);
        utt.lang = "pt-BR"; utt.rate = 0.98;
        window.speechSynthesis.speak(utt);
      } catch (_e) {}
    }
    if (api) api.showToast("Narração de Cronos IA iniciada.");
  }

  function buildCronosJarvisBox() {
    var api = getApi(), router = window.SousaDemandRouter, cronosHistory = [];
    var uName = (api && api.state && api.state.activeUser && api.state.activeUser.name) || "";
    var lang = document.documentElement.lang || "pt-BR";
    var greeting = router && router.buildWelcomeGreeting
      ? router.buildWelcomeGreeting({ persona: "cronos", userName: uName, lang: lang, hour: new Date().getHours() })
      : "Cronos IA por aqui. Qual capítulo do acervo Sousa 20 Cronos quer explorar?";
    var box = mk("section", "sc-cronos-jarvis"), hd = mk("div", "sc-cronos-jarvis-head");
    hd.appendChild(mk("h3", "sc-cronos-jarvis-title", "Cronos IA · Sousa 20 Cronos (1926–2026)"));
    hd.appendChild(mk("span", "sc-cronos-jarvis-sub", "História Sem Filtro · Acervo Primário"));
    var replyEl = mk("div", "sc-cronos-jarvis-reply", greeting), form = mk("form", "sc-cronos-jarvis-form");
    var inp = mk("input", "sc-cronos-jarvis-input"), btn = mk("button", "sc-cronos-jarvis-btn", "Conversar"), cronosBusy = false;
    inp.type = "text"; inp.maxLength = 400; inp.placeholder = "Converse com Cronos IA sobre o acervo..."; btn.type = "submit";
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var q = String(inp.value == null ? "" : inp.value).trim();
      if (!q) { replyEl.textContent = "Digite uma pergunta ou tema antes de enviar para a Cronos IA."; return; }
      if (cronosBusy) return;
      cronosBusy = true; btn.disabled = true; inp.value = ""; replyEl.textContent = "Cronos IA está digitando...";
      var opts = { persona: "cronos", userName: uName, lang: lang, hour: new Date().getHours(), history: cronosHistory.slice(-6) };
      window.fetch(typeof window.__SOUSA_IA_RESOLVE_ENDPOINT__ === "function" ? window.__SOUSA_IA_RESOLVE_ENDPOINT__() : "/api/sousa-ia/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(Object.assign({ prompt: q }, opts)) })
        .then(function (r) { return r.ok ? r.json().catch(function () { return null; }) : Promise.reject(new Error("offline")); })
        .then(function (d) { return (d && d.reply) ? String(d.reply) : Promise.reject(new Error("empty")); })
        .catch(function () {
          try {
            if (router && typeof router.buildProportionalOfflineReply === "function") return router.buildProportionalOfflineReply(q, opts).reply;
          } catch (_err) {}
          return "Qual período histórico gostaria de explorar?";
        })
        .then(function (answer) {
          replyEl.textContent = String(answer || greeting);
          cronosHistory.push({ role: "user", text: q }, { role: "assistant", text: replyEl.textContent });
          if (cronosHistory.length > 12) cronosHistory = cronosHistory.slice(-12);
        })
        .catch(function () {
          replyEl.textContent = "Não foi possível responder agora. Tente novamente em instantes.";
        })
        .then(function () { cronosBusy = false; btn.disabled = false; });
    });
    form.appendChild(inp); form.appendChild(btn); box.appendChild(hd); box.appendChild(replyEl); box.appendChild(form);
    return box;
  }

  function renderDossieSection() {
    var root = document.getElementById("sousaDossieRoot");
    if (!root) return;
    clearEl(root);
    var activeDossie = dossiers.find(function (d) { return d.id === selectedDossierId; }) || dossiers[0];

    var hero = mk("div", "sc-dossie-hero");
    hero.appendChild(mk("div", "sc-dossie-kicker", "HISTÓRIA SEM FILTRO & FONTES PRIMÁRIAS · " + activeDossie.episodio + " · " + activeDossie.selo_verificacao));
    hero.appendChild(mk("h2", "sc-dossie-hero-title", activeDossie.titulo));
    hero.appendChild(mk("p", "sc-dossie-hero-desc", activeDossie.resumo));

    var playerBox = mk("div", "sc-cinema-player-box");
    var pHead = mk("div", "", "Sala Documental SOUSA · " + activeDossie.periodo + " · " + activeDossie.duracao_estimada + " · Modo Local Regra 0800");
    pHead.style.cssText = "font-size:0.8rem;color:#DFC16A;font-weight:700;";
    var pNote = mk("div", "", "Citações literais verificáveis, documentos originais de arquivo e consulta integrada ao Agente Saber.");
    pNote.style.cssText = "font-size:0.84rem;color:#E2E8F0;line-height:1.45;";
    playerBox.appendChild(pHead); playerBox.appendChild(pNote); hero.appendChild(playerBox);

    var hAct = mk("div", "sc-dossie-hero-actions");
    var btnAudit = mk("button", "sc-dossie-btn-gold", showAuditSources ? "Ocultar Fontes Primárias" : "Auditar Fontes & Citações");
    btnAudit.type = "button"; btnAudit.id = "btnAuditDossieSources";
    btnAudit.addEventListener("click", function () { showAuditSources = !showAuditSources; renderDossieSection(); });

    var btnAudio = mk("button", "sc-dossie-btn-outline", "Ouvir Narração Cronos IA");
    btnAudio.type = "button"; btnAudio.id = "btnPlayCronosNarration";
    btnAudio.addEventListener("click", function () { speakCronosNarration(activeDossie); });

    var btnSaber = mk("button", "sc-dossie-btn-outline", "Consultar Agente Saber (@Saber)");
    btnSaber.type = "button";
    btnSaber.addEventListener("click", function () { openSaberCheck(activeDossie.titulo, "História"); });

    var btnShare = mk("button", "sc-dossie-btn-outline", "Publicar no Feed");
    btnShare.type = "button";
    btnShare.addEventListener("click", function () {
      var api = getApi();
      if (!api || !api.state) return;
      var ref = activeDossie.fontes_primarias_verificadas && activeDossie.fontes_primarias_verificadas[0];
      api.state.posts.unshift({
        id: "post-dossie-" + Date.now(), publishedAtMs: Date.now(), author: api.state.activeUser.name, authorRole: api.state.activeUser.role,
        authorMode: api.state.activeUser.profileMode, topic: "História & Fontes Primárias", createdAt: "Agora", verifiedSource: true,
        content: "História Sem Filtro: " + activeDossie.titulo + (ref && ref.citacao_literal ? ' — "' + ref.citacao_literal + '"' : " — " + activeDossie.resumo) + " Fonte: " + (ref ? ref.titulo_fonte + " (" + ref.referencia_auditavel + ")" : "Acervo Sousa 20 Cronos 1926–2026") + " #FonteVerificada #HistoriaSemFiltro",
        likes: 0, liked: false, comments: [], media: null
      });
      api.persistState(); api.renderFeed(); api.switchView("inicio");
      api.showToast("Dossiê com citação primária publicado no Feed!");
    });
    hAct.appendChild(btnAudit); hAct.appendChild(btnAudio); hAct.appendChild(btnSaber); hAct.appendChild(btnShare);
    hero.appendChild(hAct);

    if (showAuditSources) {
      var drawer = mk("div", "sc-audit-drawer");
      drawer.appendChild(mk("strong", "", "Fontes Primárias Auditáveis, Documentos Originais & Citações Literais:"));
      (activeDossie.fontes_primarias_verificadas || []).forEach(function (src) {
        var row = mk("div", "sc-audit-item");
        row.appendChild(mk("div", "sc-audit-doc", "[" + (src.tipo_documento || "Documento Primário") + "] " + src.ano + " · " + src.titulo_fonte + " — " + src.autor_ou_instituicao));
        if (src.citacao_literal) row.appendChild(mk("div", "sc-audit-quote", '“' + src.citacao_literal + '”'));
        var foot = mk("div", "sc-audit-ref");
        foot.appendChild(mk("span", "", "Ref. auditável: " + src.referencia_auditavel));
        var qb = mk("button", "sc-btn-secondary", "Checar no @Saber"); qb.type = "button";
        qb.addEventListener("click", function () { openSaberCheck(src.titulo_fonte + " " + src.autor_ou_instituicao, "História"); });
        foot.appendChild(qb); row.appendChild(foot); drawer.appendChild(row);
      });
      hero.appendChild(drawer);
    }
    root.appendChild(hero);
    root.appendChild(buildCronosJarvisBox());

    var trilhaSec = mk("section", "sc-dossie-section");
    trilhaSec.appendChild(mk("h3", "sc-dossie-sec-title", "Trilhas Temáticas Documentais · História, Livre Iniciativa & Valores"));
    var trilhaGrid = mk("div", "sc-trilhas-grid");
    trilhasTematicas.forEach(function (tr) {
      var tc = mk("div", "sc-trilha-card" + (activeSeason === tr.temporada ? " is-active" : ""));
      tc.appendChild(mk("div", "sc-track-title", tr.titulo));
      tc.appendChild(mk("div", "sc-track-meta", tr.descricao));
      var tAct = mk("div", "sc-cinema-actions");
      var bFil = mk("button", "sc-btn-primary", "Explorar Série"); bFil.type = "button";
      bFil.addEventListener("click", function () { activeSeason = tr.temporada; renderDossieSection(); });
      var bSab = mk("button", "sc-btn-secondary", "@Saber"); bSab.type = "button";
      bSab.addEventListener("click", function () { openSaberCheck(tr.consulta_saber || tr.titulo, "História"); });
      tAct.appendChild(bFil); tAct.appendChild(bSab); tc.appendChild(tAct); trilhaGrid.appendChild(tc);
    });
    trilhaSec.appendChild(trilhaGrid);
    root.appendChild(trilhaSec);

    var catSec = mk("section", "sc-dossie-section");
    catSec.appendChild(mk("h3", "sc-dossie-sec-title", "Vitrine Documental por Temporadas (Sousa 20 Cronos · 1926–2026)"));
    var sTabs = mk("div", "sc-season-tabs");
    SEASONS.forEach(function (season) {
      var b = mk("button", "sc-season-tab" + (activeSeason === season ? " is-active" : ""), season); b.type = "button";
      b.addEventListener("click", function () { activeSeason = season; renderDossieSection(); });
      sTabs.appendChild(b);
    });
    catSec.appendChild(sTabs);

    var rail = mk("div", "sc-cinema-rail");
    dossiers.filter(function (d) { return activeSeason === "Todas as Temporadas" || d.temporada === activeSeason; }).forEach(function (d) {
      var card = mk("article", "sc-cinema-card");
      var poster = mk("div", "sc-cinema-poster");
      poster.appendChild(mk("div", "sc-cinema-ep", d.temporada + " · " + d.episodio));
      poster.appendChild(mk("div", "sc-cinema-title", d.titulo));
      var body = mk("div", "sc-cinema-body");
      body.appendChild(mk("div", "sc-cinema-meta", d.periodo + " · " + d.duracao_estimada + " · " + d.selo_verificacao));
      var act = mk("div", "sc-cinema-actions");
      var bOpen = mk("button", "sc-btn-primary", "Abrir Dossiê"); bOpen.type = "button";
      bOpen.addEventListener("click", function () { selectedDossierId = d.id; showAuditSources = false; renderDossieSection(); });
      var bAud = mk("button", "sc-btn-secondary", "Fontes & Citações"); bAud.type = "button";
      bAud.addEventListener("click", function () { selectedDossierId = d.id; showAuditSources = true; renderDossieSection(); });
      act.appendChild(bOpen); act.appendChild(bAud); body.appendChild(act); card.appendChild(poster); card.appendChild(body);
      rail.appendChild(card);
    });
    catSec.appendChild(rail); root.appendChild(catSec);

    var tlSec = mk("section", "sc-dossie-section");
    tlSec.appendChild(mk("h3", "sc-dossie-sec-title", "Cronologia Documental (1926–2026 · Sousa 20 Cronos)"));
    var tlGrid = mk("div", "sc-timeline-grid");
    (activeDossie.marcos_linha_do_tempo || []).forEach(function (m) {
      var node = mk("div", "sc-timeline-node");
      node.appendChild(mk("div", "sc-timeline-year", m.ano + " · " + m.eixo));
      var ev = mk("div", "", m.evento); ev.style.cssText = "font-size:0.82rem;font-weight:700;color:#0A1642;";
      node.appendChild(ev); node.appendChild(mk("div", "sc-cinema-meta", m.impacto)); tlGrid.appendChild(node);
    });
    tlSec.appendChild(tlGrid); root.appendChild(tlSec);

    var trSec = mk("section", "sc-dossie-section");
    var doneCount = FOUNDATIONAL_TRACKS.filter(function (t) { return completedTracks[t.id]; }).length;
    trSec.appendChild(mk("h3", "sc-dossie-sec-title", "Trilhas de Formação & Meritocracia (" + doneCount + "/" + FOUNDATIONAL_TRACKS.length + " desafios concluídos)"));
    var trGrid = mk("div", "sc-tracks-grid");
    FOUNDATIONAL_TRACKS.forEach(function (tr) {
      var isDone = Boolean(completedTracks[tr.id]);
      var c = mk("div", "sc-track-card" + (isDone ? " is-done" : ""));
      c.appendChild(mk("div", "sc-track-title", tr.title)); c.appendChild(mk("div", "sc-track-meta", tr.author));
      var ch = mk("div", "", "Desafio prático: " + tr.challenge); ch.style.cssText = "font-size:0.8rem;color:#1E293B;line-height:1.4;";
      var bt = mk("button", isDone ? "sc-btn-gold" : "sc-btn-secondary", isDone ? "Desafio Concluído (Mérito)" : "Marcar Desafio Concluído"); bt.type = "button";
      bt.addEventListener("click", function () { completedTracks[tr.id] = !completedTracks[tr.id]; saveTrackProgress(); renderDossieSection(); });
      c.appendChild(ch); c.appendChild(bt); trGrid.appendChild(c);
    });
    trSec.appendChild(trGrid); root.appendChild(trSec);
  }

  function evaluateMeritScore(post) {
    if (!post) return 0;
    var text = String(post.content || "");
    var score = (post.verifiedSource ? 3 : 0) + (text.length >= 120 ? 1 : 0);
    if (/https?:\/\/[^\s]+/i.test(text) || /fonte|patente|cern|arquivo|doi|isbn|#fonteverificada|#sousadossie|#historiasemfiltro/i.test(text)) score += 2;
    if (post.poll && Array.isArray(post.poll.options) && post.poll.options.length >= 2) score += 1;
    return score;
  }

  function ensureSortButton() {
    var api = getApi(), bar = document.getElementById("feedInterestBar");
    if (!api || !bar || document.getElementById("btnSortFeedMerit")) return;
    var sortBtn = mk("button", "sc-merit-sort-btn" + (meritSortActive ? " is-active" : ""), meritSortActive ? "Voltar ao Cronológico" : "Ordenar por Mérito");
    sortBtn.type = "button"; sortBtn.id = "btnSortFeedMerit";
    sortBtn.addEventListener("click", function () {
      meritSortActive = !meritSortActive;
      if (meritSortActive) {
        api.state.posts.sort(function (a, b) { return evaluateMeritScore(b) - evaluateMeritScore(a); });
        api.showToast("Feed ordenado opcionalmente por Mérito & Fonte!");
      } else {
        api.state.posts.sort(function (a, b) { return ((b && b.pinned ? 1 : 0) - (a && a.pinned ? 1 : 0)) || ((Number(b.publishedAtMs) || 0) - (Number(a.publishedAtMs) || 0)); });
        api.showToast("Ordem cronológica real restaurada (Anti-Shadowban).");
      }
      api.renderFeed();
    });
    bar.appendChild(sortBtn);
  }
  function applyMeritFeedSeals() {
    var api = getApi(), list = document.getElementById("feedList");
    if (!api || !list) return;
    ensureSortButton();
    list.querySelectorAll("article.sc-post").forEach(function (art, idx) {
      var post = api.state.posts[idx]; if (!post) return;
      var old = art.querySelector(".sc-merit-seal"); if (old) old.remove();
      var score = evaluateMeritScore(post);
      if (score >= 2) {
        var seal = mk("div", "sc-merit-seal", "Selo Mérito & Fonte · Contribuição Estruturada (" + score + " pts)");
        var head = art.querySelector(".sc-post-head"); if (head && head.nextSibling) art.insertBefore(seal, head.nextSibling);
      }
    });
  }
  function loadDossiersFromApi() {
    if (typeof window.fetch !== "function") return;
    window.fetch("/api/dossies").then(function (r) { return r.ok ? r.json() : null; }).then(function (data) {
      if (data && Array.isArray(data.trilhas_tematicas) && data.trilhas_tematicas.length) trilhasTematicas = data.trilhas_tematicas.slice();
      if (data && Array.isArray(data.dossies) && data.dossies.length) {
        var ids = {}, merged = data.dossies.slice();
        merged.forEach(function (d) { ids[d.id] = true; });
        CATALOG_FALLBACK.forEach(function (fb) { if (!ids[fb.id]) merged.push(fb); });
        dossiers = merged; renderDossieSection();
      }
    }).catch(function () {});
  }
  function initSousaDossie() { renderDossieSection(); applyMeritFeedSeals(); loadDossiersFromApi(); document.addEventListener("sousa:feed-rendered", applyMeritFeedSeals); }
  window.SousaDossieAcademy = { refresh: renderDossieSection, evaluateMeritScore: evaluateMeritScore, ensureSortButton: ensureSortButton, isMeritSortActive: function () { return meritSortActive; }, getDossiers: function () { return dossiers.slice(); } };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initSousaDossie); else initSousaDossie();
})();

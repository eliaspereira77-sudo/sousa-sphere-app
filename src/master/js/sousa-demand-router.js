/* SOUSA 2.0, SOUSA Sphere & Sousa 20 Cronos — Roteador SSOT SOUSA IA (Modo JARVIS Norte/Nordeste · Regra 0800) */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && typeof root === "object") root.SousaDemandRouter = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var CREATION_VERBS_RE = /\b(crie|criar|cria|escreva|escrever|escreve|redija|redigir|gere|gerar|gera|poste|postar|publique|publicar|resuma|resumir|resume|audite|auditar|audita|elabore|elaborar|monte|montar|produza|produzir|roteirize|roteirizar|traduza|traduzir|anuncie|anunciar|planeje|planejar|rascunho|dossie|write|create|draft|generate|summarize|plan|escribir|crear|redactar)\b/i;
  var GREETING_WORDS_RE = /^(oi+|ola+|opa+|eae|e\s*ai|fala|salve|alo+|bom\s+dia|boa\s+tarde|boa\s+noite|tudo\s+bem|tudo\s+bom|beleza|blz|sousa\s*ia|cronos\s*ia|jarvis|sousa|hi|hello|hey|good\s+morning|good\s+afternoon|good\s+evening|buenos\s+dias|buenas\s+tardes|buenas\s+noches|bonjour|bonsoir|guten\s+morgen|guten\s+tag|guten\s+abend|obrigad[oa]|thanks|thank\s+you|gracias|merci|valeu|ok|show|sim|nao)$/i;
  var QUERY_WORDS_RE = /\b(qual|quais|como|onde|quando|quem|quanto|quantos|porque|por\s+que|status|situacao|saude|funciona|sede|cadastro|termos|lgpd|regra|perfil|capa|foto|mapa|maps|erro|bug|ajuda|explica|explicar|mostrar|listar|cronos|historia|acervo|radio|ads|anunciar|patrocinio|roi|pilares|civilizacao|depoimento|mundos|what|how|where|when|who|status|help)\b/i;

  var TIME_GREETINGS = {
    "pt-BR": { morning: "Bom dia", afternoon: "Boa tarde", evening: "Boa noite" },
    en: { morning: "Good morning", afternoon: "Good afternoon", evening: "Good evening" },
    es: { morning: "Buenos días", afternoon: "Buenas tardes", evening: "Buenas noches" },
    fr: { morning: "Bonjour", afternoon: "Bon après-midi", evening: "Bonsoir" },
    de: { morning: "Guten Morgen", afternoon: "Guten Tag", evening: "Guten Abend" },
    ja: { morning: "おはようございます", afternoon: "こんにちは", evening: "こんばんは" },
    zh: { morning: "早上好", afternoon: "下午好", evening: "晚上好" }
  };

  function stripAccents(text) {
    return String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function cleanPrompt(raw) {
    return String(raw || "").replace(/\s+/g, " ").trim();
  }

  function tokenize(normText) {
    var stripped = normText.replace(/[^\w\s]/g, " ").replace(/\s+/g, " ").trim();
    return stripped ? stripped.split(" ") : [];
  }

  function countWords(text) {
    var clean = cleanPrompt(text);
    return clean ? clean.split(/\s+/).length : 0;
  }

  function extractFirstName(userName) {
    var clean = cleanPrompt(userName).replace(/^@+/, "");
    if (!clean || /^visitante$/i.test(clean)) return "";
    return (clean.split(/\s+/)[0] || "").slice(0, 24);
  }

  function ensureUserNameAddress(reply, name, isCreation) {
    var text = String(reply || "").trim();
    if (!text || !name) return text;
    var normText = stripAccents(text).toLowerCase();
    var normName = stripAccents(name).toLowerCase();
    if (normName && normText.indexOf(normName) !== -1) return text;
    if (isCreation) return "Com prazer, " + name + ":\n\n" + text;
    return name + ", " + text;
  }

  function resolveLanguage(rawInput, opts) {
    var norm = stripAccents(cleanPrompt(rawInput)).toLowerCase();
    if (/^(hi|hello|hey|good\s+morning|good\s+afternoon|good\s+evening|thanks|thank\s+you)\b/.test(norm)) return "en";
    if (/^(hola|buenos\s+dias|buenas\s+tardes|buenas\s+noches|gracias)\b/.test(norm)) return "es";
    if (/^(bonjour|bonsoir|merci)\b/.test(norm)) return "fr";
    if (/^(guten\s+morgen|guten\s+tag|guten\s+abend|hallo|danke)\b/.test(norm)) return "de";
    var rawLang = (opts && opts.lang) || (typeof document !== "undefined" && document.documentElement && document.documentElement.lang) || "pt-BR";
    var low = String(rawLang).toLowerCase();
    if (low.indexOf("en") === 0) return "en";
    if (low.indexOf("es") === 0) return "es";
    if (low.indexOf("fr") === 0) return "fr";
    if (low.indexOf("de") === 0) return "de";
    if (low.indexOf("ja") === 0) return "ja";
    if (low.indexOf("zh") === 0) return "zh";
    return "pt-BR";
  }

  function resolveIaStyle(opts) {
    if (opts && (opts.iaResponseStyle === "ultraconcise" || opts.iaResponseStyle === "proportional")) {
      return opts.iaResponseStyle;
    }
    if (typeof document !== "undefined" && document.documentElement) {
      var attr = document.documentElement.getAttribute("data-ia-style");
      if (attr === "ultraconcise") return "ultraconcise";
    }
    return "proportional";
  }

  function getTimeGreeting(lang, hourOpt) {
    var dict = TIME_GREETINGS[lang] || TIME_GREETINGS["pt-BR"];
    var h = typeof hourOpt === "number" && !isNaN(hourOpt) ? hourOpt : new Date().getHours();
    if (h >= 5 && h < 12) return dict.morning;
    if (h >= 12 && h < 18) return dict.afternoon;
    return dict.evening;
  }

  function buildWelcomeGreeting(opts) {
    var cfg = opts || {};
    var lang = resolveLanguage("", cfg);
    var sal = getTimeGreeting(lang, cfg.hour);
    var name = extractFirstName(cfg.userName);
    var isCronos = cfg.persona === "cronos";
    var call = name ? ", " + name : "";
    if (lang === "en") {
      return isCronos ? sal + call + ". Cronos IA at your service. Which topic shall we explore?" : sal + call + ". Warm welcome! How may I assist you today?";
    }
    if (lang === "es") {
      return isCronos ? sal + call + ". Cronos IA a su servicio. ¿Qué tema exploramos?" : sal + call + ". ¡Qué alegría recibirte! ¿En qué te ayudo hoy?";
    }
    if (lang === "ja") {
      return isCronos ? sal + call + "。Cronos IA が承ります。どの時代をご案内しましょうか。" : sal + call + "。ようこそお越しくださいました。本日はどのようなご用件でしょうか。";
    }
    if (lang === "zh") {
      return isCronos ? sal + call + "。Cronos IA 随时为您服务，想探索哪段历史？" : sal + call + "。热烈欢迎您的到来！请问今天有什么可以帮您？";
    }
    return isCronos ? sal + call + ". Cronos IA às ordens! Qual marco histórico vamos explorar?" : sal + call + ". Seja muito bem-vindo! Em que posso servir hoje?";
  }

  function classifyDemand(rawInput) {
    var clean = cleanPrompt(rawInput);
    var norm = stripAccents(clean).toLowerCase();
    var bare = norm.replace(/[!?.,;:]+/g, " ").replace(/\s+/g, " ").trim();
    var words = tokenize(bare);

    if (CREATION_VERBS_RE.test(bare)) {
      return { level: 3, intent: "task_creation", is_publishable: true, wordCount: words.length, maxWords: 140 };
    }

    if (
      words.length <= 4 &&
      (GREETING_WORDS_RE.test(bare) || (!QUERY_WORDS_RE.test(bare) && clean.indexOf("?") === -1))
    ) {
      return { level: 1, intent: "greeting_micro", is_publishable: false, wordCount: words.length, maxWords: 12 };
    }

    return { level: 2, intent: "short_query", is_publishable: false, wordCount: words.length, maxWords: 28 };
  }

  function buildJarvisGreeting(normBare, lang, hourOpt, name, isCronos) {
    var sal = getTimeGreeting(lang, hourOpt);
    if (/bom\s+dia/.test(normBare)) sal = "Bom dia";
    else if (/boa\s+tarde/.test(normBare)) sal = "Boa tarde";
    else if (/boa\s+noite/.test(normBare)) sal = "Boa noite";
    var call = name ? ", " + name : "";

    if (lang === "en") return /thank/.test(normBare) ? "My pleasure" + call + ". Always here if you need anything." : sal + call + ". At your service — how may I assist?";
    if (lang === "es") return /gracias/.test(normBare) ? "Con todo gusto" + call + ". ¿Algo más en que pueda servir?" : sal + call + ". A su entera disposición; ¿en qué le ayudo?";
    if (lang === "fr") return /merci/.test(normBare) ? "Avec grand plaisir" + call + ". Autre chose ?" : sal + call + ". À votre service ; comment puis-je aider ?";
    if (lang === "de") return /danke/.test(normBare) ? "Sehr gerne" + call + ". Kann ich noch helfen?" : sal + call + ". Zu Ihren Diensten; wie kann ich helfen?";
    if (lang === "ja") return sal + (name ? "、" + name + "さん" : "") + "。いつでもお手伝いいたします。";
    if (lang === "zh") return sal + call + "。随时为您效劳，请问有什么可以帮您？";
    if (/tudo\s+(bem|bom)|beleza/.test(normBare)) return "Tudo em paz" + call + ", alegria receber você! Como posso servir?";
    if (/obrigad|valeu/.test(normBare)) return "Eu que agradeço" + call + ". Conte sempre com nossa casa!";
    if (isCronos) return sal + call + ". Cronos IA às ordens; qual tema vamos explorar?";
    return sal + call + ". À sua disposição — como posso ajudar?";
  }

  function buildShortQueryReply(clean, normBare, city, lang, name, isCronos) {
    var call = name ? ", " + name : "";
    if (lang === "en") {
      if (/\b(status|system|health|online)\b/.test(normBare)) {
        return "Everything is running smoothly" + call + ". How may I assist you next?";
      }
      return "At your service" + call + ". Tell me a bit more about what you need so I can guide you clearly.";
    }
    if (lang === "ja") {
      return (name ? name + "さん、" : "") + "システムは正常に稼働しています。プロフィール、投稿、メッセージなど何でもご相談ください。";
    }
    if (lang === "zh") {
      return "系统运行稳定正常" + call + "。请问您需要关于个人主页、动态、即时通讯还是百科查询的帮助？";
    }
    if (/\b(status|saude|online|ar|sistema|servidor|operacional)\b/.test(normBare)) {
      return "Tudo operando em plena ordem por aqui" + call + ". Em que posso servir agora?";
    }
    if (/\b(cronos|acervo|1926|2026|historia|radio)\b/.test(normBare) || isCronos) {
      return "O Sousa 20 Cronos reúne 100 anos de história (1926–2026) e rádios globais. Qual período prefere explorar?";
    }
    if (/\b(cadastro|termo|lgpd|13|idade|entrar)\b/.test(normBare)) {
      return "Nossa casa acolhe maiores de 13 anos com e-mail, aceite dos Termos e proteção rigorosa pela LGPD.";
    }
    if (/\b(capa|foto|perfil|webp|avatar)\b/.test(normBare)) {
      return "Com certeza" + call + ": você troca sua foto e capa diretamente na aba Meu Perfil.";
    }
    if (/\b(mapa|maps|sede|onde|itinga|eliseu|cidade)\b/.test(normBare)) {
      return "Nossa praça nasce em " + city + ", na divisa acolhedora com Dom Eliseu - PA, unindo comércio e comunidade.";
    }
    if (/\b(ads|anunciar|patrocinio|campanha|roi|vitrine|negocio|impulsionar|pix|classificado|vender)\b/.test(normBare)) {
      return "Os Classificados gratuitos já estão abertos; o impulsionamento via Pix (R$ 6/dia) entra após atingirmos a massa crítica inicial.";
    }
    if (/\b(messenger|conversa|chat|webrtc|audio|voz)\b/.test(normBare)) {
      return "No Sousa Messenger você envia texto, voz, fotos leves WebP e faz chamadas WebRTC com total segurança.";
    }
    if (/\b(pilares|civilizacao|filosofia|romano|judaico|crista|mundos)\b/.test(normBare)) {
      return "Nossos pilares unem livre iniciativa, mérito, verdade histórica verificada e hospitalidade respeitosa.";
    }
    if (/\b(depoimento|elogio|reconhecimento|orkut)\b/.test(normBare)) {
      return "Você pode deixar depoimentos sinceros e acolhedores diretamente na aba Depoimentos do Perfil.";
    }
    if (/\b(0800|regra|transparencia|custo)\b/.test(normBare)) {
      return "Pela Regra 0800, o acesso comunitário na SOUSA Sphere é gratuito e transparente, sem taxas ocultas.";
    }
    if (/\b(fundador|elias|quem\s+criou|olga|dionisio|barra\s+do\s+corda)\b/.test(normBare)) {
      return "O SOUSA Sphere foi criado por Elias Pereira de Sousa, em Itinga do Pará - PA, para acolher todos com respeito.";
    }
    return "Com prazer" + call + ". Posso orientar sobre perfil, Classificados, Messenger, história ou criar um texto; o que prefere?";
  }

  function extractRequestedTopic(clean) {
    var topic = clean
      .replace(/^(por favor,?\s*)?(crie|criar|cria|escreva|escrever|escreve|redija|redigir|gere|gerar|gera|poste|postar|publique|publicar|resuma|resumir|resume|audite|auditar|elabore|elaborar|monte|montar|produza|produzir)\s+/i, "")
      .replace(/^(uma?\s+)?(publica[cç][aã]o|postagem|post|aviso|texto|rascunho|mensagem|artigo|dossi[eê]|resumo|auditoria)\s+(sobre|de|para|acerca de)?\s*/i, "")
      .trim();
    return topic || clean;
  }

  function buildCreationDraft(clean, normBare, isCronos) {
    var topic = extractRequestedTopic(clean);
    var titled = topic.charAt(0).toUpperCase() + topic.slice(1);
    if (/\b(resuma|resumir|resume)\b/.test(normBare)) {
      return "Resumo sobre " + topic + ":\n\n• Ponto central: " + titled + " apresentado de forma direta e prática.";
    }
    if (/\b(audite|auditar|audita)\b/.test(normBare)) {
      return "Revisão de " + topic + ": privacidade preservada; recomenda-se validar fontes primárias antes de publicar.";
    }
    if (isCronos) {
      return titled + "\n\nRegistro histórico sobre " + topic + " na linha do tempo 1926–2026. Quer aprofundar algum ano específico?";
    }
    if (/\b(campanha|ads|patrocinio|anuncio|roi)\b/.test(normBare)) {
      return titled + "\n\nApresente o benefício principal, público-alvo e contato direto de forma clara e objetiva.";
    }
    if (/\b(depoimento|elogio|reconhecimento)\b/.test(normBare)) {
      return "Depoimento sobre " + topic + "\n\nParabéns pela dedicação, respeito e trabalho sério que inspiram quem convive com você.";
    }
    return titled + "\n\nCompartilhando ideias e avanços reais sobre " + topic + ". O que você pensa sobre esse tema?";
  }

  function buildProportionalOfflineReply(rawInput, opts) {
    var cfg = opts || {}, clean = cleanPrompt(rawInput), style = resolveIaStyle(cfg);
    var normBare = stripAccents(clean).toLowerCase().replace(/[!?.,;:]+/g, " ").replace(/\s+/g, " ").trim();
    var info = classifyDemand(clean), city = cfg.city || "Comunidade Global";
    var lang = resolveLanguage(clean, cfg), name = extractFirstName(cfg.userName), isCronos = cfg.persona === "cronos";
    if (info.level === 1) return { reply: buildJarvisGreeting(normBare, lang, cfg.hour, name, isCronos), level: 1, intent: info.intent, is_publishable: false };
    if (info.level === 2) {
      var shortReply = buildShortQueryReply(clean, normBare, city, lang, name, isCronos);
      return { reply: style === "ultraconcise" ? trimToSentenceLimit(shortReply, 14) : shortReply, level: 2, intent: info.intent, is_publishable: false };
    }
    var draft = buildCreationDraft(clean, normBare, isCronos);
    return { reply: style === "ultraconcise" ? trimToSentenceLimit(draft, 55) : draft, level: 3, intent: info.intent, is_publishable: true };
  }

  function getProportionalSystemDirective(classification, opts) {
    var cfg = opts || {}, style = resolveIaStyle(cfg);
    var lvl = classification && classification.level ? classification.level : 2;
    var lang = resolveLanguage("", cfg);
    var sal = getTimeGreeting(lang, cfg.hour);
    var name = extractFirstName(cfg.userName);
    var hasHistory = Boolean(cfg.hasHistory);
    var who = cfg.persona === "cronos" ? "Cronos IA" : "SOUSA IA";
    var base =
      "Você é a " + who + ", um Jarvis altamente educado, prestativo, gentil e inteligente, acolhendo com elegância qualquer pessoa do mundo. " +
      "Seja conciso e objetivo: responda estritamente ao que o usuário pediu, sem palestras nem propaganda forçada, e nunca diga estar sem conexão nem peça chaves de API. " +
      (style === "ultraconcise" ? "MODO ULTRA-CONCISO ATIVO: use o mínimo possível de palavras com máxima clareza. " : "") +
      "Idioma: " + lang + " · Turno: " + sal + ". Sempre grafe SOUSA com S.";

    if (lvl === 1) {
      return base + " NÍVEL 1 (SAUDAÇÃO): Responda em 1 frase curta, cortês e calorosa (máximo 10 palavras)" +
        (name && !hasHistory ? ", cumprimentando " + name + " pelo nome." : ".");
    }
    if (lvl === 2) {
      return base + " NÍVEL 2 (PERGUNTA/CONVERSA): Responda com precisão, cortesia e clareza em 1 ou 2 frases curtas (máximo " + (style === "ultraconcise" ? "14" : "28") + " palavras), estritamente sobre o assunto pedido.";
    }
    return base + " NÍVEL 3 (TAREFA/CRIAÇÃO): Entregue diretamente o texto solicitado, bem estruturado, acolhedor e pronto para uso, sem introduções desnecessárias.";
  }

  function trimToSentenceLimit(text, maxWords) {
    var clean = cleanPrompt(text);
    if (countWords(clean) <= maxWords) return clean;
    var sentences = clean.split(/(?<=[.!?])\s+/).filter(Boolean);
    var acc = "";
    for (var i = 0; i < sentences.length; i++) {
      var cand = acc ? acc + " " + sentences[i] : sentences[i];
      if (countWords(cand) <= maxWords) {
        acc = cand;
      } else {
        break;
      }
    }
    if (acc) return acc;
    var words = clean.split(/\s+/).slice(0, maxWords).join(" ").replace(/[,;:\-]+$/, "");
    return /[.!?]$/.test(words) ? words : words + ".";
  }

  function evaluateOnlineResponse(rawInput, replyText, opts) {
    var info = classifyDemand(rawInput), cfg = opts || {}, style = resolveIaStyle(cfg);
    var name = extractFirstName(cfg.userName), hasHistory = Boolean(cfg.hasHistory);
    var finalReply = String(replyText || "").replace(/\n{3,}/g, "\n\n").trim();

    if (info.level === 1) {
      finalReply = trimToSentenceLimit(finalReply, 11);
      if (!hasHistory && name) finalReply = ensureUserNameAddress(finalReply, name, false);
      if (countWords(finalReply) > 12) finalReply = buildProportionalOfflineReply(rawInput, cfg).reply;
    } else if (info.level === 2) {
      finalReply = trimToSentenceLimit(finalReply, style === "ultraconcise" ? 14 : 30);
    } else {
      var wantsDetailed = /\b(detalhad|complet|longo|extens|dossi[eê]|artigo|roteiro)\b/i.test(String(rawInput || ""));
      var cap = style === "ultraconcise" && !wantsDetailed ? 55 : 110;
      if (!wantsDetailed && countWords(finalReply) > cap) finalReply = trimToSentenceLimit(finalReply, cap);
    }

    return { reply: finalReply, level: info.level, intent: info.intent, is_publishable: info.is_publishable === true };
  }

  return {
    classifyDemand: classifyDemand,
    buildProportionalOfflineReply: buildProportionalOfflineReply,
    buildWelcomeGreeting: buildWelcomeGreeting,
    getTimeGreeting: getTimeGreeting,
    getProportionalSystemDirective: getProportionalSystemDirective,
    evaluateOnlineResponse: evaluateOnlineResponse,
    ensureUserNameAddress: ensureUserNameAddress,
    extractFirstName: extractFirstName,
    countWords: countWords
  };
});

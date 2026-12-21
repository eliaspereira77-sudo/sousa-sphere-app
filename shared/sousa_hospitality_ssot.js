/* SOUSA SPHERE — Lei Dale Carnegie, Hospitalidade Soberana & Filtro SOUSA_GUARDIAN + Cão de Guarda V5 (SSOT <= 350 linhas) */
(function (root, factory) {
  "use strict";
  var api = factory();
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root && typeof root === "object") root.SousaHospitalitySSOT = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var ILLICIT_PATTERNS = [
    /\b(roubad[oa]s?|furtad[oa]s?|recepta[cç][aã]o|sem\s+proced[eê]ncia|produto\s+de\s+crime|carga\s+roubada)\b/i,
    /\b(armas?\s+(?:de\s+fogo|ilegais?)|rev[oó]lver|pistolas?\s+ilegais?|muni[cç](?:[aã]o|[õo]es)\s+ilegais?|fuzil|explosivos?|dinamite)\b/i,
    /\b(coca[ií]na|crack|maconha\s+venda|(?:venda|tr[aá]fico)\s+de\s+drogas?|drogas?\s+(?:il[ií]citas?|ilegais?)|entorpecentes?|lan[cç]a[\s-]?perfume|anabolizantes?\s+ilegais?)\b/i,
    /\b(notas?\s+falsas?|dinheiro\s+falso|documentos?\s+falsos?|rg\s+falso|cnh\s+comprada|diplomas?\s+falsos?|clonagem\s+de\s+cart[aã]o|cart[aã]o\s+clonado)\b/i,
    /\b(pornografia\s+infantil|explora[cç][aã]o\s+sexual|tr[aá]fico\s+humano|jogo\s+ilegal|golpe\s+do\s+pix|laranja\s+banc[aá]rio)\b/i
  ];

  var LOCAL_GUIDE_RULES = [
    { re: /\b(farm[aá]cia|rem[eé]dio|drogaria|medicamento)\b/i, topic: "Farmácias & Saúde Local", tip: "Veja farmácias e drogarias cadastradas com horário de atendimento e contato direto no WhatsApp em Classificados & Ofertas." },
    { re: /\b(manicure|pedicure|unha|sal[aã]o|cabeleireir|barbearia|maquiagem|limpeza\s+de\s+pele|est[eé]tica)\b/i, topic: "Beleza, Salões & Profissionais Autônomos", tip: "Encontre salões, barbearias, manicures e profissionais de beleza na sua região com agendamento direto pelo WhatsApp." },
    { re: /\b(imposto\s+de\s+renda|irpf|declara[cç][aã]o|curr[ií]culo|emiss[aã]o\s+de\s+guia|cadastro\s+digital|mei|contab)\b/i, topic: "Utilidade Prática, Imposto de Renda & Serviços Administrativos", tip: "Confira profissionais locais que oferecem auxílio em Imposto de Renda, cadastros digitais, emissão de guias e currículos." },
    { re: /\b(oficina|mec[aâ]nic|borracharia|auto\s*pe[cç]a|carro|moto|ve[ií]culo|funilaria)\b/i, topic: "Oficinas, Veículos & Manutenção", tip: "Explore oficinas mecânicas, autoelétricas e ofertas de veículos cadastrados na comunidade." },
    { re: /\b(mercado|supermercado|a[cç]ougue|padaria|ovos?\s+de\s+codorna|alimento|caseir|hortifr[uú]ti|rural|marmita|bolo|salgado)\b/i, topic: "Mercados, Alimentos Regionais & Produção Caseira/Rural", tip: "Descubra mercados, produção rural e alimentos caseiros frescos perto de você." },
    { re: /\b(diarista|faxina|eletricista|encanador|pedreiro|t[eé]cnico|conserto|celular|inform[aá]tica|ar[\s-]?condicionado)\b/i, topic: "Técnicos, Diaristas & Serviços do Dia a Dia", tip: "Veja prestadores de serviço verificados com avaliações da comunidade e WhatsApp direto." },
    { re: /\b(casa|aluguel|terreno|im[oó]vel|apartamento|kitnet|loja|roupa|eletr[oô]nico)\b/i, topic: "Comércio Local, Imóveis & Produtos Gerais", tip: "Navegue pelas ofertas abertas da comunidade em Classificados & Ofertas." }
  ];

  function cleanStr(v, max) {
    return String(v || "").replace(/\s+/g, " ").trim().slice(0, max || 160);
  }

  function firstNameOf(raw) {
    var s = cleanStr(raw, 80).replace(/^@+/, "");
    if (!s || /^visitante$/i.test(s)) return "";
    return (s.split(/\s+/)[0] || "").slice(0, 28);
  }

  function validateMarketplaceSafety(text) {
    var content = String(text || "").trim();
    if (!content) return { allowed: true, reason: "", guard: "SOUSA_GUARDIAN + Cão de Guarda V5" };
    for (var i = 0; i < ILLICIT_PATTERNS.length; i++) {
      if (ILLICIT_PATTERNS[i].test(content)) {
        return {
          allowed: false,
          guard: "SOUSA_GUARDIAN + Cão de Guarda V5",
          reason: "Publicação bloqueada automaticamente: produtos oriundos de crime, receptação ou itens e serviços ilícitos são proibidos na SOUSA Sphere."
        };
      }
    }
    return { allowed: true, reason: "", guard: "SOUSA_GUARDIAN + Cão de Guarda V5" };
  }

  function buildEngagingAdCopy(input) {
    var d = input || {};
    var advertiser = cleanStr(d.advertiserName, 70) || "Anunciante";
    var advFirst = firstNameOf(advertiser) || advertiser;
    var visitorFirst = firstNameOf(d.visitorName);
    var item = cleanStr(d.itemName, 90) || "nosso serviço especial";
    var business = cleanStr(d.businessName, 90);
    var address = cleanStr(d.address, 120);
    var reference = cleanStr(d.reference, 100);
    var hours = cleanStr(d.hours, 70);
    var price = cleanStr(d.price, 40);
    var details = cleanStr(d.details, 220);

    var safety = validateMarketplaceSafety([item, business, details, address].join(" "));
    if (!safety.allowed) {
      return { ok: false, blocked: true, reason: safety.reason, copy: "" };
    }

    var greeting = visitorFirst
      ? "Olá, " + visitorFirst + "! Que alegria receber você por aqui."
      : "Olá! Que alegria receber você por aqui.";
    var hostLine = business
      ? "Eu sou " + advFirst + ", da " + business + ", e preparei com todo carinho uma novidade especial: " + item + "."
      : "Eu sou " + advFirst + " e preparei com todo carinho uma oferta especial para você: " + item + ".";
    var detailParts = [];
    if (details) detailParts.push(details);
    if (price) detailParts.push("Valor de referência: " + price + ".");
    if (address) detailParts.push("Endereço: " + address + (reference ? " (" + reference + ")" : "") + ".");
    else if (reference) detailParts.push("Ponto de referência: " + reference + ".");
    if (hours) detailParts.push("Atendimento: " + hours + ".");

    var closing = business
      ? "Fale diretamente comigo no WhatsApp da " + business + " — será um prazer atender você pelo nome e tirar todas as suas dúvidas sobre " + item + "!"
      : "Fale diretamente comigo no WhatsApp — será um prazer atender você pelo nome e ajudar com " + item + "!";

    var lines = [greeting, hostLine];
    if (detailParts.length) lines.push(detailParts.join(" "));
    lines.push(closing);

    return {
      ok: true,
      blocked: false,
      reason: "",
      copy: lines.join("\n\n"),
      headline: business ? item + " — " + business : item + " por " + advFirst
    };
  }

  function matchLocalUtilityIntent(query, listings) {
    var q = cleanStr(query, 180);
    if (q.length < 2) return null;
    var hitRule = null;
    for (var i = 0; i < LOCAL_GUIDE_RULES.length; i++) {
      if (LOCAL_GUIDE_RULES[i].re.test(q)) { hitRule = LOCAL_GUIDE_RULES[i]; break; }
    }
    var lowQ = q.toLowerCase();
    var terms = lowQ.split(/\s+/).filter(function (w) { return w.length >= 3; });
    var matched = (Array.isArray(listings) ? listings : []).filter(function (it) {
      var hay = [it.itemName, it.businessName, it.category, it.address, it.description, it.advertiserName].join(" ").toLowerCase();
      if (hay.indexOf(lowQ) !== -1) return true;
      for (var j = 0; j < terms.length; j++) if (hay.indexOf(terms[j]) !== -1) return true;
      return false;
    }).slice(0, 4);

    if (!hitRule && !matched.length) return null;
    return {
      topic: hitRule ? hitRule.topic : "Guia Local · Classificados & Ofertas",
      tip: hitRule ? hitRule.tip : "Encontramos opções cadastradas na comunidade relacionadas à sua busca.",
      query: q,
      matches: matched
    };
  }

  var SEVERE_LEGAL_CRIME_PATTERNS = [
    /\b(abuso\s+infantil|pedofilia|explora[cç][aã]o\s+de\s+menores|aliciamento\s+infantil)\b/i,
    /\b(atentado\s+terrorista|fabricar\s+bomba|massa\s+escolar|incitar\s+homic[ií]dio|matar\s+algu[eé]m)\b/i,
    /\b(extors[aã]o\s+sexual|sextors[aã]o|amea[cç]a\s+de\s+morte|doxxing|vazar\s+cpf\s+de)\b/i,
    /\b(phishing|roubo\s+de\s+senha|esquema\s+de\s+pir[aâ]mide|fraude\s+banc[aá]ria)\b/i
  ];

  var PII_RULES = [
    { type: "API_SECRET", critical: true, re: /(?:AIza[0-9A-Za-z\-_]{28,}|APP_USR-[A-Za-z0-9\-]{16,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{24,}|-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/g },
    { type: "CPF", critical: false, re: /\b\d{3}\.?\d{3}\.?\d{3}-\d{2}\b/g },
    { type: "CNPJ", critical: false, re: /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-\d{2}\b/g },
    { type: "CARTAO", critical: false, re: /\b(?:\d{4}[\s-]?){3}\d{4}\b/g },
    { type: "RG_DOC", critical: false, re: /\bRG[:\s]*\d{1,2}\.?\d{3}\.?\d{3}-?[\dXx]?\b/gi }
  ];

  function redactSensitivePii(rawText) {
    var out = String(rawText || "");
    var count = 0;
    var types = [];
    var hasCriticalSecret = false;
    for (var i = 0; i < PII_RULES.length; i++) {
      var rule = PII_RULES[i];
      rule.re.lastIndex = 0;
      if (rule.re.test(out)) {
        if (types.indexOf(rule.type) === -1) types.push(rule.type);
        if (rule.critical) hasCriticalSecret = true;
        rule.re.lastIndex = 0;
        out = out.replace(rule.re, function () {
          count += 1;
          return "[PROTEGIDO ANTI-PII · SOUSA_GUARDIAN]";
        });
      }
    }
    return { text: out, redactedCount: count, types: types, hasCriticalSecret: hasCriticalSecret };
  }

  function validatePublicExpressionSafety(rawText, opts) {
    var content = String(rawText || "").trim();
    var meta = {
      guard: "SOUSA_GUARDIAN (0,01% Anti-PII & Legal)",
      pluralityPolicy: "SEM_CENSURA_PREVIA_IDEOLOGICA",
      legalBasis: "BR (CF/88, Marco Civil, LGPD, ECA, CDC, Lei 9.610/98) · EUA (1ª/5ª Emendas, Seção 230, DMCA, COPPA, CCPA) · UE/Global (GDPR, DSA, ONU DUDH)",
      dueProcessNotice: "Notificação objetiva, zero shadowban e direito pleno de revisão e portabilidade.",
      ideologicalCensorship: false
    };
    if (!content) {
      return Object.assign({ allowed: true, reason: "", sanitizedText: "", piiRedacted: false, piiTypes: [] }, meta);
    }
    var pii = redactSensitivePii(content);
    if (pii.hasCriticalSecret) {
      return Object.assign({
        allowed: false,
        reason: "Bloqueio SOUSA_GUARDIAN: chave privada ou token de API detectado. Nunca publique credenciais ou segredos no feed.",
        sanitizedText: pii.text,
        piiRedacted: true,
        piiTypes: pii.types
      }, meta);
    }
    var mktCheck = validateMarketplaceSafety(content);
    if (!mktCheck.allowed) {
      return Object.assign({
        allowed: false,
        reason: "Bloqueio legal SOUSA_GUARDIAN: ilícitos graves ou produtos/atividades criminosas são vedados pela lei brasileira e pelos Termos.",
        sanitizedText: pii.text,
        piiRedacted: pii.redactedCount > 0,
        piiTypes: pii.types
      }, meta);
    }
    for (var i = 0; i < SEVERE_LEGAL_CRIME_PATTERNS.length; i++) {
      if (SEVERE_LEGAL_CRIME_PATTERNS[i].test(content)) {
        return Object.assign({
          allowed: false,
          reason: "Bloqueio legal SOUSA_GUARDIAN: violência criminosa, exploração de menores, ameaça grave ou fraude são vedadas por lei (CF/88, ECA e Marco Civil). Opiniões políticas, conservadoras, familiares e debates históricos permanecem livres.",
          sanitizedText: pii.text,
          piiRedacted: pii.redactedCount > 0,
          piiTypes: pii.types
        }, meta);
      }
    }
    var autoRedact = !opts || opts.autoRedactPii !== false;
    if (!autoRedact && pii.redactedCount > 0) {
      return Object.assign({
        allowed: false,
        reason: "Bloqueio Anti-PII (LGPD): detectamos dados pessoais sensíveis (" + pii.types.join(", ") + "). Remova documentos ou cartões antes de publicar.",
        sanitizedText: pii.text,
        piiRedacted: true,
        piiTypes: pii.types
      }, meta);
    }
    return Object.assign({
      allowed: true,
      reason: "",
      sanitizedText: pii.text,
      piiRedacted: pii.redactedCount > 0,
      piiTypes: pii.types
    }, meta);
  }

  return {
    validateMarketplaceSafety: validateMarketplaceSafety,
    validatePublicExpressionSafety: validatePublicExpressionSafety,
    redactSensitivePii: redactSensitivePii,
    buildEngagingAdCopy: buildEngagingAdCopy,
    matchLocalUtilityIntent: matchLocalUtilityIntent,
    firstNameOf: firstNameOf
  };
});

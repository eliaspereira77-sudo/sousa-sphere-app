/* SOUSA SPHERE — Marketplace USB Bridge (SSOT <= 350 linhas)
   Cartuchos plugáveis ml/shp/amz via registrarCartucho().
   Bridge = dados apenas: zero DOM, zero CSS, zero abas.
   Quem renderiza é a vitrine; classificados e AfiliadosPro intocados.
   Credenciais nunca no cliente: consome endpoint próprio (proxy).
   Config opcional: window.SOUSA_MARKETPLACE_CONFIG =
     { endpoints: { ml, shp, amz }, tags: { ml, shp, amz }, ttlMs } */
(function () {
  "use strict";
  if (window.SousaMarketplaceUsbBridge) return; // trava: instalação única

  var TTL_PADRAO = 5 * 60 * 1000;
  var TIMEOUT_MS = 8000;
  var LIMITE_MAX = 60;

  // Contrato SSOT do produto normalizado (única fonte de verdade).
  var CONTRATO = Object.freeze({
    versao: 1,
    campos: Object.freeze(["id", "fonte", "externalId", "titulo",
      "precoCentavos", "precoOriginalCentavos", "moeda", "imagemUrl",
      "afiliadoUrl", "vendedor", "avaliacao", "vendas", "categoria",
      "coletadoEm", "expiraEm", "status"])
  });

  var cartuchos = new Map();   // id -> cartucho congelado
  var cache = new Map();       // chave -> { envelope, expiraEm }
  var emVoo = new Map();       // trava: uma coleta por chave
  var saudePorFonte = {};      // id -> { estado, total, erro, em }

  function config() { return window.SOUSA_MARKETPLACE_CONFIG || {}; }
  function texto(v) { return typeof v === "string" ? v.trim() : ""; }
  function numero(v) { var n = Number(v); return isFinite(n) ? n : null; }
  function centavos(v) {
    var n = numero(v);
    return n === null || n < 0 ? null : Math.round(n * 100);
  }
  function agoraIso() { return new Date().toISOString(); }

  // Trava de URL: só https e domínio da própria fonte.
  function urlSegura(bruta, dominios) {
    try {
      var u = new URL(texto(bruta));
      if (u.protocol !== "https:") return "";
      var ok = (dominios || []).some(function (d) {
        return u.hostname === d || u.hostname.endsWith("." + d);
      });
      return ok ? u.toString() : "";
    } catch (e) { return ""; }
  }

  // Valida e congela o produto no contrato SSOT; inválido -> null.
  function normalizar(bruto, cartucho) {
    if (!bruto || typeof bruto !== "object") return null;
    var p;
    try { p = cartucho.mapear(bruto) || {}; } catch (e) { return null; }
    var externalId = texto(String(p.externalId == null ? "" : p.externalId));
    var titulo = texto(p.titulo);
    var preco = numero(p.precoCentavos);
    var afiliadoUrl = urlSegura(p.afiliadoUrl, cartucho.dominios);
    if (!externalId || !titulo || preco === null || preco < 0 || !afiliadoUrl) return null;
    if (cartucho.aplicarAfiliado) {
      afiliadoUrl = urlSegura(cartucho.aplicarAfiliado(afiliadoUrl), cartucho.dominios) || afiliadoUrl;
    }
    var ttl = numero(config().ttlMs) || TTL_PADRAO;
    var coletado = Date.now();
    return Object.freeze({
      id: cartucho.id + ":" + externalId,
      fonte: cartucho.id,
      externalId: externalId,
      titulo: titulo.slice(0, 300),
      precoCentavos: Math.round(preco),
      precoOriginalCentavos: numero(p.precoOriginalCentavos) === null
        ? null : Math.round(numero(p.precoOriginalCentavos)),
      moeda: "BRL",
      imagemUrl: urlSegura(p.imagemUrl, cartucho.dominiosImagem || cartucho.dominios),
      afiliadoUrl: afiliadoUrl,
      vendedor: texto(p.vendedor) || null,
      avaliacao: numero(p.avaliacao),
      vendas: numero(p.vendas) === null ? null : Math.round(numero(p.vendas)),
      categoria: texto(p.categoria) || null,
      coletadoEm: new Date(coletado).toISOString(),
      expiraEm: new Date(coletado + ttl).toISOString(),
      status: "atual"
    });
  }

  // Registro extensível: novo marketplace = novo cartucho, sem tocar o resto.
  // Travas: id válido, buscar/mapear obrigatórios, duplicado recusado.
  function registrarCartucho(cartucho) {
    if (!cartucho || !/^[a-z]{2,8}$/.test(texto(cartucho.id))) return false;
    if (typeof cartucho.buscar !== "function") return false;
    if (typeof cartucho.mapear !== "function") return false;
    if (!Array.isArray(cartucho.dominios) || !cartucho.dominios.length) return false;
    if (cartuchos.has(cartucho.id)) return false; // zero duplicidade
    cartuchos.set(cartucho.id, Object.freeze({
      id: cartucho.id,
      nome: texto(cartucho.nome) || cartucho.id,
      dominios: Object.freeze(cartucho.dominios.slice()),
      dominiosImagem: cartucho.dominiosImagem
        ? Object.freeze(cartucho.dominiosImagem.slice()) : null,
      buscar: cartucho.buscar,
      mapear: cartucho.mapear,
      aplicarAfiliado: typeof cartucho.aplicarAfiliado === "function"
        ? cartucho.aplicarAfiliado : null
    }));
    saudePorFonte[cartucho.id] = { estado: "registrado", total: 0, erro: null, em: agoraIso() };
    return true;
  }

  function endpoint(fonte) {
    var eps = config().endpoints || {};
    return texto(eps[fonte]) || "/api/marketplace/" + fonte;
  }

  function buscarJson(url) {
    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, TIMEOUT_MS) : null;
    return fetch(url, { credentials: "same-origin", signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) {
        if (!r.ok) throw new Error("http_" + r.status);
        return r.json();
      })
      .then(function (j) { if (timer) clearTimeout(timer); return j; },
        function (e) { if (timer) clearTimeout(timer); throw e; });
  }

  function extrairLista(payload) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== "object") return [];
    var chaves = ["itens", "items", "results", "data", "produtos"];
    for (var i = 0; i < chaves.length; i++) {
      if (Array.isArray(payload[chaves[i]])) return payload[chaves[i]];
    }
    return [];
  }

  // Busca padrão dos cartuchos embutidos: endpoint próprio, sem segredos.
  function buscaPadrao(fonte) {
    return function (opcoes) {
      var sep = endpoint(fonte).indexOf("?") >= 0 ? "&" : "?";
      var url = endpoint(fonte) + sep + "limite=" + opcoes.limite +
        (opcoes.consulta ? "&q=" + encodeURIComponent(opcoes.consulta) : "");
      return buscarJson(url).then(extrairLista);
    };
  }

  function coletarFonte(cartucho, opcoes) {
    return Promise.resolve()
      .then(function () { return cartucho.buscar(opcoes); })
      .then(function (brutos) {
        var vistos = new Set();
        var itens = [];
        (Array.isArray(brutos) ? brutos : []).forEach(function (b) {
          var p = normalizar(b, cartucho);
          if (p && !vistos.has(p.id)) { vistos.add(p.id); itens.push(p); }
        });
        saudePorFonte[cartucho.id] = { estado: "ok", total: itens.length, erro: null, em: agoraIso() };
        return { fonte: cartucho.id, itens: itens, erro: null };
      })
      .catch(function (e) { // falha de uma fonte nunca derruba as outras
        var erro = texto(e && e.message) || "erro_desconhecido";
        saudePorFonte[cartucho.id] = { estado: "erro", total: 0, erro: erro, em: agoraIso() };
        return { fonte: cartucho.id, itens: [], erro: erro };
      });
  }

  function listar(opcoes) {
    opcoes = opcoes || {};
    var limite = Math.max(1, Math.min(LIMITE_MAX, Math.round(numero(opcoes.limite) || 12)));
    var consulta = texto(opcoes.consulta);
    var fontes = (Array.isArray(opcoes.fontes) && opcoes.fontes.length
      ? opcoes.fontes : Array.from(cartuchos.keys()))
      .filter(function (f) { return cartuchos.has(f); });
    var chave = fontes.join(",") + "|" + consulta + "|" + limite;
    var guardado = cache.get(chave);
    if (!opcoes.forcar && guardado && guardado.expiraEm > Date.now()) {
      return Promise.resolve(guardado.envelope);
    }
    if (emVoo.has(chave)) return emVoo.get(chave); // trava anti-coleta dupla
    var promessa = Promise.all(fontes.map(function (f) {
      return coletarFonte(cartuchos.get(f), { consulta: consulta, limite: limite });
    })).then(function (resultados) {
      var itens = [];
      var estadoFontes = {};
      resultados.forEach(function (r) {
        estadoFontes[r.fonte] = { estado: r.erro ? "erro" : "ok", total: r.itens.length, erro: r.erro };
        itens = itens.concat(r.itens);
      });
      var envelope = Object.freeze({
        itens: Object.freeze(itens.slice(0, limite)),
        fontes: Object.freeze(estadoFontes),
        geradoEm: agoraIso(),
        contrato: CONTRATO.versao
      });
      var ttl = numero(config().ttlMs) || TTL_PADRAO;
      cache.set(chave, { envelope: envelope, expiraEm: Date.now() + ttl });
      emVoo.delete(chave);
      return envelope;
    });
    emVoo.set(chave, promessa);
    return promessa;
  }

  function obter(id) {
    var achado = null;
    cache.forEach(function (entrada) {
      entrada.envelope.itens.forEach(function (p) { if (p.id === id) achado = p; });
    });
    return achado;
  }

  function saude() {
    var copia = {};
    Object.keys(saudePorFonte).forEach(function (k) {
      copia[k] = Object.assign({}, saudePorFonte[k]);
    });
    return Object.freeze(copia);
  }

  // ---- Cartucho Mercado Livre (ml) ----
  registrarCartucho({
    id: "ml", nome: "Mercado Livre",
    dominios: ["mercadolivre.com.br", "mercadolibre.com"],
    dominiosImagem: ["mlstatic.com"],
    buscar: buscaPadrao("ml"),
    mapear: function (b) {
      return {
        externalId: b.id, titulo: b.title || b.titulo,
        precoCentavos: centavos(b.price != null ? b.price : b.preco),
        precoOriginalCentavos: centavos(b.original_price),
        imagemUrl: b.secure_thumbnail || b.thumbnail || b.imagemUrl,
        afiliadoUrl: b.permalink || b.afiliadoUrl || b.url,
        vendedor: b.seller && (b.seller.nickname || String(b.seller.id || "")),
        avaliacao: b.reviews && b.reviews.rating_average,
        vendas: b.sold_quantity, categoria: b.category_id
      };
    }
  });

  // ---- Cartucho Shopee (shp) ----
  registrarCartucho({
    id: "shp", nome: "Shopee",
    dominios: ["shopee.com.br"],
    dominiosImagem: ["shopee.com.br", "susercontent.com"],
    buscar: buscaPadrao("shp"),
    mapear: function (b) {
      var precoBruto = numero(b.price != null ? b.price : b.preco);
      // Shopee entrega preço x100000; proxy decimal também é aceito.
      var precoCent = precoBruto === null ? null
        : precoBruto > 10000 ? Math.round(precoBruto / 1000) : centavos(precoBruto);
      var imagem = texto(b.image || b.imagemUrl);
      if (imagem && imagem.indexOf("http") !== 0) {
        imagem = "https://cf.shopee.com.br/file/" + imagem;
      }
      return {
        externalId: b.itemid != null ? String(b.shopid || "") + "-" + b.itemid : b.id,
        titulo: b.name || b.titulo,
        precoCentavos: precoCent,
        precoOriginalCentavos: null,
        imagemUrl: imagem,
        afiliadoUrl: b.afiliadoUrl || b.url ||
          (b.shopid && b.itemid
            ? "https://shopee.com.br/product/" + b.shopid + "/" + b.itemid : ""),
        vendedor: b.shop_name || b.vendedor,
        avaliacao: b.item_rating && b.item_rating.rating_star,
        vendas: b.historical_sold != null ? b.historical_sold : b.sold,
        categoria: b.catid != null ? String(b.catid) : b.categoria
      };
    }
  });

  // ---- Cartucho Amazon (amz) — aprovado por Elias ----
  registrarCartucho({
    id: "amz", nome: "Amazon",
    dominios: ["amazon.com.br", "amzn.to"],
    dominiosImagem: ["media-amazon.com", "images-amazon.com"],
    buscar: buscaPadrao("amz"),
    mapear: function (b) {
      var preco = b.price && typeof b.price === "object" ? b.price.amount : b.price;
      var imagem = b.imagemUrl || b.image ||
        (b.images && b.images.primary && b.images.primary.large && b.images.primary.large.url);
      return {
        externalId: b.asin || b.id, titulo: b.title || b.titulo,
        precoCentavos: centavos(preco != null ? preco : b.preco),
        precoOriginalCentavos: centavos(b.original_price),
        imagemUrl: imagem,
        afiliadoUrl: b.detailPageURL || b.afiliadoUrl || b.url ||
          (b.asin ? "https://www.amazon.com.br/dp/" + b.asin : ""),
        vendedor: b.seller || b.vendedor,
        avaliacao: b.rating || b.avaliacao,
        vendas: b.sales || b.vendas,
        categoria: b.category || b.categoria
      };
    },
    aplicarAfiliado: function (url) {
      // Reusa a tag da vitrine em tempo de execução: zero duplicidade.
      var tag = texto((config().tags || {}).amz) ||
        texto(window.SousaVitrineSoberana && window.SousaVitrineSoberana.affiliateTag);
      if (!tag) return url;
      var u = new URL(url);
      if (!u.searchParams.get("tag")) u.searchParams.set("tag", tag);
      return u.toString();
    }
  });

  window.SousaMarketplaceUsbBridge = Object.freeze({
    contrato: CONTRATO,
    registrarCartucho: registrarCartucho,
    listar: listar,
    obter: obter,
    saude: saude,
    cartuchos: function () { return Array.from(cartuchos.keys()); }
  });
})();

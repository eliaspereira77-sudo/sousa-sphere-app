/**
 * SOUSA Sphere — Web App Cloud da SOUSA IA (Google Apps Script · Regra 0800 · SSOT <= 350 linhas)
 *
 * Implantação segura (zero chaves no frontend / zero localhost):
 * 1. Cole este arquivo em script.google.com (novo projeto).
 * 2. Em Configurações do Projeto -> Propriedades do Script, crie:
 *      GEMINI_API_KEY = <sua chave Gemini>
 *      SOUSA_IA_MODEL = gemini-2.5-flash (opcional)
 * 3. Implantar -> Nova implantação -> App da Web:
 *      Executar como: Eu | Quem pode acessar: Qualquer pessoa
 * 4. Copie a URL https://script.google.com/macros/s/.../exec e informe em:
 *      <meta name="sousa-ia-endpoint" content="https://script.google.com/macros/s/.../exec">
 *      ou VITE_SOUSA_IA_CLOUD_URL (sem nunca colocar a API key no HTML/JS).
 */

var SOUSA_IA_SYS_PROMPT =
  'Você é a SOUSA IA da SOUSA Sphere e Sousa Messenger. Responda em português do Brasil de forma objetiva, respeitosa, proporcional ao pedido e sem propaganda. Sempre grafe SOUSA com S.';

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonOut_({
    ok: true,
    service: 'SOUSA IA Cloud (Google Apps Script)',
    status: 'online',
    timestamp_utc: new Date().toISOString()
  });
}

function doPost(e) {
  try {
    var body = {};
    if (e && e.postData && e.postData.contents) {
      body = JSON.parse(e.postData.contents);
    }
    var prompt = String(body.prompt || body.message || '').trim().slice(0, 2000);
    if (!prompt) {
      return jsonOut_({ ok: false, error: 'Envie uma mensagem para a SOUSA IA.' });
    }

    var props = PropertiesService.getScriptProperties();
    var apiKey = String(props.getProperty('GEMINI_API_KEY') || '').trim();
    var model = String(props.getProperty('SOUSA_IA_MODEL') || 'gemini-2.5-flash').trim();
    if (!apiKey) {
      return jsonOut_({ ok: false, error: 'GEMINI_API_KEY não configurada em Propriedades do Script.' });
    }

    var contents = [];
    var hist = Array.isArray(body.history) ? body.history.slice(-6) : [];
    for (var i = 0; i < hist.length; i++) {
      var h = hist[i];
      if (!h || typeof h.text !== 'string' || !h.text.trim()) continue;
      contents.push({
        role: h.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: h.text.trim().slice(0, 1200) }]
      });
    }
    contents.push({ role: 'user', parts: [{ text: prompt }] });

    var url = 'https://generativelanguage.googleapis.com/v1beta/models/' +
      encodeURIComponent(model) + ':generateContent';

    var resp = UrlFetchApp.fetch(url, {
      method: 'post',
      muteHttpExceptions: true,
      contentType: 'application/json',
      headers: { 'x-goog-api-key': apiKey },
      payload: JSON.stringify({
        system_instruction: { parts: [{ text: SOUSA_IA_SYS_PROMPT }] },
        contents: contents
      })
    });

    var code = resp.getResponseCode();
    var raw = resp.getContentText() || '{}';
    var data = JSON.parse(raw);
    if (code < 200 || code >= 300) {
      return jsonOut_({ ok: false, error: 'Falha no provedor IA (HTTP ' + code + ').' });
    }

    var reply =
      data && data.candidates && data.candidates[0] &&
      data.candidates[0].content && data.candidates[0].content.parts &&
      data.candidates[0].content.parts[0] &&
      String(data.candidates[0].content.parts[0].text || '').trim();

    if (!reply) {
      return jsonOut_({ ok: false, error: 'Resposta vazia do provedor IA.' });
    }

    return jsonOut_({
      ok: true,
      reply: reply,
      is_publishable: false,
      engine: 'SOUSA IA Cloud (GAS)'
    });
  } catch (err) {
    return jsonOut_({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

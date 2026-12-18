/**
 * SOUSA Sphere — Ponte Solene Sphere (Google Apps Script · SSOT · <= 350 linhas)
 * Trata array vazio [] em /conversations criando nova conversa via POST antes de enviar mensagem
 * e aceita qualquer status HTTP 2xx (code >= 200 && code < 300).
 */

function getSoleneConfig_() {
  var props = PropertiesService.getScriptProperties();
  var baseUrl = String(props.getProperty('SOLENE_API_BASE') || '').trim().replace(/\/+$/, '');
  var apiKey = String(props.getProperty('SOLENE_API_KEY') || '').trim();
  if (!baseUrl || !/^https:\/\//i.test(baseUrl)) {
    throw new Error('Configuração inválida: SOLENE_API_BASE deve iniciar com https://.');
  }
  if (!apiKey) {
    throw new Error('Configuração inválida: defina SOLENE_API_KEY em Script Properties.');
  }
  return { baseUrl: baseUrl, apiKey: apiKey };
}

function isHttp2xx_(code) {
  return typeof code === 'number' && code >= 200 && code < 300;
}

function soleneRequest_(method, endpoint, payloadObj) {
  var cfg = getSoleneConfig_();
  var options = {
    method: method,
    muteHttpExceptions: true,
    contentType: 'application/json',
    headers: {
      Authorization: 'Bearer ' + cfg.apiKey,
      Accept: 'application/json'
    }
  };
  if (payloadObj !== undefined && payloadObj !== null) {
    options.payload = JSON.stringify(payloadObj);
  }
  var resp = UrlFetchApp.fetch(cfg.baseUrl + endpoint, options);
  var code = resp.getResponseCode();
  var text = resp.getContentText() || '';
  if (!isHttp2xx_(code)) {
    throw new Error('Falha Solene Sphere (' + method + ' ' + endpoint + '): HTTP ' + code);
  }
  if (!text.trim()) {
    return { statusCode: code, data: null };
  }
  try {
    return { statusCode: code, data: JSON.parse(text) };
  } catch (_err) {
    return { statusCode: code, data: { raw: text } };
  }
}

function ensureSoleneConversation_(recipientId, subject) {
  var listRes = soleneRequest_('get', '/conversations');
  var list = Array.isArray(listRes.data)
    ? listRes.data
    : (listRes.data && Array.isArray(listRes.data.conversations) ? listRes.data.conversations : []);

  if (list.length > 0) {
    for (var i = 0; i < list.length; i++) {
      var item = list[i];
      if (!recipientId || String(item.recipient_id || item.participant_id || '') === String(recipientId)) {
        if (item.id) return String(item.id);
      }
    }
    if (list[0] && list[0].id) return String(list[0].id);
  }

  var createdRes = soleneRequest_('post', '/conversations', {
    recipient_id: String(recipientId || 'default').slice(0, 120),
    subject: String(subject || 'Atendimento SOUSA Sphere').slice(0, 160)
  });
  var created = createdRes.data || {};
  var newId = created.id || (created.conversation && created.conversation.id) || '';
  if (!newId) {
    throw new Error('Não foi possível obter o ID da nova conversa criada via POST /conversations.');
  }
  return String(newId);
}

function sendSoleneMessage(recipientId, messageText, subject) {
  var cleanText = String(messageText || '').trim();
  if (!cleanText) {
    throw new Error('Informe o texto da mensagem antes de enviar.');
  }
  if (cleanText.length > 5000) {
    throw new Error('Mensagem excede o limite de 5000 caracteres.');
  }
  var conversationId = ensureSoleneConversation_(recipientId, subject);
  var sendRes = soleneRequest_(
    'post',
    '/conversations/' + encodeURIComponent(conversationId) + '/messages',
    { content: cleanText }
  );
  return {
    ok: isHttp2xx_(sendRes.statusCode),
    statusCode: sendRes.statusCode,
    conversationId: conversationId,
    data: sendRes.data
  };
}

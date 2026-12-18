/**
 * SOUSA SPHERE — BLINDAGEM CLIENTE TIER-1 V3 (SSOT · <= 350 linhas)
 * Local-timezone 13-120 Age Gate | Keyset (created_at, id) | bitmap.close() | Anti-XSS
 */
const SousaSphereShield = (() => {
  const MAX_BYTES = 150 * 1024;
  const MAX_WIDTH = 1280;
  const MEDIA_REGEX = /^https:\/\/([a-z0-9.-]+\.r2\.dev|cdn\.sousasphere\.com)\/[a-zA-Z0-9/_-]+\.webp$/;

  let cursorTime = null;
  let cursorId = null;

  function isAtLeast13(birthDateISO) {
    const raw = String(birthDateISO || '').trim();
    const parts = raw.split('-');
    if (parts.length !== 3) return false;
    const ano = Number(parts[0]);
    const mes = Number(parts[1]);
    const dia = Number(parts[2]);
    if (!Number.isInteger(ano) || !Number.isInteger(mes) || !Number.isInteger(dia)) return false;
    if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return false;

    const dob = new Date(ano, mes - 1, dia);
    if (dob.getFullYear() !== ano || dob.getMonth() !== mes - 1 || dob.getDate() !== dia) {
      return false;
    }

    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const maxDob = new Date(today.getFullYear() - 13, today.getMonth(), today.getDate());
    const minDob = new Date(today.getFullYear() - 120, today.getMonth(), today.getDate());
    return dob <= maxDob && dob >= minDob;
  }

  async function compressToWebP(file) {
    if (!file || !String(file.type || '').startsWith('image/')) {
      throw new Error('Arquivo inválido. Envie apenas imagens.');
    }
    const bitmap = await createImageBitmap(file);
    try {
      const scale = Math.min(1, MAX_WIDTH / bitmap.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Contexto gráfico 2D indisponível.');
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);

      let quality = 0.80;
      while (quality >= 0.25) {
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', quality));
        if (blob && blob.size <= MAX_BYTES) return blob;
        quality -= 0.10;
      }
      throw new Error('Imagem excede 150 KB mesmo após compressão.');
    } finally {
      bitmap.close();
    }
  }

  function resetFeedCursor() {
    cursorTime = null;
    cursorId = null;
  }

  async function fetchFeedPage(supabaseClient, pageSize = 20) {
    const safeLimit = Math.min(50, Math.max(1, Number(pageSize) || 20));
    const { data, error } = await supabaseClient.rpc('get_feed_keyset', {
      p_cursor_time: cursorTime,
      p_cursor_id: cursorId,
      p_limit: safeLimit
    });
    if (error) throw error;
    if (Array.isArray(data) && data.length > 0) {
      const last = data[data.length - 1];
      cursorTime = last.created_at;
      cursorId = last.id;
    }
    return data || [];
  }

  async function publishPostIdempotent(
    supabaseClient,
    { authorId, content, mediaUrl = null, mediaSize = null, isAI, idempotencyKey = null }
  ) {
    if (typeof isAI !== 'boolean') throw new Error('Etiqueta obrigatória de IA não informada.');
    if (mediaUrl && !MEDIA_REGEX.test(mediaUrl)) throw new Error('Domínio de mídia não autorizado.');

    const key = idempotencyKey || crypto.randomUUID();
    const { data, error } = await supabaseClient.from('posts').insert([{
      author_id: authorId,
      idempotency_key: key,
      content: String(content || '').trim(),
      media_url: mediaUrl,
      media_size_bytes: mediaSize,
      is_ai_generated: isAI
    }]).select().single();

    if (error) throw error;
    return data;
  }

  function renderPostElement(post) {
    const card = document.createElement('article');
    card.className = 'sc-post-card';

    const header = document.createElement('div');
    header.className = 'sc-post-header';

    const author = document.createElement('strong');
    author.textContent = post.display_name || 'Usuário';
    header.appendChild(author);

    if (post.is_verified) {
      const verified = document.createElement('span');
      verified.className = 'sc-verified-badge';
      verified.textContent = 'Verificado';
      header.appendChild(verified);
    }

    if (post.is_ai_generated) {
      const aiBadge = document.createElement('span');
      aiBadge.className = 'sc-ai-label';
      aiBadge.textContent = 'Gerado por IA';
      header.appendChild(aiBadge);
    }

    const body = document.createElement('p');
    body.textContent = post.content;
    card.append(header, body);

    if (post.media_url && MEDIA_REGEX.test(post.media_url)) {
      const img = document.createElement('img');
      img.src = post.media_url;
      img.loading = 'lazy';
      img.decoding = 'async';
      img.alt = 'Mídia da publicação';
      card.appendChild(img);
    }
    return card;
  }

  const api = {
    isAtLeast13,
    compressToWebP,
    resetFeedCursor,
    fetchFeedPage,
    fetchFeedKeyset: fetchFeedPage,
    publishPostIdempotent,
    renderPostElement
  };

  if (typeof globalThis !== 'undefined') {
    globalThis.SousaSphereShield = api;
    globalThis.SousaSphereShield = api;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  return api;
})();

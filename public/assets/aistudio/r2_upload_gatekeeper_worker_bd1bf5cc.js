/**
 * SOUSA SPHERE — CLOUDFLARE WORKER GATEKEEPER ZERO-TRUST V3 (R2 UPLOAD)
 * Valida: Content-Length <= 150KB | CORS Allowlist | JWT Supabase | Turnstile + IP | Magic Bytes RIFF/WEBP
 */
export default {
  async fetch(request, env) {
    const reqOrigin = request.headers.get('Origin');
    const originCheck = resolveOrigin(reqOrigin, env.ALLOWED_ORIGINS);
    const allowedOrigin = originCheck.headerOrigin;
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(allowedOrigin) });
    }
    if (request.method !== 'POST') {
      return jsonError('Método não permitido', 405, allowedOrigin);
    }
    if (reqOrigin && !originCheck.allowed) {
      return jsonError('Origem não autorizada para upload', 403, allowedOrigin);
    }

    const supabaseUrl = String(env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const r2PublicBase = String(env.R2_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
    if (
      !/^https:\/\//i.test(supabaseUrl) ||
      !/^https:\/\//i.test(r2PublicBase) ||
      !env.SUPABASE_ANON_KEY ||
      !env.TURNSTILE_SECRET_KEY
    ) {
      return jsonError('Configuração HTTPS ou credenciais inválidas no Gatekeeper', 500, allowedOrigin);
    }

    const contentLength = Number(request.headers.get('Content-Length') || 0);
    if (!Number.isFinite(contentLength) || contentLength <= 0 || contentLength > 153600) {
      return jsonError('Content-Length inválido ou acima de 150 KB', 413, allowedOrigin);
    }

    try {
      const authHeader = request.headers.get('Authorization') || '';
      if (!authHeader.startsWith('Bearer ')) {
        return jsonError('Token ausente', 401, allowedOrigin);
      }
      const userRes = await fetch(`${supabaseUrl}/auth/v1/user`, {
        headers: { Authorization: authHeader, apikey: env.SUPABASE_ANON_KEY }
      });
      if (!userRes.ok) return jsonError('Sessão inválida', 401, allowedOrigin);
      const user = await userRes.json();
      const userId = String(user?.id || '');
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId)) {
        return jsonError('Identificador de usuário inválido', 401, allowedOrigin);
      }

      const turnstileToken = request.headers.get('X-Turnstile-Token');
      if (!turnstileToken) return jsonError('Desafio anti-bot obrigatório', 403, allowedOrigin);

      const clientIp = request.headers.get('CF-Connecting-IP') || '';
      const verifyBody = new URLSearchParams({
        secret: env.TURNSTILE_SECRET_KEY,
        response: turnstileToken
      });
      if (clientIp) verifyBody.set('remoteip', clientIp);

      const verifyRes = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: verifyBody
      });
      const verifyData = await verifyRes.json();
      if (!verifyData.success) return jsonError('Falha na verificação anti-bot', 403, allowedOrigin);

      const buffer = await request.arrayBuffer();
      if (buffer.byteLength === 0 || buffer.byteLength > 153600) {
        return jsonError('Arquivo excede o limite rigoroso de 150 KB', 413, allowedOrigin);
      }

      const bytes = new Uint8Array(buffer.slice(0, 12));
      const isRIFF = bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46;
      const isWEBP = bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
      if (!isRIFF || !isWEBP) {
        return jsonError('Formato inválido: apenas WebP real (RIFF/WEBP) é aceito', 415, allowedOrigin);
      }

      const objectKey = `media/${userId}/${crypto.randomUUID()}.webp`;
      await env.SOUSA_R2_BUCKET.put(objectKey, buffer, {
        httpMetadata: { contentType: 'image/webp', cacheControl: 'public, max-age=31536000, immutable' }
      });

      return new Response(JSON.stringify({
        url: `${r2PublicBase}/${objectKey}`,
        size_bytes: buffer.byteLength
      }), {
        status: 201,
        headers: { 'Content-Type': 'application/json', ...corsHeaders(allowedOrigin) }
      });
    } catch {
      return jsonError('Erro interno controlado no Gatekeeper', 500, allowedOrigin);
    }
  }
};

function resolveOrigin(reqOrigin, allowlistStr) {
  const list = (allowlistStr || 'https://sousasphere.com,https://www.sousasphere.com')
    .split(',').map((s) => s.trim()).filter(Boolean);
  if (reqOrigin && list.includes(reqOrigin)) {
    return { allowed: true, headerOrigin: reqOrigin };
  }
  return { allowed: false, headerOrigin: list[0] };
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, X-Turnstile-Token',
    'X-Content-Type-Options': 'nosniff'
  };
}

function jsonError(msg, status, origin) {
  return new Response(JSON.stringify({ error: msg }), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(origin) }
  });
}

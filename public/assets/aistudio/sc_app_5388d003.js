/**
 * SOUSA SPHERE — CONTROLADOR MODULAR CSP-SAFE (V3 · <= 350 linhas)
 * HTTPS Enforcement | Validação 13-120 via SousaSphereShield | sessionStorage | Selo IA Comunidades/PlayTV
 */
document.addEventListener('DOMContentLoaded', () => {
  const SIGNUP_SESSION_KEY = 'sousa_sphere_signup_verified_v1';
  const isLocalHost = /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname);
  if (window.location.protocol === 'http:' && !isLocalHost) {
    window.location.replace(`https://${window.location.host}${window.location.pathname}${window.location.search}${window.location.hash}`);
    return;
  }

  const LANG_SESSION_KEY = 'sousa_sphere_lang_v1';
  const langSelect = document.getElementById('lang-select');
  if (langSelect) {
    try {
      const savedLang = window.sessionStorage.getItem(LANG_SESSION_KEY);
      if (savedLang) {
        langSelect.value = savedLang;
        document.documentElement.lang = savedLang;
      }
    } catch (_e) {
      // sessionStorage indisponível
    }
    langSelect.addEventListener('change', () => {
      document.documentElement.lang = langSelect.value;
      try {
        window.sessionStorage.setItem(LANG_SESSION_KEY, langSelect.value);
      } catch (_e) {
        // noop
      }
    });
  }

  const setStatus = (el, msg, tone) => {
    if (!el) return;
    el.textContent = msg;
    el.className = tone === 'ok' ? 'sc-muted sc-status-ok' : tone === 'err' ? 'sc-muted sc-status-err' : 'sc-muted';
  };

  const tabs = document.querySelectorAll('.sc-tab');
  const panels = document.querySelectorAll('.sc-panel');
  tabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      tabs.forEach((t) => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      panels.forEach((p) => { p.hidden = true; });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      const target = document.getElementById(`panel-${btn.dataset.tab}`);
      if (target) target.hidden = false;
    });
  });

  const postForm = document.getElementById('post-form');
  const postContent = document.getElementById('post-content');
  const postIsAi = document.getElementById('post-is-ai');
  const postStatus = document.getElementById('post-status');
  const feedList = document.getElementById('feed-list');
  let draftKey = crypto.randomUUID();

  if (postForm) {
    postForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = postContent.value.trim();
      if (!text) return;
      const card = SousaSphereShield.renderPostElement({
        display_name: 'Elias Pereira de Sousa',
        is_verified: true,
        is_ai_generated: Boolean(postIsAi && postIsAi.checked),
        content: text
      });
      feedList.prepend(card);
      setStatus(postStatus, `Publicado com chave idempotente ${draftKey.slice(0, 8)}...`, 'ok');
      postContent.value = '';
      draftKey = crypto.randomUUID();
    });
  }

  const communityForm = document.getElementById('community-post-form');
  const communityList = document.getElementById('community-list');
  const communityStatus = document.getElementById('community-status');
  if (communityForm && communityList) {
    communityForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const titleEl = document.getElementById('community-title');
      const contentEl = document.getElementById('community-content');
      const aiEl = document.getElementById('community-is-ai');
      const title = titleEl ? titleEl.value.trim() : '';
      const content = contentEl ? contentEl.value.trim() : '';
      if (!title || !content) return;
      const card = SousaSphereShield.renderPostElement({
        display_name: `${title} · Comunidades/PlayTV`,
        is_verified: false,
        is_ai_generated: Boolean(aiEl && aiEl.checked),
        content
      });
      communityList.prepend(card);
      setStatus(
        communityStatus,
        aiEl && aiEl.checked ? 'Publicado com selo de transparência IA.' : 'Publicado em Comunidades / PlayTV.',
        'ok'
      );
      if (contentEl) contentEl.value = '';
    });
  }

  const btnOpenUrl = document.getElementById('btn-open-url');
  const targetUrlInput = document.getElementById('target-url');
  const urlStatus = document.getElementById('url-debate-status');
  if (btnOpenUrl && targetUrlInput) {
    btnOpenUrl.addEventListener('click', () => {
      const val = targetUrlInput.value.trim();
      if (!/^https:\/\/[^\s]+$/i.test(val)) {
        setStatus(urlStatus, 'Informe uma URL válida iniciada por https://.', 'err');
        return;
      }
      setStatus(urlStatus, `Sala de debate preparada para ${val}`, 'ok');
    });
  }

  const signupForm = document.getElementById('signup-form');
  const signupStatus = document.getElementById('signup-status');
  const restoreSessionStatus = () => {
    try {
      const saved = window.sessionStorage.getItem(SIGNUP_SESSION_KEY);
      if (saved && signupStatus) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.verified === true) {
          setStatus(signupStatus, 'Cadastro 13+, e-mails distintos e aceite legal validados nesta sessão.', 'ok');
        }
      }
    } catch (_e) {
      // sessionStorage indisponível
    }
  };
  restoreSessionStatus();

  if (signupForm) {
    signupForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (window.location.protocol !== 'https:' && !isLocalHost) {
        setStatus(signupStatus, 'Conexão segura HTTPS obrigatória para cadastro.', 'err');
        return;
      }
      const nameVal = (document.getElementById('signup-name')?.value || '').trim();
      const dobVal = (document.getElementById('signup-dob')?.value || '').trim();
      const primaryEmail = (document.getElementById('signup-email')?.value || '').trim().toLowerCase();
      const recoveryEmail = (document.getElementById('signup-recovery')?.value || '').trim().toLowerCase();
      const termsAccepted = Boolean(document.getElementById('signup-terms-accept')?.checked);
      const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

      if (!nameVal) {
        setStatus(signupStatus, 'Informe seu nome completo.', 'err');
        return;
      }
      if (!SousaSphereShield.isAtLeast13(dobVal)) {
        setStatus(signupStatus, 'Bloqueado: idade permitida entre 13 e 120 anos.', 'err');
        return;
      }
      if (!emailRe.test(primaryEmail) || !emailRe.test(recoveryEmail)) {
        setStatus(signupStatus, 'Informe um E-mail Principal e um E-mail de Recuperação válidos.', 'err');
        return;
      }
      if (primaryEmail === recoveryEmail) {
        setStatus(signupStatus, 'O E-mail de Recuperação deve ser diferente do E-mail Principal.', 'err');
        return;
      }
      if (!termsAccepted) {
        setStatus(signupStatus, 'Aceite obrigatório dos Termos (PF/PJ), LGPD/GDPR e Segurança.', 'err');
        return;
      }

      try {
        window.sessionStorage.setItem(
          SIGNUP_SESSION_KEY,
          JSON.stringify({ verified: true, acceptedTerms: true, validatedAt: new Date().toISOString() })
        );
      } catch (_e) {
        // noop
      }
      setStatus(signupStatus, 'Validação 13+, e-mails distintos e aceite legal salvos na sessão.', 'ok');
    });
  }
});

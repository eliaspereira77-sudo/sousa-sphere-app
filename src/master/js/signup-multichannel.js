(function () {
  "use strict";

  var LEGAL_VERSION = "1.0-US-BR-2026";
  var dobApi = null, emailTimer = null, pendingSession = null, resendSec = 0, resendTimer = null;
  var emailUnique = { checked: "", available: true, busy: false, reason: "" };

  function byId(id) { return document.getElementById(id); }
  function val(id) { return String((byId(id) || {}).value || ""); }
  function setHint(id, text, kind) {
    var el = byId(id);
    if (!el) return;
    el.textContent = text;
    el.className = "sc-su-field-hint" + (kind ? " is-" + kind : "");
  }
  function formatBrPhone(raw) {
    var d = String(raw || "").replace(/\D/g, "").slice(0, 11);
    if (d.length <= 2) return d;
    if (d.length <= 6) return "(" + d.slice(0, 2) + ") " + d.slice(2);
    if (d.length <= 10) return "(" + d.slice(0, 2) + ") " + d.slice(2, 6) + "-" + d.slice(6);
    return "(" + d.slice(0, 2) + ") " + d.slice(2, 7) + "-" + d.slice(7);
  }
  function formatPhoneByDdi(raw, ddi) {
    var digits = String(raw || "").replace(/\D/g, "").slice(0, 15);
    return !ddi || ddi === "+55" ? formatBrPhone(digits) : digits;
  }
  function buildE164(ddiId, inpId) {
    var ddi = val(ddiId).replace(/[^\d+]/g, "") || "+55", digits = val(inpId).replace(/\D/g, "");
    return digits.length >= (ddi === "+55" ? 10 : 7) ? ddi + digits : "";
  }
  var NON_NAME_RE = /[\d\s\-_.,!?;:'"()@#$%^&*+=~`|\\/<>\[\]{}]/g;
  function validName(v) {
    var words = String(v || "").trim().split(/\s+/).filter(function (w) { return w.replace(NON_NAME_RE, "").length >= 1; });
    return words.length >= 2 && String(v || "").replace(NON_NAME_RE, "").length >= 2;
  }
  function validEmail(v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || "").trim()); }
  function postJson(url, payload) {
    return window.fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (data) { return { ok: r.ok, status: r.status, data: data }; }); });
  }

  function syncWhatsappMirror() {
    var sameChk = byId("signupSameWhatsapp");
    var waWrap = byId("signupWhatsappCustomWrap");
    var waInp = byId("signupWhatsappInput");
    var same = !sameChk || sameChk.checked;
    if (waWrap) waWrap.style.display = same ? "none" : "block";
    if (same && waInp) waInp.value = val("signupPhoneInput");
    updateGate();
  }

  function scheduleEmailCheck() {
    var email = val("signupEmailInput").trim().toLowerCase();
    window.clearTimeout(emailTimer);
    if (!email) {
      emailUnique = { checked: "", available: false, busy: false, reason: "" };
      setHint("signupEmailHint", "Informe seu melhor e-mail para ativação da conta.", "");
      return updateGate();
    }
    if (!validEmail(email)) {
      emailUnique = { checked: email, available: false, busy: false, reason: "Formato inválido" };
      setHint("signupEmailHint", "Formato de e-mail inválido (ex.: nome@dominio.com).", "err");
      return updateGate();
    }
    emailUnique = { checked: email, available: false, busy: true, reason: "Verificando..." };
    setHint("signupEmailHint", "Verificando disponibilidade no banco...", "");
    emailTimer = window.setTimeout(function () {
      postJson("/api/auth/check-email", { email: email }).then(function (res) {
        if (val("signupEmailInput").trim().toLowerCase() !== email) return;
        if (res.status === 404 || !res.data) { emailUnique = { checked: email, available: true, busy: false, reason: "Formato válido." }; setHint("signupEmailHint", "E-mail validado localmente.", "ok"); return updateGate(); }
        var avail = Boolean(res.data.available);
        emailUnique = { checked: email, available: avail, busy: false, reason: res.data.reason || "" };
        setHint("signupEmailHint", emailUnique.reason || (avail ? "E-mail disponível." : "E-mail já cadastrado."), avail ? "ok" : "err");
        updateGate();
      }).catch(function () {
        emailUnique = { checked: email, available: true, busy: false, reason: "Formato válido." };
        setHint("signupEmailHint", "E-mail validado localmente.", "ok");
        updateGate();
      });
    }, 320);
  }

  function passScore(p) {
    var s = 0; if (!p) return 0;
    if (p.length >= 8) s += 1;
    if (/[A-Za-z]/.test(p) && /\d/.test(p)) s += 1;
    if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s += 1;
    if (/[^A-Za-z0-9\s]/.test(p) || p.length >= 12) s += 1;
    return Math.min(4, s);
  }
  function paintPassStrength(p) {
    var sc = passScore(p), bars = byId("signupPassStrength"), lbl = byId("signupPassStrengthLbl");
    var map = [["Força: —", ""], ["Força: Fraca", "is-weak"], ["Força: Razoável", "is-fair"], ["Força: Boa", "is-good"], ["Força: Forte", "is-strong"]][sc];
    if (bars) bars.setAttribute("data-level", String(sc));
    if (lbl) { lbl.textContent = map[0]; lbl.className = "sc-su-strength-lbl" + (map[1] ? " " + map[1] : ""); }
  }
  function selectedGender() { var r = document.querySelector('input[name="signupGender"]:checked'); return r ? r.value : ""; }
  function evaluateForm() {
    var fullName = val("signupFullName").trim(), email = val("signupEmailInput").trim().toLowerCase();
    var phoneE164 = buildE164("signupPhoneDdi", "signupPhoneInput");
    var sameWa = Boolean((byId("signupSameWhatsapp") || { checked: true }).checked);
    var waE164 = sameWa ? phoneE164 : buildE164("signupWhatsappDdi", "signupWhatsappInput");
    var dob = dobApi ? dobApi.getValue() : { valid: false, age: -1, iso: "", reason: "Selecione a data." };
    var pass = val("signupPassword"), passOk = pass.length >= 8 && /[^\d\s]/.test(pass) && /\d/.test(pass);
    var recoveryEmail = val("signupRecoveryEmail").trim().toLowerCase();
    var recoveryOk = !recoveryEmail || (validEmail(recoveryEmail) && recoveryEmail !== email);
    var telegram = val("signupTelegram").trim().replace(/\s+/g, "").slice(0, 64);
    var termsOk = Boolean((byId("signupTermsCheck") || {}).checked), nameOk = validName(fullName);
    var emailOk = validEmail(email) && (emailUnique.checked !== email || emailUnique.available);
    var phoneOk = Boolean(phoneE164), waOk = Boolean(waE164), gender = selectedGender();
    var allowed = nameOk && emailOk && !emailUnique.busy && phoneOk && waOk && dob.valid && passOk && recoveryOk && termsOk;
    return { allowed: allowed, fullName: fullName, email: email, phoneE164: phoneE164, sameWa: sameWa, waE164: waE164, dob: dob, pass: pass, gender: gender, recoveryEmail: recoveryEmail, telegram: telegram, nameOk: nameOk, emailOk: emailOk, phoneOk: phoneOk, waOk: waOk, passOk: passOk, recoveryOk: recoveryOk, termsOk: termsOk };
  }
  function updateGate() {
    var s = evaluateForm(), ageBadge = byId("signupAgeBadge"), btn = byId("btnCompleteSignup"), hint = byId("signupGateHint");
    if (ageBadge) {
      ageBadge.className = "sc-age-pill " + (s.dob.valid ? "is-ok" : "is-blocked");
      ageBadge.textContent = s.dob.valid ? s.dob.age + " anos · Permitido (13+)" : "Bloqueado (ECA 13+)";
    }
    if (btn) btn.disabled = !s.allowed;
    if (hint) {
      if (!s.nameOk) hint.textContent = "1. Informe Nome e Sobrenome (mínimo 2 palavras).";
      else if (!s.emailOk) hint.textContent = "2. Informe um E-mail válido e ainda não cadastrado.";
      else if (!s.phoneOk) hint.textContent = "3. Informe o Telefone com DDI e código local.";
      else if (!s.waOk) hint.textContent = "4. Informe o WhatsApp ou mantenha o mesmo número.";
      else if (!s.passOk) hint.textContent = "5. Senha com 8+ caracteres, letra/símbolo e número.";
      else if (!s.dob.valid) hint.textContent = "6. " + s.dob.reason;
      else if (!s.recoveryOk) hint.textContent = "Informe um E-mail de Segurança válido e diferente do principal.";
      else if (!s.termsOk) hint.textContent = "Aceite os Termos de Uso e Privacidade (LGPD / EUA).";
      else hint.textContent = "Tudo validado! Clique em Cadastre-se para receber sua confirmação.";
    }
    document.querySelectorAll(".sc-provider-btn[data-social-provider]").forEach(function (b) { b.disabled = false; });
    return s;
  }

  function startResendCooldown(sec) {
    window.clearInterval(resendTimer);
    resendSec = Math.max(0, sec || 60);
    var btn = byId("btnVerifyResend");
    function paint() {
      if (!btn) return;
      btn.disabled = resendSec > 0;
      btn.textContent = resendSec > 0 ? "Reenviar confirmação (" + resendSec + "s)" : "Reenviar confirmação";
    }
    paint();
    if (resendSec > 0) {
      resendTimer = window.setInterval(function () {
        resendSec -= 1;
        paint();
        if (resendSec <= 0) window.clearInterval(resendTimer);
      }, 1000);
    }
  }

  function showVerifyMsg(text, ok) {
    var fb = byId("verifyFeedback");
    if (!fb) return;
    fb.className = "sc-alert " + (ok ? "is-ok" : "is-error");
    fb.textContent = text;
  }

  function renderVerifyStage(data) {
    pendingSession = data;
    var form = byId("signupForm"), stage = byId("signupVerifyStage");
    if (form) form.style.display = "none";
    if (stage) stage.classList.add("is-active");
    if (byId("verifyHeaderSub")) byId("verifyHeaderSub").textContent = "Conta criada para " + data.fullName + " · Confirme por E-mail, WhatsApp (prioritário) ou SMS.";
    if (byId("verifyEmailDest")) byId("verifyEmailDest").textContent = "Link único SHA-256 enviado para " + data.maskedEmail + " (expira em 15 min).";
    if (byId("verifyWaDest")) byId("verifyWaDest").textContent = "Link de 1 clique ou código OTP de 6 dígitos para " + data.maskedWhatsapp + ".";
    var emBtn = byId("btnVerifyEmailLink");
    if (emBtn && data.channels && data.channels.email) emBtn.setAttribute("data-token", data.channels.email.activationToken || "");
    var waLink = byId("btnVerifyWaDeepLink");
    if (waLink && data.channels && data.channels.whatsapp && data.channels.whatsapp.deepLinkUrl) waLink.href = data.channels.whatsapp.deepLinkUrl;
    var previewBox = byId("verifyPreviewCodeBox");
    if (previewBox) {
      var otp = (data.channels && data.channels.whatsapp && data.channels.whatsapp.sovereignPreviewOtp) ||
        (data.channels && data.channels.sms && data.channels.sms.sovereignPreviewOtp) || "";
      previewBox.textContent = otp ? "Código Regra 0800 (teste imediato): " + otp : "";
      previewBox.style.display = otp ? "block" : "none";
    }
    if (byId("verifyEditEmailInput")) byId("verifyEditEmailInput").value = data.email || "";
    var rawPhone = String(data.phoneE164 || "");
    if (byId("verifyEditPhoneInput")) byId("verifyEditPhoneInput").value = rawPhone.indexOf("+55") === 0 ? formatBrPhone(rawPhone.slice(3)) : rawPhone.replace(/^\+\d{1,3}/, "");
    startResendCooldown(data.cooldownRemaining || data.cooldownSeconds || 60);
  }

  function completeVerifiedUser(data) {
    var api = window.SousaSphereAPI;
    if (!api) return;
    var u = api.state.activeUser;
    u.name = data.fullName || u.name;
    u.fullName = data.fullName || u.fullName;
    if (!u.username || u.username === "@eliassousa" || u.username === "@visitante") {
      var slug = String(u.name || "membro").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "").slice(0, 18);
      u.username = "@" + (slug.length >= 2 ? slug : "membro" + String(Date.now()).slice(-4));
    }
    u.city = String(data.city || val("signupCity") || "").trim() || "Comunidade Global";
    u.role = "Membro Verificado · " + u.city;
    u.profileMode = data.profileMode || u.profileMode;
    u.termos_aceitos = u.verified = true;
    u.versao_termos = u.termos_versao = LEGAL_VERSION;
    u.data_aceite_utc = u.termos_aceito_em = data.data_aceite_utc || new Date().toISOString();
    u.verifiedChannel = data.verifiedChannel || "whatsapp";
    api.persistState();
    api.syncProfileUi();
    if (window.SousaProfileEditor && typeof window.SousaProfileEditor.syncBioAndIdentity === "function") window.SousaProfileEditor.syncBioAndIdentity();
    if (window.SousaSyncAgent && typeof window.SousaSyncAgent.pushState === "function") window.SousaSyncAgent.pushState();
    var first = String(u.name || "").trim().split(/\s+/)[0] || "";
    api.showToast("Boas-vindas à SOUSA Sphere" + (first ? ", " + first : "") + "! Conta confirmada via " + String(data.verifiedChannel || "WhatsApp").toUpperCase() + ".");
    if (byId("signupVerifyStage")) byId("signupVerifyStage").classList.remove("is-active");
    if (byId("signupForm")) byId("signupForm").style.display = "";
    api.switchView("inicio");
    document.dispatchEvent(new CustomEvent("sousa:profile-updated"));
    document.dispatchEvent(new CustomEvent("sousa:signup-completed"));
  }

  function handleSubmit(ev) {
    if (ev && typeof ev.preventDefault === "function") ev.preventDefault();
    var s = updateGate(), fb = byId("signupFeedback"), btn = byId("btnCompleteSignup"), ls = window.SousaSignupLocalStore;
    if (!s.allowed) {
      if (fb) { fb.className = "sc-alert is-error"; fb.textContent = (byId("signupGateHint") || {}).textContent || "Revise os campos."; }
      return false;
    }
    if (btn) btn.disabled = true;
    var payload = {
      fullName: s.fullName, email: s.email, phone: s.phoneE164, whatsapp: s.waE164,
      sameWhatsapp: s.sameWa, birthDateIso: s.dob.iso, age: s.dob.age, password: s.pass, gender: s.gender || undefined,
      recoveryEmail: s.recoveryEmail, telegram: s.telegram,
      city: val("signupCity").trim() || "Comunidade Global", profileMode: val("signupAccountType") || "human",
      termos_aceitos: true, versao_termos: LEGAL_VERSION, data_aceite_utc: new Date().toISOString()
    };
    function fallback() {
      if (ls && typeof ls.handleFallback === "function") return ls.handleFallback(payload, fb, btn);
      if (fb) { fb.className = "sc-alert is-error"; fb.textContent = "Falha de conexão com o servidor."; }
      if (btn) btn.disabled = false;
    }
    postJson("/api/auth/register", payload).then(function (res) {
      if (res.status === 404 || !res.data) return fallback();
      if (!res.ok || !res.data.ok) {
        if (fb) { fb.className = "sc-alert is-error"; fb.textContent = (res.data && res.data.error) || "Erro no cadastro."; }
        if (btn) btn.disabled = false;
        return;
      }
      renderVerifyStage(res.data);
    }).catch(fallback);
    return true;
  }

  function dispatchChannel(channel) {
    if (!pendingSession) return;
    postJson("/api/auth/verify/dispatch", { accountId: pendingSession.accountId, channel: channel })
      .then(function (res) {
        if (!res.ok || !res.data.ok) {
          showVerifyMsg((res.data && res.data.error) || "Aguarde o cronômetro para reenviar.", false);
          if (res.data && res.data.retryAfterSeconds) startResendCooldown(res.data.retryAfterSeconds);
          return;
        }
        renderVerifyStage(res.data);
        showVerifyMsg(res.data.message || "Confirmação reenviada!", true);
      }).catch(function () { showVerifyMsg("Erro ao reenviar confirmação.", false); });
  }

  function confirmWith(payload) {
    if (!pendingSession) return;
    payload.accountId = pendingSession.accountId;
    postJson("/api/auth/verify/confirm", payload).then(function (res) {
      if (!res.ok || !res.data.ok) return showVerifyMsg((res.data && res.data.error) || "Código ou token inválido.", false);
      completeVerifiedUser(res.data);
    }).catch(function () { showVerifyMsg("Erro de rede ao validar confirmação.", false); });
  }

  function bindClick(id, fn) { var el = byId(id); if (el) el.addEventListener("click", fn); }

  function initSignupMultichannel() {
    var dobMount = byId("signupDobMount");
    if (dobMount && window.SousaDobCalendar) {
      dobApi = window.SousaDobCalendar.create(dobMount, { day: 15, month: 5, year: 1995, onChange: updateGate });
    }
    var nameInp = byId("signupFullName");
    if (nameInp) nameInp.addEventListener("input", function () {
      var ok = validName(nameInp.value);
      setHint("signupFullNameHint", ok ? "Nome e sobrenome validados." : "Informe nome e sobrenome (mínimo 2 palavras).", ok ? "ok" : "");
      updateGate();
    });
    if (byId("signupEmailInput")) byId("signupEmailInput").addEventListener("input", scheduleEmailCheck);
    ["signupPhoneInput", "signupWhatsappInput", "verifyEditPhoneInput"].forEach(function (id) {
      var el = byId(id);
      if (el) el.addEventListener("input", function () {
        var ddiId = id === "signupWhatsappInput" ? "signupWhatsappDdi" : "signupPhoneDdi";
        el.value = formatPhoneByDdi(el.value, val(ddiId));
        if (id === "signupPhoneInput") syncWhatsappMirror(); else updateGate();
      });
    });
    if (byId("signupSameWhatsapp")) byId("signupSameWhatsapp").addEventListener("change", syncWhatsappMirror);
    ["signupPhoneDdi", "signupWhatsappDdi", "signupTermsCheck"].forEach(function (id) {
      var el = byId(id);
      if (el) el.addEventListener("change", function () {
        if (id === "signupPhoneDdi" && byId("signupPhoneInput")) byId("signupPhoneInput").value = formatPhoneByDdi(val("signupPhoneInput"), val("signupPhoneDdi"));
        if (id === "signupWhatsappDdi" && byId("signupWhatsappInput")) byId("signupWhatsappInput").value = formatPhoneByDdi(val("signupWhatsappInput"), val("signupWhatsappDdi"));
        updateGate();
      });
    });
    var recInp = byId("signupRecoveryEmail");
    if (recInp) recInp.addEventListener("input", function () {
      var r = recInp.value.trim().toLowerCase();
      var ok = !r || (validEmail(r) && r !== val("signupEmailInput").trim().toLowerCase());
      setHint("signupRecoveryEmailHint", !r ? "Opcional · usado apenas para recuperação segura da conta." : ok ? "E-mail de segurança validado." : "Informe um e-mail válido e diferente do principal.", r ? (ok ? "ok" : "err") : "");
      updateGate();
    });
    var tgInp = byId("signupTelegram");
    if (tgInp) tgInp.addEventListener("input", updateGate);
    var passInp = byId("signupPassword");
    if (passInp) passInp.addEventListener("input", function () {
      paintPassStrength(passInp.value);
      var ok = passInp.value.length >= 8 && /[^\d\s]/.test(passInp.value) && /\d/.test(passInp.value);
      setHint("signupPassHint", ok ? "Senha forte aprovada." : "Mínimo 8 caracteres, contendo letra/símbolo e número.", ok ? "ok" : "");
      updateGate();
    });
    bindClick("btnToggleSignupPass", function () {
      var btn = byId("btnToggleSignupPass"); if (!passInp || !btn) return;
      var showing = passInp.type === "text"; passInp.type = showing ? "password" : "text";
      btn.setAttribute("aria-pressed", String(!showing)); btn.setAttribute("aria-label", showing ? "Mostrar senha" : "Ocultar senha");
    });
    document.querySelectorAll(".sc-provider-btn").forEach(function (b) { b.disabled = false; b.addEventListener("click", function () { var p = b.getAttribute("data-social-provider") || "google"; try { if (window.parent && window.parent !== window) window.parent.postMessage({ source: "sousa-sphere-preview", type: "oauth-provider", provider: p }, "*"); } catch (e) {} }); }); bindClick("btnSignupGoLogin", function () { bindClick("btnSignupGoLogin", function () {
      bindClick("btnSignupGoLogin", function () { try { if (window.parent && window.parent !== window) { window.parent.postMessage({ source: "sousa-sphere-preview", type: "open-auth-modal", tab: "login" }, window.location.origin); return; } } catch (_e) {}
      if (window.SousaSphereAPI && window.SousaSphereAPI.showToast) window.SousaSphereAPI.showToast("Use o botão Entrar na barra superior ou conclua seu cadastro.");
    });
    var form = byId("signupForm");
    if (form) form.addEventListener("submit", function (ev) { ev.preventDefault(); ev.stopImmediatePropagation(); handleSubmit(ev); }, true);

    bindClick("btnVerifyOtpSubmit", function () { confirmWith({ code: val("verifyOtpInput").replace(/\D/g, "") }); });
    bindClick("btnVerifyEmailLink", function () { var tok = (byId("btnVerifyEmailLink") || {}).getAttribute("data-token") || ""; if (tok) confirmWith({ token: tok, channel: "email" }); });
    bindClick("btnVerifySmsContingency", function () { dispatchChannel("sms"); });
    bindClick("btnVerifyResend", function () { dispatchChannel("whatsapp"); });
    bindClick("btnVerifyEditContact", function () { var b = byId("verifyEditContactBox"); if (b) b.classList.toggle("is-open"); });
    bindClick("btnVerifySaveContact", function () {
      if (!pendingSession) return;
      postJson("/api/auth/verify/update-contact", { accountId: pendingSession.accountId, email: val("verifyEditEmailInput").trim(), phone: buildE164("signupPhoneDdi", "verifyEditPhoneInput") || pendingSession.phoneE164, sameWhatsapp: true })
        .then(function (res) {
          if (!res.ok || !res.data.ok) return showVerifyMsg((res.data && res.data.error) || "Erro ao atualizar.", false);
          if (byId("verifyEditContactBox")) byId("verifyEditContactBox").classList.remove("is-open");
          renderVerifyStage(res.data); showVerifyMsg(res.data.message || "Contato atualizado!", true);
        }).catch(function () { showVerifyMsg("Falha ao atualizar contato.", false); });
    });
    syncWhatsappMirror(); updateGate();
    window.SousaSignupMultichannel = { updateGate: updateGate, handleSubmit: handleSubmit };
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initSignupMultichannel); else initSignupMultichannel();
})();

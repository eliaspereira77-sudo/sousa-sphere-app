package com.sousasphere.auth

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.unit.*
import kotlinx.coroutines.delay
import java.time.Instant

@Composable
fun SousaSignupVerifyScreen(
    onCheckEmailUnique: suspend (String) -> Boolean,
    onSubmitRegister: suspend (SousaSignupPayload) -> Result<SousaVerifySession>,
    onDispatchChannel: suspend (accountId: String, channel: String) -> Result<SousaVerifySession>,
    onConfirmCodeOrToken: suspend (accountId: String, code: String?, token: String?) -> Result<Unit>,
    onUpdateContact: suspend (accountId: String, email: String, phone: String) -> Result<SousaVerifySession>,
    onOpenWhatsappLink: (String) -> Unit,
    onAuthenticated: () -> Unit
) {
    var session by remember { mutableStateOf<SousaVerifySession?>(null) }

    Surface(
        modifier = Modifier.fillMaxSize(),
        color = SousaAuthTheme.BackgroundWhite
    ) {
        if (session == null) {
            SousaSixFieldSignupForm(
                onCheckEmailUnique = onCheckEmailUnique,
                onSubmitRegister = { payload ->
                    val res = onSubmitRegister(payload)
                    res.onSuccess { session = it }
                    res.exceptionOrNull()?.message
                }
            )
        } else {
            SousaMultiChannelVerifyPane(
                session = session!!,
                onSessionChange = { session = it },
                onDispatchChannel = onDispatchChannel,
                onConfirmCodeOrToken = onConfirmCodeOrToken,
                onUpdateContact = onUpdateContact,
                onOpenWhatsappLink = onOpenWhatsappLink,
                onAuthenticated = onAuthenticated
            )
        }
    }
}

@Composable
private fun SousaSixFieldSignupForm(
    onCheckEmailUnique: suspend (String) -> Boolean,
    onSubmitRegister: suspend (SousaSignupPayload) -> String?
) {
    var fullName by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var emailAvailable by remember { mutableStateOf(true) }
    var phoneDdi by remember { mutableStateOf("+55") }
    var phone by remember { mutableStateOf("") }
    var sameWhatsapp by remember { mutableStateOf(true) }
    var waDdi by remember { mutableStateOf("+55") }
    var whatsapp by remember { mutableStateOf("") }
    var dob by remember { mutableStateOf(SousaAuthValidators.validateDob(15, 6, 1995)) }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var termsAccepted by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var submitting by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(email) {
        val norm = email.trim().lowercase()
        if (SousaAuthValidators.isValidEmail(norm)) {
            delay(320)
            emailAvailable = runCatching { onCheckEmailUnique(norm) }.getOrDefault(true)
        }
    }

    val phoneE164 = SousaAuthValidators.toE164(phoneDdi, phone)
    val waE164 = if (sameWhatsapp) phoneE164 else SousaAuthValidators.toE164(waDdi, whatsapp)
    val canSubmit = SousaAuthValidators.isValidFullName(fullName) && SousaAuthValidators.isValidEmail(email) &&
        emailAvailable && phoneE164.isNotEmpty() && waE164.isNotEmpty() && dob.valid &&
        SousaAuthValidators.isStrongPassword(password) && termsAccepted

    Column(modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Cabeçalho Azul Soberano + Dourado
        Surface(
            color = SousaAuthTheme.SovereignNavy,
            shape = RoundedCornerShape(14.dp),
            border = BorderStroke(1.5.dp, SousaAuthTheme.SovereignGold)
        ) {
            Column(Modifier.fillMaxWidth().padding(14.dp)) {
                Text("Criar conta · SOUSA SPHERE", color = SousaAuthTheme.SovereignGold, fontWeight = FontWeight.Black, fontSize = 16.sp)
                Text("Cadastro unificado SSOT · Trava ECA/LGPD (13+) · Regra 0800", color = Color.White, fontSize = 12.sp)
            }
        }

        // 1. Nome Completo
        OutlinedTextField(
            value = fullName,
            onValueChange = { fullName = it },
            label = { Text("1. Nome Completo (nome e sobrenome)") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        // 2. E-mail (formato + unicidade no banco)
        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("2. E-mail") },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email),
            isError = email.isNotBlank() && (!SousaAuthValidators.isValidEmail(email) || !emailAvailable),
            supportingText = {
                if (!emailAvailable) Text("E-mail já cadastrado na SOUSA Sphere.")
            },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        // 3. Telefone Internacional (DDI + número)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedTextField(
                value = phoneDdi,
                onValueChange = { phoneDdi = "+" + it.filter(Char::isDigit).take(4) },
                label = { Text("DDI") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                singleLine = true,
                modifier = Modifier.width(92.dp)
            )
            OutlinedTextField(
                value = phone,
                onValueChange = { phone = SousaAuthValidators.formatPhoneByDdi(it, phoneDdi) },
                label = { Text("3. Telefone ($phoneDdi)") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                singleLine = true,
                modifier = Modifier.weight(1f)
            )
        }

        // 4. WhatsApp (switch marcado por padrão)
        Row(
            modifier = Modifier.fillMaxWidth().background(SousaAuthTheme.SoftSurface, RoundedCornerShape(10.dp)).padding(10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text("4. Este número também é WhatsApp", color = SousaAuthTheme.SovereignNavy, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            Switch(checked = sameWhatsapp, onCheckedChange = { sameWhatsapp = it })
        }
        if (!sameWhatsapp) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                OutlinedTextField(
                    value = waDdi,
                    onValueChange = { waDdi = "+" + it.filter(Char::isDigit).take(4) },
                    label = { Text("DDI") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    singleLine = true,
                    modifier = Modifier.width(92.dp)
                )
                OutlinedTextField(
                    value = whatsapp,
                    onValueChange = { whatsapp = SousaAuthValidators.formatPhoneByDdi(it, waDdi) },
                    label = { Text("WhatsApp ($waDdi)") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
            }
        }

        // 5. Data de Nascimento (Calendário Interativo Customizado)
        Text("5. Data de Nascimento (Calendário Interativo)", color = SousaAuthTheme.SovereignNavy, fontWeight = FontWeight.ExtraBold, fontSize = 13.sp)
        SousaDobCalendar(dob = dob, onChange = { dob = it })

        // 6. Senha (requisitos mínimos + botão olho exibir/ocultar)
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("6. Senha (mín. 8 caracteres, letra e número)") },
            singleLine = true,
            visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
            trailingIcon = {
                TextButton(onClick = { showPassword = !showPassword }) {
                    Text(if (showPassword) "Ocultar" else "Ver", color = SousaAuthTheme.SovereignNavy, fontWeight = FontWeight.ExtraBold)
                }
            },
            modifier = Modifier.fillMaxWidth()
        )

        // Aceite obrigatório 1.0-US-BR-2026
        Row(verticalAlignment = Alignment.Top) {
            Checkbox(checked = termsAccepted, onCheckedChange = { termsAccepted = it })
            Text(
                text = "Li e concordo com os Termos de Uso e a Política de Privacidade da SOUSA Sphere (Seção 230, Quinta Emenda dos EUA / Due Process, LGPD, GDPR e ECA Digital 13+).",
                fontSize = 12.sp,
                color = SousaAuthTheme.SovereignNavy
            )
        }

        errorMsg?.let { Text(it, color = Color(0xFF991B1B), fontSize = 12.sp, fontWeight = FontWeight.Bold) }

        Button(
            onClick = {
                submitting = true
                errorMsg = null
                val payload = SousaSignupPayload(
                    fullName = fullName.trim(),
                    email = email.trim().lowercase(),
                    phone = phoneE164,
                    whatsapp = waE164,
                    sameWhatsapp = sameWhatsapp,
                    birthDateIso = dob.iso,
                    password = password,
                    dataAceiteUtc = Instant.now().toString()
                )
                scope.launch {
                    errorMsg = onSubmitRegister(payload)
                    submitting = false
                }
            },
            enabled = canSubmit && !submitting,
            modifier = Modifier.fillMaxWidth().height(50.dp),
            colors = ButtonDefaults.buttonColors(containerColor = SousaAuthTheme.SovereignNavy, contentColor = Color.White)
        ) {
            Text(if (submitting) "Enviando..." else "Concluir Cadastro e Verificar Conta", fontWeight = FontWeight.ExtraBold)
        }
    }
}

@Composable
private fun SousaMultiChannelVerifyPane(
    session: SousaVerifySession,
    onSessionChange: (SousaVerifySession) -> Unit,
    onDispatchChannel: suspend (String, String) -> Result<SousaVerifySession>,
    onConfirmCodeOrToken: suspend (String, String?, String?) -> Result<Unit>,
    onUpdateContact: suspend (String, String, String) -> Result<SousaVerifySession>,
    onOpenWhatsappLink: (String) -> Unit,
    onAuthenticated: () -> Unit
) {
    var otp by remember { mutableStateOf("") }
    var cooldown by remember(session.cooldownSeconds) { mutableIntStateOf(session.cooldownSeconds) }
    var editOpen by remember { mutableStateOf(false) }
    var editEmail by remember(session.email) { mutableStateOf(session.email) }
    var editPhone by remember(session.phoneE164) { mutableStateOf(session.phoneE164) }
    var statusMsg by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(cooldown) {
        if (cooldown > 0) {
            delay(1000)
            cooldown -= 1
        }
    }

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Surface(color = SousaAuthTheme.SovereignNavy, shape = RoundedCornerShape(14.dp), border = BorderStroke(1.5.dp, SousaAuthTheme.SovereignGold)) {
            Column(Modifier.fillMaxWidth().padding(14.dp)) {
                Text("Verificação Multi-Canal · Regra 0800", color = SousaAuthTheme.SovereignGold, fontWeight = FontWeight.Black, fontSize = 16.sp)
                Text("Confirme ${session.fullName} via WhatsApp, E-mail (SHA-256) ou SMS.", color = Color.White, fontSize = 12.sp)
            }
        }

        // Canal 1: WhatsApp Prioritário
        OutlinedTextField(
            value = otp,
            onValueChange = { otp = it.filter(Char::isDigit).take(6) },
            label = { Text("Código OTP de 6 dígitos (${session.maskedWhatsapp})") },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            modifier = Modifier.fillMaxWidth()
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Button(
                onClick = { scope.launch { onConfirmCodeOrToken(session.accountId, otp, null).onSuccess { onAuthenticated() }.onFailure { statusMsg = it.message } } },
                enabled = otp.length == 6,
                modifier = Modifier.weight(1f).height(48.dp),
                colors = ButtonDefaults.buttonColors(containerColor = SousaAuthTheme.SovereignNavy)
            ) { Text("Confirmar Código", fontWeight = FontWeight.Bold) }
            OutlinedButton(
                onClick = { onOpenWhatsappLink(session.whatsappDeepLink) },
                modifier = Modifier.height(48.dp),
                border = BorderStroke(1.dp, SousaAuthTheme.SovereignNavy)
            ) { Text("WhatsApp", color = SousaAuthTheme.SovereignNavy, fontWeight = FontWeight.Bold) }
        }

        // Canal 2: E-mail SHA-256
        Button(
            onClick = { scope.launch { onConfirmCodeOrToken(session.accountId, null, session.emailActivationToken).onSuccess { onAuthenticated() }.onFailure { statusMsg = it.message } } },
            modifier = Modifier.fillMaxWidth().height(48.dp),
            colors = ButtonDefaults.buttonColors(containerColor = SousaAuthTheme.SovereignNavy)
        ) { Text("Ativar via Link de E-mail (${session.maskedEmail})", fontWeight = FontWeight.Bold) }

        // Canal 3: SMS Contingência
        OutlinedButton(
            onClick = { scope.launch { onDispatchChannel(session.accountId, "sms").onSuccess { onSessionChange(it); statusMsg = "Código SMS enviado!" }.onFailure { statusMsg = it.message } } },
            modifier = Modifier.fillMaxWidth().height(48.dp),
            border = BorderStroke(1.dp, SousaAuthTheme.SovereignNavy)
        ) { Text("Não tem WhatsApp? Enviar código por SMS", color = SousaAuthTheme.SovereignNavy, fontWeight = FontWeight.Bold) }

        // Reenviar 60s + Alterar e-mail ou número
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(
                onClick = { scope.launch { onDispatchChannel(session.accountId, "whatsapp").onSuccess { onSessionChange(it); cooldown = 60 }.onFailure { statusMsg = it.message } } },
                enabled = cooldown == 0,
                modifier = Modifier.weight(1f).height(46.dp)
            ) { Text(if (cooldown > 0) "Reenviar (${cooldown}s)" else "Reenviar confirmação", fontSize = 12.sp) }
            OutlinedButton(
                onClick = { editOpen = !editOpen },
                modifier = Modifier.weight(1f).height(46.dp)
            ) { Text("Alterar e-mail ou número", fontSize = 12.sp) }
        }

        if (editOpen) {
            OutlinedTextField(value = editEmail, onValueChange = { editEmail = it }, label = { Text("Novo e-mail") }, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(value = editPhone, onValueChange = { editPhone = it }, label = { Text("Novo telefone (+DDI e número)") }, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), modifier = Modifier.fillMaxWidth())
            Button(
                onClick = {
                    val clean = editPhone.trim()
                    val e164 = if (clean.startsWith("+")) "+" + clean.filter(Char::isDigit) else SousaAuthValidators.toE164("+55", clean)
                    scope.launch { onUpdateContact(session.accountId, editEmail.trim(), e164).onSuccess { onSessionChange(it); editOpen = false; cooldown = 60 }.onFailure { statusMsg = it.message } }
                },
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(containerColor = SousaAuthTheme.SovereignNavy)
            ) { Text("Salvar e Reenviar Confirmação") }
        }
        statusMsg?.let { Text(it, color = SousaAuthTheme.SovereignNavy, fontSize = 12.sp, fontWeight = FontWeight.Bold) }
    }
}

import SwiftUI

private enum SousaBrand {
    static let bgWhite = Color.white
    static let navy = Color(red: 10/255, green: 22/255, blue: 66/255)   // #0A1642
    static let gold = Color(red: 1.0, green: 215/255, blue: 0.0)        // #FFD700
    static let termsVersion = "1.0-US-BR-2026"
    static let apiBase = "https://sousasphere.com"
}

private let ptMonths = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"]

struct SousaVerifySessionIOS: Identifiable {
    let id, fullName, email, maskedEmail, phoneE164, maskedWhatsapp, whatsappDeepLink, emailActivationToken: String
}

struct SousaSignupVerifyView: View {
    // Sequência canônica SSOT (6 campos)
    @State private var fullName = ""
    @State private var email = ""
    @State private var emailAvailable = true
    @State private var phoneDdi = "+55"
    @State private var phone = ""
    @State private var sameWhatsapp = true
    @State private var waDdi = "+55"
    @State private var whatsapp = ""
    @State private var birthDay = 15
    @State private var birthMonth = 6
    @State private var birthYear = 1995
    @State private var password = ""
    @State private var showPassword = false
    @State private var termsAccepted = false

    // Verificação multi-canal
    @State private var verifySession: SousaVerifySessionIOS?
    @State private var otpCode = ""
    @State private var resendCooldown = 60
    @State private var editContactOpen = false
    @State private var editEmail = ""
    @State private var editPhone = ""
    @State private var feedbackText: String?
    @State private var isBusy = false

    private let timer = Timer.publish(every: 1, on: .main, in: .common).autoconnect()
    var onVerifiedSuccess: () -> Void = {}

    private var computedAge: Int {
        let cal = Calendar.current
        guard let dob = cal.date(from: DateComponents(year: birthYear, month: birthMonth, day: birthDay)) else { return -1 }
        return cal.dateComponents([.year], from: dob, to: Date()).year ?? -1
    }
    private var isAgeValid: Bool { computedAge >= 13 && computedAge <= 120 }
    private var isNameValid: Bool { fullName.trimmingCharacters(in: .whitespacesAndNewlines).split(whereSeparator: \.isWhitespace).count >= 2 }
    private var isEmailValid: Bool { email.contains("@") && email.contains(".") && emailAvailable }
    private var isPasswordValid: Bool { password.count >= 8 && password.contains(where: { !$0.isNumber && !$0.isWhitespace }) && password.contains(where: \.isNumber) }
    private var phoneDigits: String { phone.filter(\.isNumber) }
    private var waDigits: String { (sameWhatsapp ? phone : whatsapp).filter(\.isNumber) }
    private var minPhoneDigits: Int { phoneDdi == "+55" ? 10 : 7 }
    private var minWaDigits: Int { (sameWhatsapp ? phoneDdi : waDdi) == "+55" ? 10 : 7 }
    private var canSubmit: Bool { isNameValid && isEmailValid && phoneDigits.count >= minPhoneDigits && waDigits.count >= minWaDigits && isAgeValid && isPasswordValid && termsAccepted }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                VStack(alignment: .leading, spacing: 4) {
                    Text("SOUSA SPHERE · Cadastro Unificado").font(.headline.bold()).foregroundColor(SousaBrand.gold)
                    Text("Web, Android e iOS · Trava ECA/LGPD (13+) · Regra 0800").font(.caption).foregroundColor(.white)
                }
                .frame(maxWidth: .infinity, alignment: .leading).padding(14)
                .background(SousaBrand.navy)
                .overlay(RoundedRectangle(cornerRadius: 12).stroke(SousaBrand.gold, lineWidth: 1.5))
                .cornerRadius(12)

                if let session = verifySession { verifyMultiChannelView(session) } else { sixFieldSignupForm }
            }
            .padding(16)
        }
        .background(SousaBrand.bgWhite.ignoresSafeArea())
        .onReceive(timer) { _ in if verifySession != nil && resendCooldown > 0 { resendCooldown -= 1 } }
    }

    private var sixFieldSignupForm: some View {
        VStack(alignment: .leading, spacing: 11) {
            Text("1. Nome Completo").font(.caption.bold()).foregroundColor(SousaBrand.navy)
            TextField("Ex.: Maria Aparecida Silva", text: $fullName).textFieldStyle(.roundedBorder)

            Text("2. E-mail").font(.caption.bold()).foregroundColor(SousaBrand.navy)
            TextField("voce@seudominio.com", text: $email).keyboardType(.emailAddress).textInputAutocapitalization(.never).textFieldStyle(.roundedBorder)

            Text("3. Telefone Internacional (DDI + Número)").font(.caption.bold()).foregroundColor(SousaBrand.navy)
            HStack(spacing: 8) {
                TextField("+55", text: $phoneDdi).keyboardType(.phonePad).textFieldStyle(.roundedBorder).frame(width: 72)
                TextField("Número com DDD/código local", text: $phone).keyboardType(.phonePad).textFieldStyle(.roundedBorder)
                    .onChange(of: phone) { phone = formatPhone($0, ddi: phoneDdi) }
            }

            Toggle(isOn: $sameWhatsapp) {
                Text("4. Este número também é WhatsApp").font(.caption.bold()).foregroundColor(SousaBrand.navy)
            }.tint(SousaBrand.navy)

            if !sameWhatsapp {
                HStack(spacing: 8) {
                    TextField("+55", text: $waDdi).keyboardType(.phonePad).textFieldStyle(.roundedBorder).frame(width: 72)
                    TextField("WhatsApp internacional", text: $whatsapp).keyboardType(.phonePad).textFieldStyle(.roundedBorder)
                        .onChange(of: whatsapp) { whatsapp = formatPhone($0, ddi: waDdi) }
                }
            }

            Text("5. Data de Nascimento (Calendário Interativo)").font(.caption.bold()).foregroundColor(SousaBrand.navy)
            customDobCalendar

            Text("6. Senha (mín. 8 caracteres, letra e número)").font(.caption.bold()).foregroundColor(SousaBrand.navy)
            HStack {
                if showPassword { TextField("Crie sua senha", text: $password) } else { SecureField("Crie sua senha", text: $password) }
                Button(action: { showPassword.toggle() }) {
                    Image(systemName: showPassword ? "eye.slash.fill" : "eye.fill").foregroundColor(SousaBrand.navy).frame(width: 40, height: 40)
                }
            }
            .padding(.horizontal, 10).overlay(RoundedRectangle(cornerRadius: 8).stroke(Color.gray.opacity(0.35)))

            Toggle(isOn: $termsAccepted) {
                Text("Li e concordo com os Termos de Uso e a Política de Privacidade da SOUSA Sphere (Seção 230, Quinta Emenda dos EUA / Due Process, LGPD, GDPR e ECA Digital 13+).")
                    .font(.caption2).foregroundColor(SousaBrand.navy)
            }.tint(SousaBrand.navy)

            if let msg = feedbackText { Text(msg).font(.caption.bold()).foregroundColor(.red) }

            Button(action: { Task { await submitRegistration() } }) {
                Text(isBusy ? "Enviando..." : "Concluir Cadastro e Verificar Conta")
                    .font(.subheadline.bold()).foregroundColor(.white).frame(maxWidth: .infinity, minHeight: 48)
                    .background(canSubmit ? SousaBrand.navy : Color.gray).cornerRadius(10)
            }.disabled(!canSubmit || isBusy)
        }
    }

    private var customDobCalendar: some View {
        VStack(spacing: 8) {
            HStack(spacing: 6) {
                unitStepper("DIA", String(format: "%02d", birthDay), { shiftDay(-1) }, { shiftDay(1) })
                unitStepper("MÊS", ptMonths[max(0, min(11, birthMonth - 1))], { shiftMonth(-1) }, { shiftMonth(1) })
                unitStepper("ANO", "\(birthYear)", { shiftYear(-1) }, { shiftYear(1) })
            }
            HStack(spacing: 6) {
                ForEach([-10, -5, 5, 10], id: \.self) { delta in
                    Button(delta > 0 ? "+\(delta)a" : "\(delta)a") { shiftYear(delta) }
                        .font(.caption.bold()).foregroundColor(SousaBrand.navy)
                        .frame(maxWidth: .infinity, minHeight: 36)
                        .background(Color(red: 1.0, green: 253/255, blue: 242/255))
                        .overlay(RoundedRectangle(cornerRadius: 8).stroke(SousaBrand.gold, lineWidth: 1))
                        .cornerRadius(8)
                }
            }
            Text(isAgeValid ? "Idade validada: \(computedAge) anos (ECA / LGPD OK)." : "Bloqueado (SOUSA_GUARDIAN / ECA): mínimo 13 anos.")
                .font(.caption2.bold()).foregroundColor(isAgeValid ? .green : .red).frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(10).overlay(RoundedRectangle(cornerRadius: 12).stroke(SousaBrand.navy.opacity(0.25), lineWidth: 1.5))
    }

    private func unitStepper(_ title: String, _ value: String, _ onPrev: @escaping () -> Void, _ onNext: @escaping () -> Void) -> some View {
        VStack(spacing: 4) {
            Text(title).font(.caption2.bold()).foregroundColor(SousaBrand.navy)
            HStack(spacing: 4) {
                Button("<", action: onPrev).frame(width: 28, height: 34).background(SousaBrand.navy).foregroundColor(SousaBrand.gold).cornerRadius(6)
                Text(value).font(.caption.bold()).frame(minWidth: 32)
                Button(">", action: onNext).frame(width: 28, height: 34).background(SousaBrand.navy).foregroundColor(SousaBrand.gold).cornerRadius(6)
            }
        }
        .frame(maxWidth: .infinity).padding(6).background(Color(.systemGray6)).cornerRadius(8)
    }

    private func verifyMultiChannelView(_ session: SousaVerifySessionIOS) -> some View {
        VStack(alignment: .leading, spacing: 11) {
            Text("Verificação Multi-Canal · \(session.fullName)").font(.subheadline.bold()).foregroundColor(SousaBrand.navy)
            Text("WhatsApp (prioritário): \(session.maskedWhatsapp) · E-mail: \(session.maskedEmail)").font(.caption).foregroundColor(.secondary)
            TextField("Código OTP de 6 dígitos", text: $otpCode).keyboardType(.numberPad).textFieldStyle(.roundedBorder)

            Button("Confirmar Código OTP") { Task { await confirmVerification(session, code: otpCode, token: nil) } }
                .frame(maxWidth: .infinity, minHeight: 46).background(SousaBrand.navy).foregroundColor(.white).cornerRadius(10).disabled(otpCode.count != 6)

            Button("Ativar via Link de E-mail (SHA-256)") { Task { await confirmVerification(session, code: nil, token: session.emailActivationToken) } }
                .frame(maxWidth: .infinity, minHeight: 44).overlay(RoundedRectangle(cornerRadius: 10).stroke(SousaBrand.navy))

            Button("Não tem WhatsApp? Enviar código por SMS") { Task { await dispatchChannel(session, "sms") } }
                .frame(maxWidth: .infinity, minHeight: 44).overlay(RoundedRectangle(cornerRadius: 10).stroke(SousaBrand.gold))

            HStack(spacing: 8) {
                Button(resendCooldown > 0 ? "Reenviar (\(resendCooldown)s)" : "Reenviar confirmação") { Task { await dispatchChannel(session, "whatsapp") } }
                    .disabled(resendCooldown > 0).frame(maxWidth: .infinity, minHeight: 42).overlay(RoundedRectangle(cornerRadius: 8).stroke(SousaBrand.navy))
                Button("Alterar e-mail ou número") { editContactOpen.toggle() }
                    .frame(maxWidth: .infinity, minHeight: 42).overlay(RoundedRectangle(cornerRadius: 8).stroke(Color.gray))
            }.font(.caption.bold())

            if editContactOpen {
                TextField("Novo e-mail", text: $editEmail).textFieldStyle(.roundedBorder)
                TextField("Novo telefone", text: $editPhone).keyboardType(.phonePad).textFieldStyle(.roundedBorder)
            }
            if let msg = feedbackText { Text(msg).font(.caption.bold()).foregroundColor(SousaBrand.navy) }
        }
    }

    private func shiftDay(_ delta: Int) {
        let cal = Calendar.current
        if let cur = cal.date(from: DateComponents(year: birthYear, month: birthMonth, day: birthDay)),
           let next = cal.date(byAdding: .day, value: delta, to: cur) {
            let c = cal.dateComponents([.year, .month, .day], from: next)
            birthYear = c.year ?? birthYear; birthMonth = c.month ?? birthMonth; birthDay = c.day ?? birthDay
        }
    }
    private func shiftMonth(_ delta: Int) {
        let total = birthYear * 12 + (birthMonth - 1) + delta
        birthYear = total / 12; birthMonth = ((total % 12) + 12) % 12 + 1; clampDay()
    }
    private func shiftYear(_ delta: Int) {
        let nowYear = Calendar.current.component(.year, from: Date())
        birthYear = max(nowYear - 120, min(nowYear, birthYear + delta)); clampDay()
    }
    private func clampDay() {
        let cal = Calendar.current
        if let first = cal.date(from: DateComponents(year: birthYear, month: birthMonth, day: 1)),
           let range = cal.range(of: .day, in: .month, for: first) { birthDay = min(birthDay, range.count) }
    }
    private func formatPhone(_ raw: String, ddi: String) -> String {
        let d = String(raw.filter(\.isNumber).prefix(ddi == "+55" ? 11 : 15))
        if ddi != "+55" { return d }
        if d.count <= 2 { return d }
        if d.count <= 6 { return "(\(d.prefix(2))) \(d.dropFirst(2))" }
        if d.count <= 10 { return "(\(d.prefix(2))) \(d.dropFirst(2).prefix(4))-\(d.dropFirst(6))" }
        return "(\(d.prefix(2))) \(d.dropFirst(2).prefix(5))-\(d.dropFirst(7))"
    }

    private func postJson(_ path: String, _ body: [String: Any]) async -> [String: Any]? {
        guard let url = URL(string: "\(SousaBrand.apiBase)\(path)") else { return nil }
        var req = URLRequest(url: url); req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        guard let (data, _) = try? await URLSession.shared.data(for: req) else { return nil }
        return try? JSONSerialization.jsonObject(with: data) as? [String: Any]
    }

    private func submitRegistration() async {
        isBusy = true; feedbackText = nil; defer { isBusy = false }
        let fullPhone = "\(phoneDdi)\(phoneDigits)"
        let fullWa = sameWhatsapp ? fullPhone : "\(waDdi)\(waDigits)"
        let json = await postJson("/api/auth/register", [
            "fullName": fullName.trimmingCharacters(in: .whitespacesAndNewlines),
            "email": email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased(),
            "phone": fullPhone, "whatsapp": fullWa, "sameWhatsapp": sameWhatsapp,
            "birthDateIso": String(format: "%04d-%02d-%02d", birthYear, birthMonth, birthDay),
            "password": password, "city": "Comunidade Global", "termos_aceitos": true, "versao_termos": SousaBrand.termsVersion,
            "data_aceite_utc": ISO8601DateFormatter().string(from: Date())
        ])
        guard json?["ok"] as? Bool == true else { feedbackText = json?["error"] as? String ?? "Revise seus dados."; return }
        let ch = json?["channels"] as? [String: Any]
        verifySession = SousaVerifySessionIOS(
            id: json?["accountId"] as? String ?? "", fullName: json?["fullName"] as? String ?? fullName,
            email: json?["email"] as? String ?? email, maskedEmail: json?["maskedEmail"] as? String ?? email,
            phoneE164: json?["phoneE164"] as? String ?? fullPhone,
            maskedWhatsapp: json?["maskedWhatsapp"] as? String ?? fullWa,
            whatsappDeepLink: (ch?["whatsapp"] as? [String: Any])?["deepLinkUrl"] as? String ?? "",
            emailActivationToken: (ch?["email"] as? [String: Any])?["activationToken"] as? String ?? ""
        )
        resendCooldown = 60
    }

    private func dispatchChannel(_ session: SousaVerifySessionIOS, _ channel: String) async {
        if let json = await postJson("/api/auth/verify/dispatch", ["accountId": session.id, "channel": channel]) {
            feedbackText = json["message"] as? String ?? json["error"] as? String
            if json["ok"] as? Bool == true { resendCooldown = 60 }
        }
    }

    private func confirmVerification(_ session: SousaVerifySessionIOS, code: String?, token: String?) async {
        var payload: [String: Any] = ["accountId": session.id]
        if let code = code { payload["code"] = code }
        if let token = token { payload["token"] = token }
        if (await postJson("/api/auth/verify/confirm", payload))?["ok"] as? Bool == true { onVerifiedSuccess() }
        else { feedbackText = "Código ou link inválido." }
    }
}

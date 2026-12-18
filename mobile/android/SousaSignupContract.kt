package com.sousasphere.auth

import androidx.compose.ui.graphics.Color
import java.time.LocalDate
import java.time.Period

object SousaAuthTheme {
    val BackgroundWhite = Color(0xFFFFFFFF)
    val SovereignNavy = Color(0xFF0A1642)
    val SovereignGold = Color(0xFFFFD700)
    val SoftSurface = Color(0xFFF8FAFC)
    val GoldSurface = Color(0xFFFFFDF2)
    const val TERMS_VERSION = "1.0-US-BR-2026"
    const val API_BASE = "https://sousasphere.com"
}

data class SousaSignupPayload(
    val fullName: String,
    val email: String,
    val phone: String,
    val whatsapp: String,
    val sameWhatsapp: Boolean,
    val birthDateIso: String,
    val password: String,
    val city: String = "Comunidade Global",
    val profileMode: String = "hybrid",
    val termosAceitos: Boolean = true,
    val versaoTermos: String = SousaAuthTheme.TERMS_VERSION,
    val dataAceiteUtc: String
)

data class SousaVerifySession(
    val accountId: String,
    val fullName: String,
    val email: String,
    val maskedEmail: String,
    val phoneE164: String,
    val maskedWhatsapp: String,
    val whatsappDeepLink: String,
    val emailActivationToken: String,
    val cooldownSeconds: Int = 60
)

data class DobValidationResult(
    val day: Int,
    val month: Int, // 1..12
    val year: Int,
    val iso: String,
    val age: Int,
    val valid: Boolean,
    val message: String
)

object SousaAuthValidators {
    private val NON_NAME_CHARS = Regex("[\\p{P}\\p{S}\\p{N}\\p{C}]")

    val GLOBAL_DDI_LIST = listOf(
        "+55" to "Brasil (+55)", "+1" to "EUA/CA (+1)", "+351" to "Portugal (+351)",
        "+44" to "Reino Unido (+44)", "+34" to "Espanha (+34)", "+33" to "França (+33)",
        "+49" to "Alemanha (+49)", "+39" to "Itália (+39)", "+81" to "Japão (+81)",
        "+86" to "China (+86)", "+91" to "Índia (+91)", "+54" to "Argentina (+54)",
        "+52" to "México (+52)", "+61" to "Austrália (+61)"
    )

    fun isValidFullName(raw: String): Boolean =
        raw.trim().split(Regex("\\s+")).count { token ->
            token.replace(NON_NAME_CHARS, "").length >= 2
        } >= 2

    fun isValidEmail(raw: String): Boolean =
        Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$").matches(raw.trim().lowercase())

    fun formatPhoneByDdi(raw: String, ddi: String = "+55"): String {
        val d = raw.filter { it.isDigit() }.take(if (ddi == "+55") 11 else 15)
        if (ddi != "+55") return d
        return when {
            d.length <= 2 -> d
            d.length <= 6 -> "(${d.substring(0, 2)}) ${d.substring(2)}"
            d.length <= 10 -> "(${d.substring(0, 2)}) ${d.substring(2, 6)}-${d.substring(6)}"
            else -> "(${d.substring(0, 2)}) ${d.substring(2, 7)}-${d.substring(7)}"
        }
    }

    fun formatBrPhone(raw: String): String = formatPhoneByDdi(raw, "+55")

    fun toE164(ddi: String, rawPhone: String): String {
        val cleanDdi = ddi.filter { it.isDigit() || it == '+' }.ifEmpty { "+55" }
        val digits = rawPhone.filter { it.isDigit() }
        val minDigits = if (cleanDdi == "+55") 10 else 7
        return if (digits.length in minDigits..15) "$cleanDdi$digits" else ""
    }

    fun isStrongPassword(pass: String): Boolean =
        pass.length >= 8 &&
            pass.any { !it.isDigit() && !it.isWhitespace() } &&
            pass.any { it.isDigit() }

    fun validateDob(day: Int, month: Int, year: Int): DobValidationResult {
        val safeMonth = month.coerceIn(1, 12)
        val maxDay = LocalDate.of(year, safeMonth, 1).lengthOfMonth()
        val safeDay = day.coerceIn(1, maxDay)
        val birth = LocalDate.of(year, safeMonth, safeDay)
        val today = LocalDate.now()
        val age = Period.between(birth, today).years
        val iso = "%04d-%02d-%02d".format(year, safeMonth, safeDay)
        return when {
            age < 13 -> DobValidationResult(
                safeDay, safeMonth, year, iso, age, false,
                "Bloqueado (SOUSA_GUARDIAN / ECA & LGPD): idade mínima de 13 anos."
            )
            age > 120 -> DobValidationResult(
                safeDay, safeMonth, year, iso, age, false,
                "Informe uma data de nascimento válida (até 120 anos)."
            )
            else -> DobValidationResult(
                safeDay, safeMonth, year, iso, age, true,
                "Idade validada: $age anos (ECA / LGPD OK)."
            )
        }
    }
}

object SousaAuthEndpoints {
    const val CHECK_EMAIL = "${SousaAuthTheme.API_BASE}/api/auth/check-email"
    const val REGISTER = "${SousaAuthTheme.API_BASE}/api/auth/register"
    const val VERIFY_DISPATCH = "${SousaAuthTheme.API_BASE}/api/auth/verify/dispatch"
    const val VERIFY_CONFIRM = "${SousaAuthTheme.API_BASE}/api/auth/verify/confirm"
    const val VERIFY_UPDATE_CONTACT = "${SousaAuthTheme.API_BASE}/api/auth/verify/update-contact"
}

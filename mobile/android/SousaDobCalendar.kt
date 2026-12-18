package com.sousasphere.auth

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.time.LocalDate

private val PT_MONTHS = listOf(
    "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
    "Jul", "Ago", "Set", "Out", "Nov", "Dez"
)

@Composable
fun SousaDobCalendar(
    dob: DobValidationResult,
    onChange: (DobValidationResult) -> Unit
) {
    val currentYear = LocalDate.now().year
    val minYear = currentYear - 120
    var showMonthGrid by remember { mutableStateOf(false) }

    fun emit(day: Int, month: Int, year: Int) {
        val clampedYear = year.coerceIn(minYear, currentYear)
        val safeMonth = ((month - 1).mod(12)) + 1
        onChange(SousaAuthValidators.validateDob(day, safeMonth, clampedYear))
    }

    fun stepDay(delta: Int) {
        val next = LocalDate.of(dob.year, dob.month, dob.day).plusDays(delta.toLong())
        emit(next.dayOfMonth, next.monthValue, next.year)
    }

    fun stepMonth(delta: Int) {
        val total = dob.year * 12 + (dob.month - 1) + delta
        val nextYear = Math.floorDiv(total, 12)
        val nextMonth = total.mod(12) + 1
        emit(dob.day, nextMonth, nextYear)
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .border(1.5.dp, SousaAuthTheme.SovereignNavy.copy(alpha = 0.25f), RoundedCornerShape(12.dp))
            .background(SousaAuthTheme.BackgroundWhite, RoundedCornerShape(12.dp))
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = "%02d/%02d/%04d".format(dob.day, dob.month, dob.year),
                color = SousaAuthTheme.SovereignNavy,
                fontWeight = FontWeight.ExtraBold,
                fontSize = 14.sp
            )
            OutlinedButton(
                onClick = { showMonthGrid = !showMonthGrid },
                border = BorderStroke(1.dp, SousaAuthTheme.SovereignNavy),
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp)
            ) {
                Text(
                    text = if (showMonthGrid) "Ocultar grade" else "Ver grade",
                    color = SousaAuthTheme.SovereignNavy,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold
                )
            }
        }

        // Navegação independente: DIA (< >), MÊS (< >), ANO (< >)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            DobUnitStepper(
                label = "DIA",
                valueText = "%02d".format(dob.day),
                onPrev = { stepDay(-1) },
                onNext = { stepDay(1) },
                modifier = Modifier.weight(1f)
            )
            DobUnitStepper(
                label = "MÊS",
                valueText = PT_MONTHS[(dob.month - 1).coerceIn(0, 11)],
                onPrev = { stepMonth(-1) },
                onNext = { stepMonth(1) },
                modifier = Modifier.weight(1f)
            )
            DobUnitStepper(
                label = "ANO",
                valueText = dob.year.toString(),
                onPrev = { emit(dob.day, dob.month, dob.year - 1) },
                onNext = { emit(dob.day, dob.month, dob.year + 1) },
                modifier = Modifier.weight(1f)
            )
        }

        // Saltos rápidos de década sem rolar mês a mês
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            listOf(-10, -5, 5, 10).forEach { delta ->
                OutlinedButton(
                    onClick = { emit(dob.day, dob.month, dob.year + delta) },
                    modifier = Modifier.weight(1f).heightIn(min = 38.dp),
                    border = BorderStroke(1.dp, SousaAuthTheme.SovereignGold),
                    colors = ButtonDefaults.outlinedButtonColors(containerColor = SousaAuthTheme.GoldSurface),
                    contentPadding = PaddingValues(horizontal = 4.dp, vertical = 4.dp)
                ) {
                    Text(
                        text = if (delta > 0) "+${delta}a" else "${delta}a",
                        color = SousaAuthTheme.SovereignNavy,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                }
            }
        }

        if (showMonthGrid) {
            val totalDays = LocalDate.of(dob.year, dob.month, 1).lengthOfMonth()
            val rows = (1..totalDays).chunked(7)
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                rows.forEach { week ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        week.forEach { d ->
                            val selected = d == dob.day
                            Button(
                                onClick = { emit(d, dob.month, dob.year) },
                                modifier = Modifier.weight(1f).height(38.dp),
                                contentPadding = PaddingValues(0.dp),
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = if (selected) SousaAuthTheme.SovereignNavy else SousaAuthTheme.SoftSurface,
                                    contentColor = if (selected) SousaAuthTheme.SovereignGold else SousaAuthTheme.SovereignNavy
                                )
                            ) {
                                Text(d.toString(), fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            }
                        }
                        repeat(7 - week.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
            }
        }

        Surface(
            color = if (dob.valid) Color(0xFFECFDF5) else Color(0xFFFEF2F2),
            shape = RoundedCornerShape(8.dp)
        ) {
            Text(
                text = dob.message,
                modifier = Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp),
                color = if (dob.valid) Color(0xFF065F46) else Color(0xFF991B1B),
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold
            )
        }
    }
}

@Composable
private fun DobUnitStepper(
    label: String,
    valueText: String,
    onPrev: () -> Unit,
    onNext: () -> Unit,
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .background(SousaAuthTheme.SoftSurface, RoundedCornerShape(8.dp))
            .border(1.dp, SousaAuthTheme.SovereignNavy.copy(alpha = 0.16f), RoundedCornerShape(8.dp))
            .padding(6.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(label, fontSize = 10.sp, fontWeight = FontWeight.ExtraBold, color = SousaAuthTheme.SovereignNavy)
        Spacer(Modifier.height(4.dp))
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
            modifier = Modifier.fillMaxWidth()
        ) {
            Button(
                onClick = onPrev,
                modifier = Modifier.size(34.dp),
                contentPadding = PaddingValues(0.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = SousaAuthTheme.SovereignNavy,
                    contentColor = SousaAuthTheme.SovereignGold
                )
            ) { Text("<", fontWeight = FontWeight.Black) }
            Text(valueText, fontSize = 12.sp, fontWeight = FontWeight.ExtraBold, color = SousaAuthTheme.SovereignNavy)
            Button(
                onClick = onNext,
                modifier = Modifier.size(34.dp),
                contentPadding = PaddingValues(0.dp),
                colors = ButtonDefaults.buttonColors(
                    containerColor = SousaAuthTheme.SovereignNavy,
                    contentColor = SousaAuthTheme.SovereignGold
                )
            ) { Text(">", fontWeight = FontWeight.Black) }
        }
    }
}

package com.luminatv.app.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import androidx.tv.material3.MaterialTheme
import androidx.tv.material3.Typography
import androidx.tv.material3.darkColorScheme
import com.luminatv.app.model.VisualPreset

private val LuminaTvColorScheme = darkColorScheme(
    primary = LuminaColors.FocusElectricBlue,
    onPrimary = LuminaColors.FocusCrispWhite,
    primaryContainer = Color(0xFF1D4ED8),
    onPrimaryContainer = LuminaColors.TextPrimary,
    secondary = LuminaColors.BadgeCyan,
    onSecondary = LuminaColors.OledBlack,
    background = LuminaColors.OledBlack,
    onBackground = LuminaColors.TextPrimary,
    surface = LuminaColors.ClassicSurface,
    onSurface = LuminaColors.TextPrimary,
    surfaceVariant = LuminaColors.ClassicSurfaceElevated,
    onSurfaceVariant = LuminaColors.TextSecondary,
    error = LuminaColors.LiveAccent,
    onError = LuminaColors.FocusCrispWhite
)

private val LuminaTypography = Typography(
    displaySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 34.sp,
        lineHeight = 40.sp,
        letterSpacing = (-0.5).sp
    ),
    headlineMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 26.sp,
        lineHeight = 32.sp
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 26.sp
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 16.sp,
        lineHeight = 22.sp
    ),
    bodyLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 15.sp,
        lineHeight = 20.sp
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 13.sp,
        lineHeight = 18.sp
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 11.sp,
        lineHeight = 14.sp,
        letterSpacing = 0.4.sp
    )
)

@Composable
fun LuminaTheme(
    visualPreset: VisualPreset = VisualPreset.MODERN_GLASS,
    content: @Composable () -> Unit
) {
    val tokens = tokensForPreset(visualPreset)
    CompositionLocalProvider(LocalLuminaTokens provides tokens) {
        MaterialTheme(
            colorScheme = LuminaTvColorScheme,
            typography = LuminaTypography,
            content = content
        )
    }
}

package com.luminatv.app.ui.theme

import androidx.compose.runtime.Immutable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.luminatv.app.model.VisualPreset

@Immutable
data class LuminaThemeTokens(
    val preset: VisualPreset,
    val backgroundColor: Color,
    val panelColor: Color,
    val elevatedPanelColor: Color,
    val cardColor: Color,
    val cardFocusedColor: Color,
    val scrimColor: Color,
    val borderColor: Color,
    val focusRingColor: Color,
    val cornerRadius: Dp,
    val pillRadius: Dp,
    val epgRowHeight: Dp,
    val epgDpPerMinute: Dp,
    val itemSpacing: Dp,
    val isGlass: Boolean
)

fun tokensForPreset(preset: VisualPreset): LuminaThemeTokens = when (preset) {
    VisualPreset.MODERN_GLASS -> LuminaThemeTokens(
        preset = preset,
        backgroundColor = LuminaColors.OledBlack,
        panelColor = LuminaColors.GlassPanel,
        elevatedPanelColor = LuminaColors.GlassPanelElevated,
        cardColor = LuminaColors.GlassCard,
        cardFocusedColor = Color(0xD9232D42),
        scrimColor = LuminaColors.GlassScrim,
        borderColor = LuminaColors.GlassBorder,
        focusRingColor = LuminaColors.FocusElectricBlue,
        cornerRadius = 14.dp,
        pillRadius = 16.dp,
        epgRowHeight = 68.dp,
        epgDpPerMinute = 4.2.dp,
        itemSpacing = 10.dp,
        isGlass = true
    )

    VisualPreset.CLASSIC_GUIDE -> LuminaThemeTokens(
        preset = preset,
        backgroundColor = LuminaColors.OledBlack,
        panelColor = LuminaColors.ClassicSurface,
        elevatedPanelColor = LuminaColors.ClassicSurfaceElevated,
        cardColor = LuminaColors.ClassicCard,
        cardFocusedColor = Color(0xFF253047),
        scrimColor = LuminaColors.OledBlack,
        borderColor = LuminaColors.ClassicBorder,
        focusRingColor = LuminaColors.FocusCrispWhite,
        cornerRadius = 12.dp,
        pillRadius = 14.dp,
        epgRowHeight = 62.dp,
        epgDpPerMinute = 4.0.dp,
        itemSpacing = 8.dp,
        isGlass = false
    )

    VisualPreset.COMPACT_GRID -> LuminaThemeTokens(
        preset = preset,
        backgroundColor = LuminaColors.OledBlack,
        panelColor = LuminaColors.CompactPanel,
        elevatedPanelColor = LuminaColors.GlassPanelElevated,
        cardColor = LuminaColors.CompactCard,
        cardFocusedColor = Color(0xE6222B3E),
        scrimColor = Color(0xCC0B0D12),
        borderColor = LuminaColors.GlassBorder,
        focusRingColor = LuminaColors.FocusElectricBlue,
        cornerRadius = 12.dp,
        pillRadius = 14.dp,
        epgRowHeight = 48.dp,
        epgDpPerMinute = 3.2.dp,
        itemSpacing = 4.dp,
        isGlass = true
    )
}

val LocalLuminaTokens = staticCompositionLocalOf { tokensForPreset(VisualPreset.MODERN_GLASS) }

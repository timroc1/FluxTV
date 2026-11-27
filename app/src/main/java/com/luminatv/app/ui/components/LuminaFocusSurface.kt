package com.luminatv.app.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.tv.material3.Border
import androidx.tv.material3.ClickableSurfaceDefaults
import androidx.tv.material3.Glow
import androidx.tv.material3.Surface
import com.luminatv.app.ui.theme.LuminaColors
import com.luminatv.app.ui.theme.LocalLuminaTokens

@Composable
fun LuminaFocusSurface(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    onLongClick: (() -> Unit)? = null,
    enabled: Boolean = true,
    isSelected: Boolean = false,
    cornerRadius: Dp? = null,
    containerColor: Color? = null,
    focusedContainerColor: Color? = null,
    focusedBorderColor: Color? = null,
    focusedScale: Float = 1.03f,
    content: @Composable BoxScope.() -> Unit
) {
    val tokens = LocalLuminaTokens.current
    val resolvedShape: Shape = RoundedCornerShape(cornerRadius ?: tokens.cornerRadius)
    val baseColor = containerColor ?: if (isSelected) {
        LuminaColors.FocusElectricBlue.copy(alpha = 0.24f)
    } else {
        tokens.cardColor
    }
    val focusedBg = focusedContainerColor ?: tokens.cardFocusedColor
    val ringColor = focusedBorderColor ?: tokens.focusRingColor

    val longPressModifier = if (onLongClick != null) {
        modifier.onDpadLongPress(enabled = enabled, onLongPress = onLongClick)
    } else {
        modifier
    }

    Surface(
        onClick = onClick,
        enabled = enabled,
        modifier = longPressModifier,
        shape = ClickableSurfaceDefaults.shape(
            shape = resolvedShape,
            focusedShape = resolvedShape,
            pressedShape = resolvedShape
        ),
        colors = ClickableSurfaceDefaults.colors(
            containerColor = baseColor,
            contentColor = LuminaColors.TextPrimary,
            focusedContainerColor = focusedBg,
            focusedContentColor = LuminaColors.TextPrimary,
            pressedContainerColor = focusedBg,
            pressedContentColor = LuminaColors.TextPrimary,
            disabledContainerColor = baseColor.copy(alpha = 0.4f),
            disabledContentColor = LuminaColors.TextMuted
        ),
        scale = ClickableSurfaceDefaults.scale(
            focusedScale = focusedScale,
            pressedScale = 1.01f
        ),
        border = ClickableSurfaceDefaults.border(
            border = if (isSelected) {
                Border(
                    border = BorderStroke(1.dp, ringColor.copy(alpha = 0.65f)),
                    shape = resolvedShape
                )
            } else {
                Border(
                    border = BorderStroke(1.dp, tokens.borderColor),
                    shape = resolvedShape
                )
            },
            focusedBorder = Border(
                border = BorderStroke(2.dp, ringColor),
                shape = resolvedShape
            ),
            pressedBorder = Border(
                border = BorderStroke(2.dp, LuminaColors.FocusCrispWhite),
                shape = resolvedShape
            )
        ),
        glow = ClickableSurfaceDefaults.glow(
            focusedGlow = Glow(
                elevationColor = ringColor.copy(alpha = 0.32f),
                elevation = 10.dp
            )
        ),
        content = content
    )
}

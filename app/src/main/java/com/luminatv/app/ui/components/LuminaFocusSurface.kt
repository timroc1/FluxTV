package com.luminatv.app.ui.components

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.tv.material3.LocalContentColor
import androidx.compose.runtime.CompositionLocalProvider
import com.luminatv.app.ui.theme.LuminaColors
import com.luminatv.app.ui.theme.LocalLuminaTokens

@OptIn(ExperimentalFoundationApi::class)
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
    var isFocused by remember { mutableStateOf(false) }

    val baseColor = containerColor ?: if (isSelected) {
        LuminaColors.FocusElectricBlue.copy(alpha = 0.24f)
    } else {
        tokens.cardColor
    }
    val focusedBg = focusedContainerColor ?: tokens.cardFocusedColor
    val ringColor = focusedBorderColor ?: tokens.focusRingColor

    val bgColor = when {
        !enabled -> baseColor.copy(alpha = 0.4f)
        isFocused -> focusedBg
        else -> baseColor
    }
    val borderWidth = if (isFocused) 2.dp else 1.dp
    val borderColor = when {
        isFocused -> ringColor
        isSelected -> ringColor.copy(alpha = 0.65f)
        else -> tokens.borderColor
    }
    val scale by animateFloatAsState(
        targetValue = if (isFocused && enabled) focusedScale else 1f,
        animationSpec = tween(durationMillis = 120),
        label = "focusScale"
    )

    val interactionSource = remember { MutableInteractionSource() }

    val longPressModifier = if (onLongClick != null) {
        Modifier.onDpadLongPress(enabled = enabled, onLongPress = onLongClick)
    } else {
        Modifier
    }

    Box(
        modifier = modifier
            .scale(scale)
            .clip(resolvedShape)
            .background(bgColor, resolvedShape)
            .border(borderWidth, borderColor, resolvedShape)
            .onFocusChanged { isFocused = it.isFocused }
            .then(longPressModifier)
            .combinedClickable(
                enabled = enabled,
                interactionSource = interactionSource,
                indication = null,
                onClick = onClick,
                onLongClick = onLongClick
            )
    ) {
        CompositionLocalProvider(
            LocalContentColor provides if (enabled) LuminaColors.TextPrimary else LuminaColors.TextMuted
        ) {
            content()
        }
    }
}

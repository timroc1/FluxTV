package com.luminatv.app.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Text
import coil3.compose.AsyncImage
import com.luminatv.app.model.QualityBadge
import com.luminatv.app.ui.theme.LuminaColors
import kotlin.math.absoluteValue

@Composable
fun QualityBadgePill(
    badge: QualityBadge,
    modifier: Modifier = Modifier
) {
    val accent = when (badge) {
        QualityBadge.UHD_4K -> LuminaColors.BadgeGold
        QualityBadge.HDR, QualityBadge.ATMOS -> LuminaColors.BadgePurple
        QualityBadge.FPS_60, QualityBadge.FPS_50 -> LuminaColors.BadgeCyan
        QualityBadge.AUDIO_5_1 -> LuminaColors.SuccessGreen
        QualityBadge.HEVC, QualityBadge.AV1 -> LuminaColors.FocusElectricBlue
        else -> LuminaColors.TextSecondary
    }
    Box(
        modifier = modifier
            .clip(RoundedCornerShape(6.dp))
            .background(accent.copy(alpha = 0.16f))
            .border(1.dp, accent.copy(alpha = 0.55f), RoundedCornerShape(6.dp))
            .padding(horizontal = 6.dp, vertical = 2.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = badge.label,
            color = accent,
            fontSize = 10.sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun QualityBadgeRow(
    badges: List<QualityBadge>,
    modifier: Modifier = Modifier,
    maxBadges: Int = 4
) {
    if (badges.isEmpty()) return
    FlowRow(
        modifier = modifier,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        badges.take(maxBadges).forEach { badge ->
            QualityBadgePill(badge = badge)
        }
    }
}

@Composable
fun ChannelLogo(
    channelName: String,
    logoUrl: String,
    modifier: Modifier = Modifier,
    size: Dp = 40.dp
) {
    val initials = channelName
        .split(" ", "-", "|")
        .filter { it.isNotBlank() }
        .take(2)
        .joinToString("") { it.first().uppercaseChar().toString() }
        .ifEmpty { "TV" }

    val huePalette = listOf(
        Color(0xFF2563EB),
        Color(0xFF0891B2),
        Color(0xFF7C3AED),
        Color(0xFFDB2777),
        Color(0xFF059669),
        Color(0xFFD97706)
    )
    val baseColor = huePalette[channelName.hashCode().absoluteValue % huePalette.size]

    Box(
        modifier = modifier
            .size(size)
            .clip(RoundedCornerShape(10.dp))
            .background(
                Brush.linearGradient(
                    colors = listOf(
                        baseColor.copy(alpha = 0.42f),
                        LuminaColors.ClassicSurfaceElevated
                    )
                )
            )
            .border(1.dp, Color.White.copy(alpha = 0.14f), RoundedCornerShape(10.dp)),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = initials,
            color = LuminaColors.TextPrimary,
            fontSize = (size.value * 0.34f).sp,
            fontWeight = FontWeight.Bold,
            maxLines = 1,
            overflow = TextOverflow.Clip
        )
        if (logoUrl.isNotBlank()) {
            AsyncImage(
                model = logoUrl,
                contentDescription = channelName,
                contentScale = ContentScale.Fit,
                modifier = Modifier
                    .size(size)
                    .padding(4.dp)
            )
        }
    }
}

@Composable
fun LiveProgressBar(
    progress: Float,
    modifier: Modifier = Modifier,
    height: Dp = 4.dp,
    trackColor: Color = Color.White.copy(alpha = 0.16f),
    fillColor: Color = LuminaColors.FocusElectricBlue
) {
    val clamped = progress.coerceIn(0f, 1f)
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(height)
            .clip(CircleShape)
            .background(trackColor)
    ) {
        if (clamped > 0f) {
            Box(
                modifier = Modifier
                    .fillMaxWidth(clamped)
                    .fillMaxHeight()
                    .clip(CircleShape)
                    .background(fillColor)
            )
        }
    }
}

@Composable
fun LiveIndicatorPill(modifier: Modifier = Modifier) {
    Row(
        modifier = modifier
            .clip(RoundedCornerShape(6.dp))
            .background(LuminaColors.LiveAccent.copy(alpha = 0.22f))
            .border(1.dp, LuminaColors.LiveAccent.copy(alpha = 0.7f), RoundedCornerShape(6.dp))
            .padding(horizontal = 7.dp, vertical = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        Box(
            modifier = Modifier
                .size(6.dp)
                .clip(CircleShape)
                .background(LuminaColors.LiveAccent)
        )
        Text(
            text = "LIVE",
            color = LuminaColors.TextPrimary,
            fontSize = 10.sp,
            fontWeight = FontWeight.Bold
        )
    }
}

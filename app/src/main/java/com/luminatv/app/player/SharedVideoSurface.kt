package com.luminatv.app.player

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.WarningAmber
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.compose.ContentFrame
import androidx.media3.ui.compose.SURFACE_TYPE_TEXTURE_VIEW
import androidx.tv.material3.Icon
import androidx.tv.material3.Text
import com.luminatv.app.ui.components.LuminaFocusSurface
import com.luminatv.app.ui.theme.LuminaColors

@androidx.annotation.OptIn(UnstableApi::class)
@Composable
fun SharedVideoSurface(
    controller: Media3PlaybackController,
    isMiniPreview: Boolean,
    modifier: Modifier = Modifier
) {
    val player: Player? by controller.playerState.collectAsStateWithLifecycle()
    val snapshot: PlaybackSnapshot by controller.snapshot.collectAsStateWithLifecycle()
    val scale = StreamTelemetryMapper.mapAspectRatioToContentScale(snapshot.aspectRatioMode)

    Box(
        modifier = modifier.background(LuminaColors.OledBlack),
        contentAlignment = Alignment.Center
    ) {
        if (player != null) {
            ContentFrame(
                player = player,
                modifier = Modifier.fillMaxSize(),
                surfaceType = SURFACE_TYPE_TEXTURE_VIEW,
                contentScale = scale,
                keepContentOnReset = true,
                shutter = {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(LuminaColors.OledBlack)
                    )
                }
            )
        }

        // Subtle buffering indicator pill
        if (snapshot.isBuffering && snapshot.errorMessage == null) {
            Box(
                modifier = Modifier
                    .align(if (isMiniPreview) Alignment.Center else Alignment.TopEnd)
                    .padding(16.dp)
                    .clip(CircleShape)
                    .background(LuminaColors.GlassPanel)
                    .border(1.dp, LuminaColors.GlassBorder, CircleShape)
                    .padding(horizontal = 12.dp, vertical = 6.dp)
            ) {
                Text(
                    text = "Buffering…",
                    color = LuminaColors.TextSecondary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium
                )
            }
        }

        // Graceful non-blocking stream error badge
        val error = snapshot.errorMessage
        if (error != null) {
            Column(
                modifier = Modifier
                    .align(Alignment.Center)
                    .padding(16.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(LuminaColors.GlassPanelElevated)
                    .border(1.dp, LuminaColors.LiveAccent.copy(alpha = 0.6f), RoundedCornerShape(14.dp))
                    .padding(horizontal = 18.dp, vertical = 14.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.WarningAmber,
                        contentDescription = null,
                        tint = LuminaColors.LiveAccent,
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = if (isMiniPreview) "Stream unavailable" else "Playback interrupted",
                        color = LuminaColors.TextPrimary,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
                if (!isMiniPreview) {
                    Text(
                        text = error,
                        color = LuminaColors.TextSecondary,
                        fontSize = 12.sp,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    LuminaFocusSurface(
                        onClick = { controller.retry() },
                        cornerRadius = 10.dp
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                            Text("Retry Stream", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
    }
}

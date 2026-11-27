package com.luminatv.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AspectRatio
import androidx.compose.material.icons.rounded.Bedtime
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Subtitles
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Icon
import androidx.tv.material3.Text
import com.luminatv.app.model.AspectRatioMode
import com.luminatv.app.model.AudioTrackOption
import com.luminatv.app.model.SleepTimerOption
import com.luminatv.app.model.StreamInfo
import com.luminatv.app.model.SubtitleTrackOption
import com.luminatv.app.ui.components.LuminaFocusSurface
import com.luminatv.app.ui.navigation.QuickActionSheet
import com.luminatv.app.ui.theme.LuminaColors
import com.luminatv.app.ui.theme.LocalLuminaTokens

@Composable
fun QuickActionMenu(
    visible: Boolean,
    isFavorite: Boolean,
    aspectRatioMode: AspectRatioMode,
    sleepTimer: SleepTimerOption,
    sleepRemainingSeconds: Int,
    activeSheet: QuickActionSheet,
    streamInfo: StreamInfo,
    audioTracks: List<AudioTrackOption>,
    subtitleTracks: List<SubtitleTrackOption>,
    onToggleFavorite: () -> Unit,
    onToggleAudioSubtitlesSheet: () -> Unit,
    onCycleAspectRatio: () -> Unit,
    onCycleSleepTimer: () -> Unit,
    onToggleStreamInfoSheet: () -> Unit,
    onSelectAudioTrack: (AudioTrackOption) -> Unit,
    onSelectSubtitleTrack: (SubtitleTrackOption) -> Unit,
    modifier: Modifier = Modifier
) {
    val tokens = LocalLuminaTokens.current
    val firstFocusRequester = remember { FocusRequester() }

    LaunchedEffect(visible) {
        if (visible) {
            runCatching { firstFocusRequester.requestFocus() }
        }
    }

    AnimatedVisibility(
        visible = visible,
        enter = fadeIn() + slideInVertically { it / 2 },
        exit = fadeOut() + slideOutVertically { it / 2 },
        modifier = modifier
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 18.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            // Optional secondary sheet above the horizontal pill bar
            when (activeSheet) {
                QuickActionSheet.AUDIO_SUBTITLES -> {
                    AudioSubtitleSheet(
                        audioTracks = audioTracks,
                        subtitleTracks = subtitleTracks,
                        onSelectAudio = onSelectAudioTrack,
                        onSelectSubtitle = onSelectSubtitleTrack
                    )
                }
                QuickActionSheet.STREAM_INFO -> {
                    StreamInfoCard(streamInfo = streamInfo)
                }
                QuickActionSheet.NONE -> Unit
            }

            // Minimal floating horizontal pill bar
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(tokens.pillRadius))
                    .background(tokens.panelColor)
                    .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.pillRadius))
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                QuickActionPillButton(
                    icon = if (isFavorite) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                    label = if (isFavorite) "Favorited" else "Favorite",
                    accentTint = isFavorite,
                    modifier = Modifier.focusRequester(firstFocusRequester),
                    onClick = onToggleFavorite
                )

                QuickActionPillButton(
                    icon = Icons.Rounded.Subtitles,
                    label = "Audio & Subs",
                    accentTint = activeSheet == QuickActionSheet.AUDIO_SUBTITLES,
                    onClick = onToggleAudioSubtitlesSheet
                )

                QuickActionPillButton(
                    icon = Icons.Rounded.AspectRatio,
                    label = "Ratio: ${aspectRatioMode.label}",
                    onClick = onCycleAspectRatio
                )

                val sleepLabel = if (sleepTimer == SleepTimerOption.OFF) {
                    "Sleep: Off"
                } else {
                    val mins = (sleepRemainingSeconds + 59) / 60
                    "Sleep: ${mins}m"
                }
                QuickActionPillButton(
                    icon = Icons.Rounded.Bedtime,
                    label = sleepLabel,
                    accentTint = sleepTimer != SleepTimerOption.OFF,
                    onClick = onCycleSleepTimer
                )

                QuickActionPillButton(
                    icon = Icons.Rounded.Info,
                    label = "Stream Info",
                    accentTint = activeSheet == QuickActionSheet.STREAM_INFO,
                    onClick = onToggleStreamInfoSheet
                )
            }
        }
    }
}

@Composable
private fun QuickActionPillButton(
    icon: ImageVector,
    label: String,
    accentTint: Boolean = false,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    LuminaFocusSurface(
        onClick = onClick,
        isSelected = accentTint,
        cornerRadius = 12.dp,
        modifier = modifier
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 11.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = if (accentTint) LuminaColors.FocusElectricBlue else LuminaColors.TextPrimary,
                modifier = Modifier.size(19.dp)
            )
            Text(
                text = label,
                color = LuminaColors.TextPrimary,
                fontSize = 14.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1
            )
        }
    }
}

@Composable
private fun AudioSubtitleSheet(
    audioTracks: List<AudioTrackOption>,
    subtitleTracks: List<SubtitleTrackOption>,
    onSelectAudio: (AudioTrackOption) -> Unit,
    onSelectSubtitle: (SubtitleTrackOption) -> Unit
) {
    val tokens = LocalLuminaTokens.current
    Row(
        modifier = Modifier
            .width(720.dp)
            .clip(RoundedCornerShape(tokens.pillRadius))
            .background(tokens.elevatedPanelColor)
            .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.pillRadius))
            .padding(18.dp),
        horizontalArrangement = Arrangement.spacedBy(20.dp)
    ) {
        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = "Audio Tracks",
                color = LuminaColors.TextSecondary,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold
            )
            audioTracks.forEach { track ->
                LuminaFocusSurface(
                    onClick = { onSelectAudio(track) },
                    isSelected = track.isSelected,
                    cornerRadius = 10.dp,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = (if (track.isSelected) "● " else "○ ") + track.label,
                        color = LuminaColors.TextPrimary,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp)
                    )
                }
            }
        }

        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Text(
                text = "Subtitles",
                color = LuminaColors.TextSecondary,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold
            )
            subtitleTracks.forEach { track ->
                LuminaFocusSurface(
                    onClick = { onSelectSubtitle(track) },
                    isSelected = track.isSelected,
                    cornerRadius = 10.dp,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = (if (track.isSelected) "● " else "○ ") + track.label,
                        color = LuminaColors.TextPrimary,
                        fontSize = 13.sp,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun StreamInfoCard(streamInfo: StreamInfo) {
    val tokens = LocalLuminaTokens.current
    Box(
        modifier = Modifier
            .width(680.dp)
            .clip(RoundedCornerShape(tokens.pillRadius))
            .background(tokens.elevatedPanelColor)
            .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.pillRadius))
            .padding(18.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(
                text = "Stream Telemetry",
                color = LuminaColors.TextPrimary,
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold
            )
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                TelemetryMetric("Resolution", streamInfo.resolution)
                TelemetryMetric("Frame Rate", streamInfo.fps)
                TelemetryMetric("Video", streamInfo.videoCodec)
                TelemetryMetric("Audio", streamInfo.audioCodec)
                TelemetryMetric("Bitrate", if (streamInfo.bitrateKbps > 0) "${streamInfo.bitrateKbps / 1000.0} Mbps" else "Adaptive")
                TelemetryMetric("Decoder", streamInfo.decoder)
            }
        }
    }
}

@Composable
private fun TelemetryMetric(label: String, value: String) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Text(text = label, color = LuminaColors.TextMuted, fontSize = 11.sp)
        Text(
            text = value,
            color = LuminaColors.TextPrimary,
            fontSize = 13.sp,
            fontWeight = FontWeight.SemiBold,
            fontFamily = FontFamily.Monospace
        )
    }
}

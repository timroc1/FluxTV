package com.luminatv.app.ui.screens

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Icon
import androidx.tv.material3.Text
import com.luminatv.app.model.Channel
import com.luminatv.app.model.ChannelNameCleaner
import com.luminatv.app.model.EpgProgram
import com.luminatv.app.model.QualityBadge
import com.luminatv.app.model.StreamInfo
import com.luminatv.app.model.VodItem
import com.luminatv.app.ui.components.ChannelLogo
import com.luminatv.app.ui.components.LiveIndicatorPill
import com.luminatv.app.ui.components.LiveProgressBar
import com.luminatv.app.ui.components.LuminaFocusSurface
import com.luminatv.app.ui.components.QualityBadgeRow
import com.luminatv.app.ui.theme.LuminaColors
import com.luminatv.app.ui.theme.LocalLuminaTokens
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun BottomFloatingPillHud(
    visible: Boolean,
    channel: Channel?,
    vodItem: VodItem?,
    currentProgram: EpgProgram?,
    nextProgram: EpgProgram?,
    autoCleanNames: Boolean,
    streamInfo: StreamInfo,
    isPlaying: Boolean,
    vodPositionMs: Long,
    vodDurationMs: Long,
    nowMs: Long,
    modifier: Modifier = Modifier
) {
    val tokens = LocalLuminaTokens.current

    AnimatedVisibility(
        visible = visible && (channel != null || vodItem != null),
        enter = fadeIn() + slideInVertically { it / 2 },
        exit = fadeOut() + slideOutVertically { it / 2 },
        modifier = modifier
    ) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 14.dp)
                .clip(RoundedCornerShape(tokens.pillRadius))
                .background(tokens.panelColor)
                .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.pillRadius))
                .padding(horizontal = 16.dp, vertical = 12.dp)
        ) {
            if (vodItem != null) {
                VodHudContent(
                    vodItem = vodItem,
                    isPlaying = isPlaying,
                    positionMs = vodPositionMs,
                    durationMs = vodDurationMs.takeIf { it > 0L } ?: vodItem.durationMs
                )
            } else if (channel != null) {
                val cleaned = ChannelNameCleaner.clean(channel.rawName, autoCleanNames)
                val badges = mergeStreamBadges(cleaned.badges, streamInfo)
                LiveChannelHudContent(
                    channel = channel,
                    displayName = cleaned.displayName,
                    badges = badges,
                    currentProgram = currentProgram,
                    nextProgram = nextProgram,
                    nowMs = nowMs
                )
            }
        }
    }
}

@Composable
private fun LiveChannelHudContent(
    channel: Channel,
    displayName: String,
    badges: List<QualityBadge>,
    currentProgram: EpgProgram?,
    nextProgram: EpgProgram?,
    nowMs: Long
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(18.dp)
    ) {
        ChannelLogo(
            channelName = displayName,
            logoUrl = channel.logoUrl,
            size = 56.dp
        )

        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = "${channel.number}",
                    color = LuminaColors.FocusElectricBlue,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = displayName,
                    color = LuminaColors.TextPrimary,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                LiveIndicatorPill()
                if (channel.isFavorite) {
                    Icon(
                        imageVector = Icons.Rounded.Favorite,
                        contentDescription = "Favorite",
                        tint = LuminaColors.LiveAccent,
                        modifier = Modifier.size(16.dp)
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = currentProgram?.title ?: "Live Broadcast",
                    color = LuminaColors.TextPrimary,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false)
                )
                if (currentProgram != null) {
                    Text(
                        text = "${formatTime(currentProgram.startTimeEpochMs)} - ${formatTime(currentProgram.endTimeEpochMs)} • ${currentProgram.remainingMinutesAt(nowMs)}m left",
                        color = LuminaColors.TextSecondary,
                        fontSize = 13.sp,
                        maxLines = 1
                    )
                }
            }

            LiveProgressBar(
                progress = currentProgram?.progressAt(nowMs) ?: 0.5f,
                height = 5.dp
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = if (nextProgram != null) {
                        "Up Next (${formatTime(nextProgram.startTimeEpochMs)}): ${nextProgram.title}"
                    } else {
                        "Press LEFT for TV Guide • Hold OK for Quick Actions"
                    },
                    color = LuminaColors.TextSecondary,
                    fontSize = 12.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Spacer(modifier = Modifier.width(12.dp))
                QualityBadgeRow(badges = badges)
            }
        }
    }
}

@Composable
private fun VodHudContent(
    vodItem: VodItem,
    isPlaying: Boolean,
    positionMs: Long,
    durationMs: Long
) {
    val safeDuration = durationMs.coerceAtLeast(1L)
    val progress = (positionMs.toFloat() / safeDuration.toFloat()).coerceIn(0f, 1f)

    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Box(
            modifier = Modifier
                .size(48.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(LuminaColors.FocusElectricBlue.copy(alpha = 0.22f)),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = if (isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                contentDescription = null,
                tint = LuminaColors.TextPrimary,
                modifier = Modifier.size(26.dp)
            )
        }

        Column(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = vodItem.title,
                    color = LuminaColors.TextPrimary,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = "${vodItem.year} • ${vodItem.genre}",
                    color = LuminaColors.TextSecondary,
                    fontSize = 13.sp
                )
            }
            LiveProgressBar(progress = progress, height = 5.dp)
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = "LEFT/RIGHT Seek 15s • OK Play/Pause • Hold OK Quick Actions",
                    color = LuminaColors.TextSecondary,
                    fontSize = 12.sp
                )
                Text(
                    text = "${formatDurationMs(positionMs)} / ${formatDurationMs(durationMs)}",
                    color = LuminaColors.TextPrimary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }
        }
    }
}

@Composable
fun RecentChannelsStrip(
    visible: Boolean,
    recentChannels: List<Channel>,
    favoriteChannels: List<Channel>,
    activeChannelId: String?,
    autoCleanNames: Boolean,
    onSelectChannel: (Channel) -> Unit,
    modifier: Modifier = Modifier
) {
    val tokens = LocalLuminaTokens.current
    val firstFocusRequester = remember { FocusRequester() }

    val combined = remember(recentChannels, favoriteChannels) {
        (recentChannels + favoriteChannels).distinctBy { it.id }.take(12)
    }

    LaunchedEffect(visible) {
        if (visible && combined.isNotEmpty()) {
            runCatching { firstFocusRequester.requestFocus() }
        }
    }

    AnimatedVisibility(
        visible = visible,
        enter = fadeIn() + slideInHorizontally { it / 2 },
        exit = fadeOut() + slideOutHorizontally { it / 2 },
        modifier = modifier
    ) {
        Column(
            modifier = Modifier
                .width(340.dp)
                .fillMaxHeight()
                .padding(18.dp)
                .clip(RoundedCornerShape(tokens.pillRadius))
                .background(tokens.panelColor)
                .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.pillRadius))
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(
                    imageVector = Icons.Rounded.History,
                    contentDescription = null,
                    tint = LuminaColors.FocusElectricBlue,
                    modifier = Modifier.size(20.dp)
                )
                Text(
                    text = "Recent & Favorites",
                    color = LuminaColors.TextPrimary,
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold
                )
            }

            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxHeight()
            ) {
                itemsIndexed(
                    items = combined,
                    key = { _, item -> item.id },
                    contentType = { _, _ -> "recent_channel" }
                ) { index, ch ->
                    val cleaned = ChannelNameCleaner.clean(ch.rawName, autoCleanNames)
                    val isActive = ch.id == activeChannelId
                    LuminaFocusSurface(
                        onClick = { onSelectChannel(ch) },
                        isSelected = isActive,
                        modifier = Modifier
                            .fillMaxWidth()
                            .let { m -> if (index == 0) m.focusRequester(firstFocusRequester) else m },
                        cornerRadius = 12.dp
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            ChannelLogo(channelName = cleaned.displayName, logoUrl = ch.logoUrl, size = 36.dp)
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = cleaned.displayName,
                                    color = LuminaColors.TextPrimary,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = ch.groupTitle,
                                    color = LuminaColors.TextSecondary,
                                    fontSize = 12.sp,
                                    maxLines = 1
                                )
                            }
                            if (ch.isFavorite) {
                                Icon(
                                    imageVector = Icons.Rounded.Favorite,
                                    contentDescription = null,
                                    tint = LuminaColors.LiveAccent,
                                    modifier = Modifier.size(15.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun mergeStreamBadges(nameBadges: List<QualityBadge>, streamInfo: StreamInfo): List<QualityBadge> {
    val result = nameBadges.toMutableList()
    if (result.none { it == QualityBadge.UHD_4K || it == QualityBadge.FHD || it == QualityBadge.HD }) {
        if (streamInfo.resolution.contains("3840") || streamInfo.resolution.contains("2160")) {
            result += QualityBadge.UHD_4K
        } else if (streamInfo.resolution.contains("1920") || streamInfo.resolution.contains("1080")) {
            result += QualityBadge.FHD
        }
    }
    if (result.none { it == QualityBadge.FPS_60 || it == QualityBadge.FPS_50 } && streamInfo.fps.startsWith("60")) {
        result += QualityBadge.FPS_60
    }
    if (result.none { it == QualityBadge.AUDIO_5_1 } && streamInfo.audioCodec.contains("5.1")) {
        result += QualityBadge.AUDIO_5_1
    }
    return result.distinct()
}

private val timeFormat = ThreadLocal.withInitial {
    SimpleDateFormat("HH:mm", Locale.getDefault())
}

fun formatTime(epochMs: Long): String = timeFormat.get()!!.format(Date(epochMs))

fun formatDurationMs(ms: Long): String {
    val totalSec = (ms / 1000L).coerceAtLeast(0L)
    val hrs = totalSec / 3600L
    val mins = (totalSec % 3600L) / 60L
    val secs = totalSec % 60L
    return if (hrs > 0) {
        String.format(Locale.US, "%d:%02d:%02d", hrs, mins, secs)
    } else {
        String.format(Locale.US, "%02d:%02d", mins, secs)
    }
}

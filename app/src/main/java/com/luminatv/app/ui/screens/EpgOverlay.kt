package com.luminatv.app.ui.screens

import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.Fullscreen
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Icon
import androidx.tv.material3.Text
import com.luminatv.app.data.epg.EpgTimelineIndexer
import com.luminatv.app.model.Channel
import com.luminatv.app.model.ChannelGroup
import com.luminatv.app.model.ChannelNameCleaner
import com.luminatv.app.model.EpgProgram
import com.luminatv.app.ui.components.ChannelLogo
import com.luminatv.app.ui.components.CollapsibleLeftRail
import com.luminatv.app.ui.components.LiveIndicatorPill
import com.luminatv.app.ui.components.LiveProgressBar
import com.luminatv.app.ui.components.LuminaFocusSurface
import com.luminatv.app.ui.components.QualityBadgeRow
import com.luminatv.app.ui.navigation.EpgColumn
import com.luminatv.app.ui.navigation.LuminaUiState
import com.luminatv.app.ui.navigation.RailItem
import com.luminatv.app.ui.navigation.UiEffect
import com.luminatv.app.ui.theme.LuminaColors
import com.luminatv.app.ui.theme.LocalLuminaTokens
import kotlinx.coroutines.flow.SharedFlow
import java.util.Calendar

@Composable
fun EpgOverlay(
    uiState: LuminaUiState,
    effects: SharedFlow<UiEffect>,
    onSelectRailItem: (RailItem) -> Unit,
    onSelectGroup: (String) -> Unit,
    onEpgColumnFocused: (EpgColumn) -> Unit,
    onChannelFocused: (Channel, EpgProgram?) -> Unit,
    onChannelClicked: (Channel) -> Unit,
    onChannelLongPressed: (Channel) -> Unit,
    onToggleFavorite: (String) -> Unit,
    onHideChannel: (String) -> Unit,
    onWatchFullScreen: (Channel) -> Unit,
    onDismissContextMenu: () -> Unit,
    onMiniPreviewBoundsChanged: (Rect) -> Unit,
    modifier: Modifier = Modifier
) {
    val tokens = LocalLuminaTokens.current
    val railFocusRequester = remember { FocusRequester() }
    val groupFocusRequester = remember { FocusRequester() }
    val gridFocusRequester = remember { FocusRequester() }

    LaunchedEffect(Unit) {
        effects.collect { effect ->
            if (effect is UiEffect.RequestEpgColumnFocus) {
                when (effect.column) {
                    EpgColumn.RAIL -> runCatching { railFocusRequester.requestFocus() }
                    EpgColumn.GROUPS -> runCatching { groupFocusRequester.requestFocus() }
                    EpgColumn.GRID -> runCatching { gridFocusRequester.requestFocus() }
                }
            }
        }
    }

    LaunchedEffect(uiState.visibleChannels.isNotEmpty()) {
        if (uiState.visibleChannels.isNotEmpty()) {
            runCatching { gridFocusRequester.requestFocus() }
        }
    }

    val nowMs = uiState.clockEpochMs
    val timelineStartMs = remember(nowMs / 60_000L) {
        Calendar.getInstance().apply {
            timeInMillis = nowMs
            set(Calendar.MINUTE, if (get(Calendar.MINUTE) >= 30) 30 else 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }.timeInMillis
    }
    val timelineHours = 4
    val timelineEndMs = timelineStartMs + timelineHours * 3_600_000L
    val timelineScrollState = rememberScrollState()

    val focusedChannel = uiState.focusedChannel
    val focusedPrograms = focusedChannel?.let { uiState.programsByEpgId[it.epgChannelId] }.orEmpty()
    val focusedProgram = focusedPrograms.firstOrNull { it.id == uiState.focusedProgramId }
        ?: EpgTimelineIndexer.findCurrentAndNext(focusedPrograms, nowMs).first
        ?: focusedPrograms.firstOrNull()

    BoxWithConstraints(
        modifier = modifier
            .fillMaxSize()
            .background(tokens.scrimColor)
    ) {
        val isCompact = maxHeight < 480.dp || maxWidth < 960.dp
        val outerPad = if (isCompact) 8.dp else 16.dp
        val colGap = if (isCompact) 8.dp else 12.dp
        val groupsWidth = if (isCompact) 142.dp else 204.dp
        val previewHeight = if (isCompact) 104.dp else 182.dp
        val channelColWidth = if (isCompact) 148.dp else 216.dp

        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(outerPad),
            horizontalArrangement = Arrangement.spacedBy(colGap)
        ) {
            // Column 1: Collapsible Left Rail
            CollapsibleLeftRail(
                selectedItem = uiState.selectedRailItem,
                onSelectItem = onSelectRailItem,
                railFocusRequester = railFocusRequester,
                rightTargetFocusRequester = groupFocusRequester,
                onRailFocusChanged = { focused ->
                    if (focused) onEpgColumnFocused(EpgColumn.RAIL)
                }
            )

            // Column 2: Channel Groups
            ChannelGroupsColumn(
                groups = uiState.groups,
                selectedGroupId = uiState.selectedGroupId,
                columnWidth = groupsWidth,
                groupFocusRequester = groupFocusRequester,
                leftFocusRequester = railFocusRequester,
                rightFocusRequester = gridFocusRequester,
                onGroupColumnFocused = { onEpgColumnFocused(EpgColumn.GROUPS) },
                onSelectGroup = onSelectGroup
            )

            // Column 3: Mini-Preview + EPG Grid
            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .clip(RoundedCornerShape(tokens.pillRadius))
                    .background(tokens.panelColor)
                    .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.pillRadius))
                    .padding(if (isCompact) 10.dp else 14.dp),
                verticalArrangement = Arrangement.spacedBy(if (isCompact) 8.dp else 12.dp)
            ) {
                // Top Half: Mini-Preview Window + Focused Program Info
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(previewHeight),
                    horizontalArrangement = Arrangement.spacedBy(if (isCompact) 10.dp else 16.dp)
                ) {
                    // Mini-Preview Window Slot (transparent frame over the shared live video surface)
                    Box(
                        modifier = Modifier
                            .fillMaxHeight()
                            .aspectRatio(16f / 9f)
                            .clip(RoundedCornerShape(tokens.cornerRadius))
                            .border(
                                1.5.dp,
                                if (uiState.previewingChannelId != null) LuminaColors.FocusElectricBlue.copy(alpha = 0.7f)
                                else tokens.borderColor,
                                RoundedCornerShape(tokens.cornerRadius)
                            )
                            .onGloballyPositioned { coords ->
                                onMiniPreviewBoundsChanged(coords.boundsInRoot())
                            }
                    )

                    // Top-Right: Program Title, Time Remaining, Progress Bar, Synopsis
                    FocusedProgramInfoCard(
                        channel = focusedChannel,
                        program = focusedProgram,
                        isPreviewingFocused = focusedChannel?.id == uiState.previewingChannelId,
                        autoCleanNames = uiState.settings.autoCleanChannelNames,
                        nowMs = nowMs,
                        isCompact = isCompact,
                        onWatchFullScreen = { focusedChannel?.let(onWatchFullScreen) },
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight()
                    )
                }

                // Bottom Half: Timeline Header + Horizontal EPG Grid
                EpgTimelineHeader(
                    timelineStartMs = timelineStartMs,
                    timelineHours = timelineHours,
                    dpPerMinute = tokens.epgDpPerMinute,
                    channelHeaderWidth = channelColWidth,
                    scrollState = timelineScrollState
                )

                if (uiState.visibleChannels.isEmpty()) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = if (uiState.selectedGroupId == LuminaUiState.GROUP_FAVORITES_ID) {
                                "No favorite channels yet. Hold OK on any channel to favorite it."
                            } else {
                                "No visible channels in this category."
                            },
                            color = LuminaColors.TextSecondary,
                            fontSize = 15.sp
                        )
                    }
                } else {
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f)
                            .onFocusChanged { if (it.hasFocus) onEpgColumnFocused(EpgColumn.GRID) },
                        verticalArrangement = Arrangement.spacedBy(tokens.itemSpacing)
                    ) {
                        itemsIndexed(
                            items = uiState.visibleChannels,
                            key = { _, ch -> ch.id },
                            contentType = { _, _ -> "epg_channel_row" }
                        ) { rowIndex, channel ->
                            val rowPrograms = uiState.programsByEpgId[channel.epgChannelId].orEmpty()
                            val isFocusTarget = channel.id == uiState.focusedChannelId ||
                                (uiState.focusedChannelId == null && rowIndex == 0)

                            EpgChannelRow(
                                channel = channel,
                                programs = rowPrograms,
                                isPreviewing = channel.id == uiState.previewingChannelId,
                                autoCleanNames = uiState.settings.autoCleanChannelNames,
                                timelineStartMs = timelineStartMs,
                                timelineEndMs = timelineEndMs,
                                dpPerMinute = tokens.epgDpPerMinute,
                                rowHeight = if (isCompact) 48.dp else tokens.epgRowHeight,
                                channelHeaderWidth = channelColWidth,
                                scrollState = timelineScrollState,
                                nowMs = nowMs,
                                rowFocusRequester = if (isFocusTarget) gridFocusRequester else null,
                                leftColumnFocusRequester = groupFocusRequester,
                                onProgramFocused = { prog -> onChannelFocused(channel, prog) },
                                onProgramClicked = { onChannelClicked(channel) },
                                onProgramLongPressed = { onChannelLongPressed(channel) }
                            )
                        }
                    }
                }
            }
        }

        // Long-press Channel Context Menu
        val contextChannel = uiState.allChannels.firstOrNull { it.id == uiState.contextMenuChannelId }
        if (contextChannel != null) {
            ChannelContextMenuDialog(
                channel = contextChannel,
                autoCleanNames = uiState.settings.autoCleanChannelNames,
                onWatchFullScreen = { onWatchFullScreen(contextChannel) },
                onToggleFavorite = { onToggleFavorite(contextChannel.id) },
                onHideChannel = { onHideChannel(contextChannel.id) },
                onDismiss = onDismissContextMenu
            )
        }
    }
}

@Composable
private fun ChannelGroupsColumn(
    groups: List<ChannelGroup>,
    selectedGroupId: String,
    columnWidth: Dp,
    groupFocusRequester: FocusRequester,
    leftFocusRequester: FocusRequester,
    rightFocusRequester: FocusRequester,
    onGroupColumnFocused: () -> Unit,
    onSelectGroup: (String) -> Unit
) {
    val tokens = LocalLuminaTokens.current

    Column(
        modifier = Modifier
            .width(columnWidth)
            .fillMaxHeight()
            .clip(RoundedCornerShape(tokens.pillRadius))
            .background(tokens.panelColor)
            .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.pillRadius))
            .onFocusChanged { if (it.hasFocus) onGroupColumnFocused() }
            .padding(10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Text(
            text = "Categories",
            color = LuminaColors.TextSecondary,
            fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
        )

        LazyColumn(
            verticalArrangement = Arrangement.spacedBy(6.dp),
            modifier = Modifier.fillMaxHeight()
        ) {
            itemsIndexed(
                items = groups,
                key = { _, grp -> grp.id },
                contentType = { _, _ -> "channel_group" }
            ) { idx, group ->
                val isSelected = group.id == selectedGroupId
                val focusTarget = isSelected || (groups.none { it.id == selectedGroupId } && idx == 0)

                LuminaFocusSurface(
                    onClick = { onSelectGroup(group.id) },
                    isSelected = isSelected,
                    cornerRadius = 11.dp,
                    modifier = Modifier
                        .fillMaxWidth()
                        .let { base -> if (focusTarget) base.focusRequester(groupFocusRequester) else base }
                        .focusProperties {
                            left = leftFocusRequester
                            right = rightFocusRequester
                        }
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = group.title,
                            color = LuminaColors.TextPrimary,
                            fontSize = 14.sp,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        Text(
                            text = "${group.channelCount}",
                            color = if (isSelected) LuminaColors.FocusElectricBlue else LuminaColors.TextSecondary,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(start = 8.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun FocusedProgramInfoCard(
    channel: Channel?,
    program: EpgProgram?,
    isPreviewingFocused: Boolean,
    autoCleanNames: Boolean,
    nowMs: Long,
    isCompact: Boolean,
    onWatchFullScreen: () -> Unit,
    modifier: Modifier = Modifier
) {
    val tokens = LocalLuminaTokens.current
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(tokens.cornerRadius))
            .background(tokens.cardColor.copy(alpha = if (tokens.isGlass) 0.58f else 1f))
            .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.cornerRadius))
            .padding(if (isCompact) 10.dp else 16.dp),
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        if (channel == null) {
            Text(
                text = "Select a channel to preview",
                color = LuminaColors.TextSecondary,
                fontSize = 15.sp
            )
            return@Column
        }

        val cleaned = ChannelNameCleaner.clean(channel.rawName, autoCleanNames)

        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Text(
                        text = "${channel.number} • ${cleaned.displayName}",
                        color = LuminaColors.FocusElectricBlue,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (program?.isLiveAt(nowMs) == true) {
                        LiveIndicatorPill()
                    }
                }
                QualityBadgeRow(badges = cleaned.badges, maxBadges = 3)
            }

            Text(
                text = program?.title ?: "Live Channel Broadcast",
                color = LuminaColors.TextPrimary,
                fontSize = if (isCompact) 15.sp else 20.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            if (!isCompact) {
                Text(
                    text = program?.description?.ifBlank { "Live broadcast stream." }
                        ?: "Tap or press OK to preview, then tap Full Screen.",
                    color = LuminaColors.TextSecondary,
                    fontSize = 13.sp,
                    lineHeight = 18.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }

        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            if (program != null) {
                LiveProgressBar(
                    progress = if (program.isLiveAt(nowMs)) program.progressAt(nowMs) else 0f,
                    height = 4.dp
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                val timeText = if (program != null) {
                    val remText = if (program.isLiveAt(nowMs)) " • ${program.remainingMinutesAt(nowMs)}m left" else ""
                    "${formatTime(program.startTimeEpochMs)} - ${formatTime(program.endTimeEpochMs)}$remText"
                } else {
                    "Live"
                }
                Text(text = timeText, color = LuminaColors.TextSecondary, fontSize = 11.sp)
                LuminaFocusSurface(
                    onClick = onWatchFullScreen,
                    cornerRadius = 8.dp,
                    containerColor = LuminaColors.FocusElectricBlue.copy(alpha = 0.25f)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(Icons.Rounded.Fullscreen, contentDescription = null, modifier = Modifier.size(14.dp))
                        Text(
                            text = if (isPreviewingFocused) "Full Screen" else "Watch",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun EpgTimelineHeader(
    timelineStartMs: Long,
    timelineHours: Int,
    dpPerMinute: Dp,
    channelHeaderWidth: Dp,
    scrollState: ScrollState
) {
    val slotCount = timelineHours * 2 // 30-minute intervals
    val slotWidth = dpPerMinute * 30

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(26.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            modifier = Modifier
                .width(channelHeaderWidth)
                .padding(horizontal = 8.dp),
            contentAlignment = Alignment.CenterStart
        ) {
            Text(
                text = "CHANNELS",
                color = LuminaColors.TextMuted,
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold
            )
        }

        Row(
            modifier = Modifier
                .weight(1f)
                .horizontalScroll(scrollState)
        ) {
            for (i in 0 until slotCount) {
                val slotMs = timelineStartMs + i * 30 * 60_000L
                Box(
                    modifier = Modifier
                        .width(slotWidth)
                        .padding(start = 6.dp),
                    contentAlignment = Alignment.CenterStart
                ) {
                    Text(
                        text = if (i == 0) "NOW • ${formatTime(slotMs)}" else formatTime(slotMs),
                        color = if (i == 0) LuminaColors.FocusElectricBlue else LuminaColors.TextSecondary,
                        fontSize = 12.sp,
                        fontWeight = if (i == 0) FontWeight.Bold else FontWeight.Medium
                    )
                }
            }
        }
    }
}

@Composable
private fun EpgChannelRow(
    channel: Channel,
    programs: List<EpgProgram>,
    isPreviewing: Boolean,
    autoCleanNames: Boolean,
    timelineStartMs: Long,
    timelineEndMs: Long,
    dpPerMinute: Dp,
    rowHeight: Dp,
    channelHeaderWidth: Dp,
    scrollState: ScrollState,
    nowMs: Long,
    rowFocusRequester: FocusRequester?,
    leftColumnFocusRequester: FocusRequester,
    onProgramFocused: (EpgProgram?) -> Unit,
    onProgramClicked: () -> Unit,
    onProgramLongPressed: () -> Unit
) {
    val tokens = LocalLuminaTokens.current
    val cleaned = remember(channel.rawName, autoCleanNames) {
        ChannelNameCleaner.clean(channel.rawName, autoCleanNames)
    }

    val visiblePrograms = remember(programs, timelineStartMs, timelineEndMs) {
        EpgTimelineIndexer.sliceWindow(programs, timelineStartMs, timelineEndMs)
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .height(rowHeight),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        // Channel Header on the left (non-focusable visual anchor; focus moves cleanly across EPG program slots)
        Row(
            modifier = Modifier
                .width(channelHeaderWidth - 8.dp)
                .fillMaxHeight()
                .clip(RoundedCornerShape(tokens.cornerRadius))
                .background(
                    if (isPreviewing) LuminaColors.FocusElectricBlue.copy(alpha = 0.18f)
                    else tokens.cardColor
                )
                .border(
                    1.dp,
                    if (isPreviewing) LuminaColors.FocusElectricBlue.copy(alpha = 0.65f) else tokens.borderColor,
                    RoundedCornerShape(tokens.cornerRadius)
                )
                .padding(horizontal = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            ChannelLogo(
                channelName = cleaned.displayName,
                logoUrl = channel.logoUrl,
                size = if (rowHeight <= 52.dp) 30.dp else 36.dp
            )
            Column(modifier = Modifier.weight(1f)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(5.dp)
                ) {
                    Text(
                        text = "${channel.number}",
                        color = LuminaColors.FocusElectricBlue,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = cleaned.displayName,
                        color = LuminaColors.TextPrimary,
                        fontSize = if (rowHeight <= 52.dp) 12.sp else 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (rowHeight > 54.dp && cleaned.badges.isNotEmpty()) {
                    Text(
                        text = cleaned.badges.take(2).joinToString(" • ") { it.label },
                        color = LuminaColors.TextMuted,
                        fontSize = 10.sp,
                        maxLines = 1
                    )
                }
            }
            if (channel.isFavorite) {
                Icon(
                    imageVector = Icons.Rounded.Favorite,
                    contentDescription = "Favorite",
                    tint = LuminaColors.LiveAccent,
                    modifier = Modifier.size(13.dp)
                )
            }
        }

        // Horizontal Timeline Program Blocks
        Row(
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight()
                .horizontalScroll(scrollState),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (visiblePrograms.isEmpty()) {
                val fallbackWidth = dpPerMinute * 120
                EpgProgramBlock(
                    title = "${cleaned.displayName} Live Stream",
                    subtitle = "No EPG guide data available",
                    isLive = true,
                    progress = 0.4f,
                    width = fallbackWidth,
                    rowHeight = rowHeight,
                    isPreviewing = isPreviewing,
                    modifier = Modifier
                        .let { if (rowFocusRequester != null) it.focusRequester(rowFocusRequester) else it }
                        .focusProperties { left = leftColumnFocusRequester }
                        .onFocusChanged { if (it.isFocused) onProgramFocused(null) },
                    onClick = onProgramClicked,
                    onLongClick = onProgramLongPressed
                )
            } else {
                visiblePrograms.forEachIndexed { idx, program ->
                    val clampedStart = program.startTimeEpochMs.coerceAtLeast(timelineStartMs)
                    val clampedEnd = program.endTimeEpochMs.coerceAtMost(timelineEndMs)
                    val minutes = ((clampedEnd - clampedStart) / 60_000f).coerceAtLeast(20f)
                    val blockWidth = (dpPerMinute * minutes) - 6.dp
                    val isLive = program.isLiveAt(nowMs)

                    val mod = Modifier
                        .let { if (idx == 0 && rowFocusRequester != null) it.focusRequester(rowFocusRequester) else it }
                        .let {
                            if (idx == 0) it.focusProperties { left = leftColumnFocusRequester } else it
                        }
                        .onFocusChanged { if (it.isFocused) onProgramFocused(program) }

                    EpgProgramBlock(
                        title = program.title,
                        subtitle = "${formatTime(program.startTimeEpochMs)} - ${formatTime(program.endTimeEpochMs)}",
                        isLive = isLive,
                        progress = if (isLive) program.progressAt(nowMs) else 0f,
                        width = blockWidth.coerceAtLeast(96.dp),
                        rowHeight = rowHeight,
                        isPreviewing = isPreviewing && isLive,
                        modifier = mod,
                        onClick = onProgramClicked,
                        onLongClick = onProgramLongPressed
                    )
                }
            }
        }
    }
}

@Composable
private fun EpgProgramBlock(
    title: String,
    subtitle: String,
    isLive: Boolean,
    progress: Float,
    width: Dp,
    rowHeight: Dp,
    isPreviewing: Boolean,
    modifier: Modifier = Modifier,
    onClick: () -> Unit,
    onLongClick: () -> Unit
) {
    val tokens = LocalLuminaTokens.current
    LuminaFocusSurface(
        onClick = onClick,
        onLongClick = onLongClick,
        isSelected = isPreviewing,
        focusedScale = 1.02f,
        modifier = modifier
            .width(width)
            .height(rowHeight - 2.dp),
        containerColor = if (isLive) tokens.elevatedPanelColor else tokens.cardColor
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 12.dp, vertical = if (rowHeight <= 52.dp) 6.dp else 9.dp),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = title,
                    color = LuminaColors.TextPrimary,
                    fontSize = if (rowHeight <= 52.dp) 12.sp else 13.sp,
                    fontWeight = if (isLive) FontWeight.SemiBold else FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (rowHeight > 54.dp) {
                    Text(
                        text = subtitle,
                        color = LuminaColors.TextSecondary,
                        fontSize = 11.sp,
                        maxLines = 1
                    )
                }
            }

            if (isLive) {
                LiveProgressBar(
                    progress = progress,
                    height = 3.dp,
                    fillColor = LuminaColors.FocusElectricBlue
                )
            }
        }
    }
}

@Composable
private fun ChannelContextMenuDialog(
    channel: Channel,
    autoCleanNames: Boolean,
    onWatchFullScreen: () -> Unit,
    onToggleFavorite: () -> Unit,
    onHideChannel: () -> Unit,
    onDismiss: () -> Unit
) {
    val tokens = LocalLuminaTokens.current
    val firstFocus = remember { FocusRequester() }
    val cleaned = ChannelNameCleaner.clean(channel.rawName, autoCleanNames)

    LaunchedEffect(channel.id) {
        runCatching { firstFocus.requestFocus() }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black.copy(alpha = 0.62f)),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .width(380.dp)
                .clip(RoundedCornerShape(tokens.pillRadius))
                .background(tokens.elevatedPanelColor)
                .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.pillRadius))
                .padding(22.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text(
                text = cleaned.displayName,
                color = LuminaColors.TextPrimary,
                fontSize = 19.sp,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = "Channel ${channel.number} • ${channel.groupTitle}",
                color = LuminaColors.TextSecondary,
                fontSize = 13.sp
            )

            Spacer(modifier = Modifier.height(4.dp))

            LuminaFocusSurface(
                onClick = onWatchFullScreen,
                modifier = Modifier
                    .fillMaxWidth()
                    .focusRequester(firstFocus),
                cornerRadius = 12.dp
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(Icons.Rounded.Fullscreen, contentDescription = null, modifier = Modifier.size(19.dp))
                    Text("Watch Full-Screen", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                }
            }

            LuminaFocusSurface(
                onClick = onToggleFavorite,
                modifier = Modifier.fillMaxWidth(),
                cornerRadius = 12.dp
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(
                        imageVector = if (channel.isFavorite) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                        contentDescription = null,
                        tint = if (channel.isFavorite) LuminaColors.LiveAccent else LuminaColors.TextPrimary,
                        modifier = Modifier.size(19.dp)
                    )
                    Text(
                        text = if (channel.isFavorite) "Remove from Favorites" else "Add to Favorites",
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 14.sp
                    )
                }
            }

            LuminaFocusSurface(
                onClick = onHideChannel,
                modifier = Modifier.fillMaxWidth(),
                cornerRadius = 12.dp
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(Icons.Rounded.VisibilityOff, contentDescription = null, modifier = Modifier.size(19.dp))
                    Text("Hide Channel", fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                }
            }

            LuminaFocusSurface(
                onClick = onDismiss,
                modifier = Modifier.fillMaxWidth(),
                cornerRadius = 12.dp
            ) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(vertical = 10.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text("Cancel", color = LuminaColors.TextSecondary, fontSize = 13.sp)
                }
            }
        }
    }
}

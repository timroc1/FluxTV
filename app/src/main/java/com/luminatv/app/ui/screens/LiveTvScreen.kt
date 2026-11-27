package com.luminatv.app.ui.screens

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.CalendarMonth
import androidx.compose.material.icons.rounded.Pause
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.PlayCircle
import androidx.compose.material.icons.rounded.Tune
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
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import androidx.tv.material3.Icon
import androidx.tv.material3.Text
import com.luminatv.app.data.epg.EpgTimelineIndexer
import com.luminatv.app.model.ChannelNameCleaner
import com.luminatv.app.player.PlaybackSnapshot
import com.luminatv.app.ui.components.LiveIndicatorPill
import com.luminatv.app.ui.components.LuminaFocusSurface
import com.luminatv.app.ui.components.fullScreenPlayerKeyHandler
import com.luminatv.app.ui.components.isDpadConfirmKey
import com.luminatv.app.ui.components.onDpadLongPress
import com.luminatv.app.ui.navigation.LiveOverlayMode
import com.luminatv.app.ui.navigation.LuminaUiState
import com.luminatv.app.ui.navigation.QuickActionSheet
import com.luminatv.app.ui.navigation.UiEffect
import com.luminatv.app.ui.theme.LuminaColors
import com.luminatv.app.ui.theme.LocalLuminaTokens
import com.luminatv.app.ui.viewmodel.LuminaViewModel
import kotlinx.coroutines.flow.SharedFlow
import kotlin.math.roundToInt

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun LiveTvScreen(
    uiState: LuminaUiState,
    playbackSnapshot: PlaybackSnapshot,
    effects: SharedFlow<UiEffect>,
    viewModel: LuminaViewModel,
    videoSurfaceContent: @Composable (modifier: Modifier, isMiniPreview: Boolean) -> Unit = { mod, _ ->
        SimulatedPhase1VideoStage(
            uiState = uiState,
            playbackSnapshot = playbackSnapshot,
            modifier = mod
        )
    }
) {
    val tokens = LocalLuminaTokens.current
    val density = LocalDensity.current
    val fullScreenFocusRequester = remember { FocusRequester() }
    var miniPreviewBounds by remember { mutableStateOf<Rect?>(null) }
    var rootOrigin by remember { mutableStateOf(Offset.Zero) }

    val isEpgOpen = uiState.liveOverlayMode == LiveOverlayMode.EPG_OVERLAY
    val isRecentOpen = uiState.liveOverlayMode == LiveOverlayMode.RECENT_STRIP
    val isQuickActionsOpen = uiState.liveOverlayMode == LiveOverlayMode.QUICK_ACTIONS
    val isHudVisible = uiState.liveOverlayMode == LiveOverlayMode.HUD_VISIBLE
    val isVodMode = uiState.activeVodItem != null

    LaunchedEffect(uiState.liveOverlayMode) {
        if (uiState.liveOverlayMode == LiveOverlayMode.FULLSCREEN ||
            uiState.liveOverlayMode == LiveOverlayMode.HUD_VISIBLE
        ) {
            runCatching { fullScreenFocusRequester.requestFocus() }
        }
    }

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .background(LuminaColors.OledBlack)
            .onGloballyPositioned { rootOrigin = it.boundsInRoot().topLeft }
    ) {
        val fullWidthDp = maxWidth
        val fullHeightDp = maxHeight
        val previewBounds = miniPreviewBounds?.translate(-rootOrigin.x, -rootOrigin.y)

        val targetX = if (isEpgOpen && previewBounds != null) with(density) { previewBounds.left.toDp() } else 0.dp
        val targetY = if (isEpgOpen && previewBounds != null) with(density) { previewBounds.top.toDp() } else 0.dp
        val targetW = if (isEpgOpen && previewBounds != null) with(density) { previewBounds.width.toDp() } else fullWidthDp
        val targetH = if (isEpgOpen && previewBounds != null) with(density) { previewBounds.height.toDp() } else fullHeightDp
        val targetCorner = if (isEpgOpen) tokens.cornerRadius else 0.dp

        val animX by animateDpAsState(targetX, tween(220), label = "videoX")
        val animY by animateDpAsState(targetY, tween(220), label = "videoY")
        val animW by animateDpAsState(targetW, tween(220), label = "videoW")
        val animH by animateDpAsState(targetH, tween(220), label = "videoH")
        val animCorner by animateDpAsState(targetCorner, tween(220), label = "videoCorner")

        // Single persistent video layer shared seamlessly between Mini-Preview and Full-Screen
        Box(
            modifier = Modifier
                .zIndex(if (isEpgOpen && previewBounds != null && uiState.contextMenuChannelId == null) 1f else 0f)
                .offset {
                    IntOffset(
                        with(density) { animX.toPx().roundToInt() },
                        with(density) { animY.toPx().roundToInt() }
                    )
                }
                .size(animW, animH)
                .clip(RoundedCornerShape(animCorner))
        ) {
            videoSurfaceContent(Modifier.fillMaxSize(), isEpgOpen)

            if (isEpgOpen && previewBounds != null) {
                val previewCh = uiState.previewingChannel
                if (previewCh != null) {
                    val previewClean = ChannelNameCleaner.clean(
                        previewCh.rawName,
                        uiState.settings.autoCleanChannelNames
                    )
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomStart)
                            .padding(10.dp)
                            .clip(RoundedCornerShape(8.dp))
                            .background(LuminaColors.OledBlack.copy(alpha = 0.72f))
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    ) {
                        Text(
                            text = "PREVIEW • ${previewClean.displayName}",
                            color = LuminaColors.TextPrimary,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }

        // Full-Screen D-pad + Touch input receptor (when not inside EPG, Recent Strip, or Quick Actions)
        if (!isEpgOpen) {
            val touchInteraction = remember { MutableInteractionSource() }
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .focusRequester(fullScreenFocusRequester)
                    .focusable(enabled = !isRecentOpen && !isQuickActionsOpen)
                    .combinedClickable(
                        enabled = !isRecentOpen && !isQuickActionsOpen,
                        interactionSource = touchInteraction,
                        indication = null,
                        onClick = { viewModel.toggleFloatingHud() },
                        onLongClick = { viewModel.openQuickActions() }
                    )
                    .fullScreenPlayerKeyHandler(
                        isVodMode = isVodMode,
                        hasModalOpen = isRecentOpen || isQuickActionsOpen,
                        onChannelUp = { viewModel.surfChannel(-1) },
                        onChannelDown = { viewModel.surfChannel(+1) },
                        onOpenEpg = { viewModel.openEpgOverlay() },
                        onOpenRecentStrip = { viewModel.openRecentStrip() },
                        onToggleHudOrPlayPause = {
                            if (isVodMode) viewModel.toggleVodPlayPause() else viewModel.toggleFloatingHud()
                        },
                        onOpenQuickActions = { viewModel.openQuickActions() },
                        onSeekForward = { viewModel.seekVodRelative(15_000L) },
                        onSeekBackward = { viewModel.seekVodRelative(-15_000L) },
                        onBackPressed = { viewModel.handleBackPressed() }
                    )
                    .onDpadLongPress(enabled = !isRecentOpen && !isQuickActionsOpen) {
                        viewModel.openQuickActions()
                    }
                    .let { mod ->
                        // Short DPAD_CENTER click when HUD / Fullscreen active
                        mod.onPreviewCenterShortClick(enabled = !isRecentOpen && !isQuickActionsOpen) {
                            if (isVodMode) viewModel.toggleVodPlayPause() else viewModel.toggleFloatingHud()
                        }
                    }
            )
        }

        // Screen B: 3-Column EPG Overlay
        if (isEpgOpen) {
            EpgOverlay(
                uiState = uiState,
                effects = effects,
                onSelectRailItem = viewModel::selectRailItem,
                onSelectGroup = viewModel::selectGroup,
                onEpgColumnFocused = viewModel::onEpgColumnFocused,
                onChannelFocused = viewModel::onChannelFocusedInEpg,
                onChannelClicked = viewModel::onChannelClickedInEpg,
                onChannelLongPressed = { ch -> viewModel.openChannelContextMenu(ch.id) },
                onToggleFavorite = viewModel::toggleFavorite,
                onHideChannel = viewModel::hideChannel,
                onWatchFullScreen = viewModel::watchChannelFullScreen,
                onDismissContextMenu = viewModel::dismissChannelContextMenu,
                onMiniPreviewBoundsChanged = { bounds -> miniPreviewBounds = bounds },
                modifier = Modifier.zIndex(if (uiState.contextMenuChannelId != null) 2f else 0f)
            )
        }

        // Touch & Remote top action pill when HUD is visible
        if (isHudVisible) {
            Row(
                modifier = Modifier
                    .zIndex(3f)
                    .align(Alignment.TopStart)
                    .padding(horizontal = 24.dp, vertical = 18.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                LuminaFocusSurface(
                    onClick = {
                        if (isVodMode) viewModel.handleBackPressed() else viewModel.openEpgOverlay()
                    },
                    cornerRadius = 999.dp
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = if (isVodMode) Icons.AutoMirrored.Rounded.ArrowBack else Icons.Rounded.CalendarMonth,
                            contentDescription = null,
                            tint = LuminaColors.TextPrimary,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = if (isVodMode) "Back" else "TV Guide",
                            color = LuminaColors.TextPrimary,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }

                if (isVodMode) {
                    LuminaFocusSurface(
                        onClick = { viewModel.toggleVodPlayPause() },
                        cornerRadius = 999.dp
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = if (playbackSnapshot.isPlaying) Icons.Rounded.Pause else Icons.Rounded.PlayArrow,
                                contentDescription = null,
                                tint = LuminaColors.TextPrimary,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = if (playbackSnapshot.isPlaying) "Pause" else "Play",
                                color = LuminaColors.TextPrimary,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                }

                LuminaFocusSurface(
                    onClick = { viewModel.openQuickActions() },
                    cornerRadius = 999.dp
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Tune,
                            contentDescription = null,
                            tint = LuminaColors.TextPrimary,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = "Actions",
                            color = LuminaColors.TextPrimary,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }
        }

        // Screen C: Bottom Floating Pill HUD
        val activeChannel = uiState.activeChannel
        val nowMs = uiState.clockEpochMs
        val programs = activeChannel?.let { uiState.programsByEpgId[it.epgChannelId] }.orEmpty()
        val (currentProg, nextProg) = EpgTimelineIndexer.findCurrentAndNext(programs, nowMs)

        BottomFloatingPillHud(
            visible = isHudVisible,
            channel = if (isVodMode) null else activeChannel,
            vodItem = uiState.activeVodItem,
            currentProgram = currentProg,
            nextProgram = nextProg,
            autoCleanNames = uiState.settings.autoCleanChannelNames,
            streamInfo = playbackSnapshot.streamInfo,
            isPlaying = playbackSnapshot.isPlaying,
            vodPositionMs = playbackSnapshot.positionMs,
            vodDurationMs = playbackSnapshot.durationMs,
            nowMs = nowMs,
            modifier = Modifier
                .zIndex(2f)
                .align(Alignment.BottomCenter)
        )

        // Screen C Slide-out Recent & Favorites strip (DPAD_RIGHT)
        val recentChannels = remember(uiState.recentChannelIds, uiState.allChannels) {
            val map = uiState.allChannels.associateBy { it.id }
            uiState.recentChannelIds.mapNotNull { map[it] }.filterNot { it.isHidden }
        }
        val favChannels = remember(uiState.allChannels) {
            uiState.allChannels.filter { it.isFavorite && !it.isHidden }
        }
        RecentChannelsStrip(
            visible = isRecentOpen,
            recentChannels = recentChannels,
            favoriteChannels = favChannels,
            activeChannelId = uiState.activeChannelId,
            autoCleanNames = uiState.settings.autoCleanChannelNames,
            onSelectChannel = { ch -> viewModel.watchChannelFullScreen(ch) },
            modifier = Modifier
                .zIndex(2f)
                .align(Alignment.CenterEnd)
        )

        // Screen D: Quick Action Pill Menu
        QuickActionMenu(
            visible = isQuickActionsOpen,
            isFavorite = activeChannel?.isFavorite == true,
            aspectRatioMode = playbackSnapshot.aspectRatioMode,
            sleepTimer = uiState.sleepTimer,
            sleepRemainingSeconds = uiState.sleepRemainingSeconds,
            activeSheet = uiState.quickActionSheet,
            streamInfo = playbackSnapshot.streamInfo,
            audioTracks = playbackSnapshot.audioTracks,
            subtitleTracks = playbackSnapshot.subtitleTracks,
            onToggleFavorite = { activeChannel?.let { viewModel.toggleFavorite(it.id) } },
            onToggleAudioSubtitlesSheet = { viewModel.toggleQuickActionSheet(QuickActionSheet.AUDIO_SUBTITLES) },
            onCycleAspectRatio = viewModel::cycleAspectRatio,
            onCycleSleepTimer = viewModel::cycleSleepTimer,
            onToggleStreamInfoSheet = { viewModel.toggleQuickActionSheet(QuickActionSheet.STREAM_INFO) },
            onSelectAudioTrack = viewModel::selectAudioTrack,
            onSelectSubtitleTrack = viewModel::selectSubtitleTrack,
            modifier = Modifier
                .zIndex(2f)
                .align(Alignment.BottomCenter)
        )
    }
}

@Composable
private fun SimulatedPhase1VideoStage(
    uiState: LuminaUiState,
    playbackSnapshot: PlaybackSnapshot,
    modifier: Modifier = Modifier
) {
    val activeChannel = uiState.activeChannel
    val vodItem = uiState.activeVodItem
    val title = when {
        vodItem != null -> vodItem.title
        activeChannel != null -> ChannelNameCleaner.clean(
            activeChannel.rawName,
            uiState.settings.autoCleanChannelNames
        ).displayName
        else -> "FluxTV"
    }

    val accentColor = when {
        vodItem != null -> Color(vodItem.accentColorHex)
        activeChannel?.groupTitle == "Sports" -> Color(0xFF1E3A8A)
        activeChannel?.groupTitle == "News" -> Color(0xFF0F766E)
        activeChannel?.groupTitle == "Movies" -> Color(0xFF6D28D9)
        else -> Color(0xFF1D4ED8)
    }

    Box(
        modifier = modifier
            .background(
                Brush.linearGradient(
                    colors = listOf(accentColor.copy(alpha = 0.52f), LuminaColors.OledBlack, Color(0xFF0F172A))
                )
            ),
        contentAlignment = Alignment.Center
    ) {
        if (uiState.liveOverlayMode != LiveOverlayMode.EPG_OVERLAY) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier
                    .clip(RoundedCornerShape(18.dp))
                    .background(Color.Black.copy(alpha = 0.36f))
                    .border(1.dp, Color.White.copy(alpha = 0.14f), RoundedCornerShape(18.dp))
                    .padding(horizontal = 28.dp, vertical = 20.dp)
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.PlayCircle,
                        contentDescription = null,
                        tint = LuminaColors.FocusElectricBlue,
                        modifier = Modifier.size(30.dp)
                    )
                    Text(
                        text = title,
                        color = LuminaColors.TextPrimary,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold
                    )
                    if (vodItem == null) LiveIndicatorPill()
                }
                Text(
                    text = if (playbackSnapshot.isPlaying) {
                        "Stream ready (${playbackSnapshot.streamInfo.resolution} • ${playbackSnapshot.streamInfo.videoCodec})"
                    } else {
                        "Paused"
                    },
                    color = LuminaColors.TextSecondary,
                    fontSize = 13.sp
                )
            }
        }
    }
}

@Composable
private fun Modifier.onPreviewCenterShortClick(
    enabled: Boolean,
    onClick: () -> Unit
): Modifier {
    if (!enabled) return this
    var downMs by remember { mutableStateOf(0L) }
    return onPreviewKeyEvent { event ->
        if (!event.key.isDpadConfirmKey()) return@onPreviewKeyEvent false
        when (event.type) {
            KeyEventType.KeyDown -> {
                if (event.nativeKeyEvent.repeatCount == 0) {
                    downMs = System.currentTimeMillis()
                }
                false
            }
            KeyEventType.KeyUp -> {
                val elapsed = if (downMs > 0L) System.currentTimeMillis() - downMs else 0L
                downMs = 0L
                if (elapsed in 1L..449L) {
                    onClick()
                    true
                } else {
                    false
                }
            }
            else -> false
        }
    }
}

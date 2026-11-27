package com.luminatv.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.tv.material3.Text
import com.luminatv.app.data.server.LocalOnboardingServer
import com.luminatv.app.data.server.OnboardingSubmission
import com.luminatv.app.data.server.QrCodeGenerator
import com.luminatv.app.model.VodType
import com.luminatv.app.ui.navigation.MainDestination
import com.luminatv.app.ui.navigation.RailItem
import com.luminatv.app.ui.navigation.UiEffect
import com.luminatv.app.ui.screens.HomeScreen
import com.luminatv.app.ui.screens.LiveTvScreen
import com.luminatv.app.ui.screens.OnboardingScreen
import com.luminatv.app.ui.screens.SearchOverlayScreen
import com.luminatv.app.ui.screens.SettingsScreen
import com.luminatv.app.ui.screens.VodHubScreen
import com.luminatv.app.ui.theme.LuminaColors
import com.luminatv.app.ui.theme.LuminaTheme
import com.luminatv.app.ui.theme.LocalLuminaTokens
import com.luminatv.app.ui.viewmodel.LuminaViewModel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

@Composable
fun LuminaApp(
    viewModel: LuminaViewModel,
    onExitApp: () -> Unit,
    onboardingUrl: String = "http://192.168.1.42:8787",
    qrBitmap: ImageBitmap? = null,
    onRefreshPlaylists: () -> Unit = {},
    videoSurfaceContent: (@Composable (modifier: Modifier, isMiniPreview: Boolean) -> Unit)? = null
) {
    val uiState by viewModel.uiState.collectAsStateWithLifecycle()
    val playbackSnapshot by viewModel.playbackSnapshot.collectAsStateWithLifecycle()
    var toastMessage by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        viewModel.effects.collect { effect ->
            when (effect) {
                UiEffect.ExitApp -> onExitApp()
                is UiEffect.ShowToast -> toastMessage = effect.message
                is UiEffect.RequestEpgColumnFocus -> Unit
            }
        }
    }

    LaunchedEffect(toastMessage) {
        if (toastMessage != null) {
            delay(2_200L)
            toastMessage = null
        }
    }

    BackHandler(enabled = true) {
        viewModel.handleBackPressed()
    }

    LuminaTheme(visualPreset = uiState.settings.visualPreset) {
        val tokens = LocalLuminaTokens.current
        val isFullScreenVideo =
            uiState.destination == com.luminatv.app.ui.navigation.MainDestination.LIVE_TV &&
                uiState.liveOverlayMode == com.luminatv.app.ui.navigation.LiveOverlayMode.FULLSCREEN

        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(LuminaColors.OledBlack)
                .then(
                    if (isFullScreenVideo) Modifier
                    else Modifier.windowInsetsPadding(WindowInsets.safeDrawing)
                )
        ) {
            when (uiState.destination) {
                MainDestination.HOME -> {
                    HomeScreen(
                        uiState = uiState,
                        onSelectRailItem = viewModel::selectRailItem,
                        onWatchChannel = { ch -> viewModel.watchChannelFullScreen(ch) },
                        onToggleFavorite = viewModel::toggleFavorite,
                        onOpenSportsGuide = { viewModel.openSportsGuide() }
                    )
                }

                MainDestination.ONBOARDING,
                MainDestination.QR_SETUP -> {
                    var activeUrl by remember { mutableStateOf(onboardingUrl) }
                    var activeQr by remember { mutableStateOf(qrBitmap) }

                    LaunchedEffect(Unit) {
                        val server = withContext(Dispatchers.IO) {
                            runCatching { LocalOnboardingServer.startAvailable() }.getOrNull()
                        } ?: return@LaunchedEffect

                        val url = server.onboardingUrl()
                        val qr = withContext(Dispatchers.Default) {
                            runCatching { QrCodeGenerator.generate(url, sizePx = 512) }.getOrNull()
                        }
                        activeUrl = url
                        activeQr = qr
                        try {
                            server.submissions.collect { submission ->
                                when (submission) {
                                    is OnboardingSubmission.M3u -> {
                                        viewModel.addManualM3uPlaylist(
                                            name = submission.name,
                                            m3uUrl = submission.m3uUrl,
                                            epgUrl = submission.epgUrl
                                        )
                                    }
                                    is OnboardingSubmission.Xtream -> {
                                        viewModel.addManualXtreamPlaylist(
                                            name = submission.name,
                                            serverUrl = submission.serverUrl,
                                            username = submission.username,
                                            password = submission.password
                                        )
                                    }
                                }
                            }
                        } finally {
                            withContext(NonCancellable + Dispatchers.IO) {
                                runCatching { server.stop() }
                            }
                        }
                    }

                    OnboardingScreen(
                        showLeftRail = uiState.destination == MainDestination.QR_SETUP && uiState.playlists.isNotEmpty(),
                        selectedRailItem = RailItem.QR_SETUP,
                        onSelectRailItem = viewModel::selectRailItem,
                        serverUrlText = activeUrl,
                        qrBitmap = activeQr,
                        isSyncing = uiState.isSyncingPlaylist,
                        statusMessage = uiState.statusMessage,
                        errorMessage = uiState.errorMessage,
                        onLoadDemoPlaylist = { viewModel.loadDemoPlaylist() },
                        onAddM3uPlaylist = viewModel::addManualM3uPlaylist,
                        onAddXtreamPlaylist = viewModel::addManualXtreamPlaylist
                    )
                }

                MainDestination.LIVE_TV -> {
                    if (videoSurfaceContent != null) {
                        LiveTvScreen(
                            uiState = uiState,
                            playbackSnapshot = playbackSnapshot,
                            effects = viewModel.effects,
                            viewModel = viewModel,
                            videoSurfaceContent = videoSurfaceContent
                        )
                    } else {
                        LiveTvScreen(
                            uiState = uiState,
                            playbackSnapshot = playbackSnapshot,
                            effects = viewModel.effects,
                            viewModel = viewModel
                        )
                    }
                }

                MainDestination.MOVIES -> {
                    VodHubScreen(
                        vodType = VodType.MOVIE,
                        allVodItems = uiState.vodItems,
                        selectedRailItem = RailItem.MOVIES,
                        onSelectRailItem = viewModel::selectRailItem,
                        onPlayVod = viewModel::playVodItem
                    )
                }

                MainDestination.SERIES -> {
                    VodHubScreen(
                        vodType = VodType.SERIES,
                        allVodItems = uiState.vodItems,
                        selectedRailItem = RailItem.SERIES,
                        onSelectRailItem = viewModel::selectRailItem,
                        onPlayVod = viewModel::playVodItem
                    )
                }

                MainDestination.SEARCH -> {
                    SearchOverlayScreen(
                        uiState = uiState,
                        onSelectRailItem = viewModel::selectRailItem,
                        onQueryChange = viewModel::updateSearchQuery,
                        onSelectChannel = { ch -> viewModel.watchChannelFullScreen(ch) },
                        onSelectVod = { vod -> viewModel.playVodItem(vod) }
                    )
                }

                MainDestination.SETTINGS -> {
                    SettingsScreen(
                        uiState = uiState,
                        onSelectRailItem = viewModel::selectRailItem,
                        onSelectVisualPreset = viewModel::setVisualPreset,
                        onToggleAutoClean = viewModel::toggleAutoCleanChannelNames,
                        onOpenQrSetup = { viewModel.selectRailItem(RailItem.QR_SETUP) },
                        onLoadDemoPlaylist = { viewModel.loadDemoPlaylist() },
                        onRefreshPlaylists = onRefreshPlaylists,
                        onDeletePlaylist = viewModel::deletePlaylist,
                        onUnhideAll = viewModel::unhideAllChannels,
                        onSelectBufferSize = viewModel::setBufferSize,
                        onSelectDecoderMode = viewModel::setDecoderMode,
                        onToggleFrameRateMatching = viewModel::toggleFrameRateMatching,
                        onCycleEpgRefresh = viewModel::cycleEpgRefreshInterval
                    )
                }
            }

            // Floating status / toast pill
            AnimatedVisibility(
                visible = toastMessage != null,
                enter = fadeIn(),
                exit = fadeOut(),
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .padding(top = 24.dp)
            ) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(999.dp))
                        .background(tokens.elevatedPanelColor)
                        .border(1.dp, tokens.borderColor, RoundedCornerShape(999.dp))
                        .padding(horizontal = 20.dp, vertical = 10.dp)
                ) {
                    Text(
                        text = toastMessage.orEmpty(),
                        color = LuminaColors.TextPrimary,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }
        }
    }
}

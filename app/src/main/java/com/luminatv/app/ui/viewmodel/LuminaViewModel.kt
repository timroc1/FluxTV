package com.luminatv.app.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.luminatv.app.data.epg.EpgTimelineIndexer
import com.luminatv.app.data.mock.DemoPlaylistProvider
import com.luminatv.app.data.repository.LuminaDataRepository
import com.luminatv.app.model.AspectRatioMode
import com.luminatv.app.model.AudioTrackOption
import com.luminatv.app.model.BufferSizePreset
import com.luminatv.app.model.Channel
import com.luminatv.app.model.ChannelGroup
import com.luminatv.app.model.DecoderMode
import com.luminatv.app.model.EpgProgram
import com.luminatv.app.model.PlaylistSource
import com.luminatv.app.model.PlaylistType
import com.luminatv.app.model.SleepTimerOption
import com.luminatv.app.model.SubtitleTrackOption
import com.luminatv.app.model.UserSettings
import com.luminatv.app.model.VisualPreset
import com.luminatv.app.model.VodItem
import com.luminatv.app.model.VodType
import com.luminatv.app.player.PlaybackController
import com.luminatv.app.player.PlaybackSnapshot
import com.luminatv.app.player.PreviewPlaybackController
import com.luminatv.app.ui.navigation.EpgColumn
import com.luminatv.app.ui.navigation.LiveOverlayMode
import com.luminatv.app.ui.navigation.LuminaUiState
import com.luminatv.app.ui.navigation.MainDestination
import com.luminatv.app.ui.navigation.QuickActionSheet
import com.luminatv.app.ui.navigation.RailItem
import com.luminatv.app.ui.navigation.UiEffect
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class LuminaViewModel(
    val playbackController: PlaybackController = PreviewPlaybackController(),
    private val repository: LuminaDataRepository? = null,
    private val autoTickClock: Boolean = true
) : ViewModel() {

    private val _uiState = MutableStateFlow(LuminaUiState())
    val uiState: StateFlow<LuminaUiState> = _uiState.asStateFlow()

    val playbackSnapshot: StateFlow<PlaybackSnapshot> = playbackController.snapshot

    private val _effects = MutableSharedFlow<UiEffect>(extraBufferCapacity = 16)
    val effects: SharedFlow<UiEffect> = _effects.asSharedFlow()

    private var hudAutoHideJob: Job? = null
    private var sleepTimerJob: Job? = null
    private var lastExitPromptMs: Long = -1L
    private var initialRouteResolved = false

    init {
        if (repository != null) {
            observeRepository(repository)
        }
        if (autoTickClock) {
            viewModelScope.launch {
                while (true) {
                    delay(30_000L)
                    _uiState.update { it.copy(clockEpochMs = System.currentTimeMillis()) }
                }
            }
        }
    }

    private fun observeRepository(repo: LuminaDataRepository) {
        val nowMs = System.currentTimeMillis()
        val windowStart = nowMs - 2 * 3_600_000L
        val windowEnd = nowMs + 8 * 3_600_000L

        viewModelScope.launch {
            repo.observePlaylists().collect { playlists ->
                _uiState.update { state ->
                    val resolvedDest = if (!initialRouteResolved && playlists.isNotEmpty() && state.destination == MainDestination.ONBOARDING) {
                        initialRouteResolved = true
                        MainDestination.HOME
                    } else {
                        if (playlists.isNotEmpty()) initialRouteResolved = true
                        state.destination
                    }
                    val resolvedRail = if (resolvedDest == MainDestination.HOME) RailItem.HOME else state.selectedRailItem
                    state.copy(playlists = playlists, destination = resolvedDest, selectedRailItem = resolvedRail)
                }
            }
        }

        viewModelScope.launch {
            repo.observeChannels().collect { channels ->
                val groups = computeGroups(channels)
                _uiState.update { state ->
                    val groupId = if (groups.any { it.id == state.selectedGroupId }) {
                        state.selectedGroupId
                    } else {
                        groups.firstOrNull { it.id == LuminaUiState.GROUP_ALL_ID }?.id
                            ?: groups.firstOrNull()?.id
                            ?: LuminaUiState.GROUP_ALL_ID
                    }
                    val visible = filterChannelsForGroup(channels, groupId)
                    val firstId = visible.firstOrNull()?.id
                    val previewId = state.previewingChannelId?.takeIf { id -> channels.any { it.id == id } } ?: firstId
                    val activeId = state.activeChannelId?.takeIf { id -> channels.any { it.id == id } } ?: firstId
                    val focusedId = state.focusedChannelId?.takeIf { id -> visible.any { it.id == id } } ?: firstId

                    state.copy(
                        allChannels = channels,
                        groups = groups,
                        selectedGroupId = groupId,
                        visibleChannels = visible,
                        previewingChannelId = previewId,
                        activeChannelId = activeId,
                        focusedChannelId = focusedId
                    )
                }
                val previewCh = _uiState.value.previewingChannel
                if (previewCh != null && playbackController.snapshot.value.loadedStreamId == null) {
                    playbackController.playLive(previewCh.id, previewCh.streamUrl)
                }
            }
        }

        viewModelScope.launch {
            repo.observeProgramsWindow(windowStart, windowEnd).collect { programs ->
                val indexed = withContext(Dispatchers.Default) {
                    EpgTimelineIndexer.buildIndex(programs)
                }
                _uiState.update { it.copy(programsByEpgId = indexed) }
            }
        }

        viewModelScope.launch {
            repo.observeVodItems().collect { vod ->
                _uiState.update { it.copy(vodItems = vod) }
            }
        }

        viewModelScope.launch {
            repo.observeRecentChannelIds().collect { recents ->
                _uiState.update { it.copy(recentChannelIds = recents) }
            }
        }

        viewModelScope.launch {
            repo.observeSettings().collect { settings ->
                _uiState.update { it.copy(settings = settings) }
                playbackController.applyPlayerConfig(
                    settings.bufferSize,
                    settings.decoderMode,
                    settings.frameRateMatching
                )
            }
        }
    }

    fun loadDemoPlaylist(nowMs: Long = System.currentTimeMillis()) {
        if (repository != null) {
            viewModelScope.launch {
                _uiState.update { it.copy(isSyncingPlaylist = true, errorMessage = null) }
                runCatching { repository.loadDemoPlaylist(nowMs) }
                    .onSuccess { source ->
                        _uiState.update {
                            it.copy(
                                isSyncingPlaylist = false,
                                destination = MainDestination.LIVE_TV,
                                liveOverlayMode = LiveOverlayMode.EPG_OVERLAY,
                                activeEpgColumn = EpgColumn.GRID,
                                selectedRailItem = RailItem.LIVE_TV,
                                statusMessage = "Loaded ${source.name} (${source.channelCount} channels)"
                            )
                        }
                        _effects.tryEmit(UiEffect.RequestEpgColumnFocus(EpgColumn.GRID))
                    }
                    .onFailure { err ->
                        _uiState.update {
                            it.copy(isSyncingPlaylist = false, errorMessage = err.localizedMessage ?: "Demo load failed")
                        }
                    }
            }
            return
        }

        val bundle = DemoPlaylistProvider.buildDemoBundle(nowMs)
        applyLoadedPlaylistData(
            playlists = listOf(bundle.playlist),
            channels = bundle.channels,
            programs = bundle.programs,
            vodItems = bundle.vodItems,
            nowMs = nowMs
        )
        _uiState.update { state ->
            state.copy(
                destination = MainDestination.LIVE_TV,
                liveOverlayMode = LiveOverlayMode.EPG_OVERLAY,
                activeEpgColumn = EpgColumn.GRID,
                selectedRailItem = RailItem.LIVE_TV,
                statusMessage = "Loaded demo playlist (${bundle.channels.size} channels)",
                errorMessage = null
            )
        }
        val firstChannel = bundle.channels.firstOrNull()
        if (firstChannel != null) {
            startPreviewChannel(firstChannel)
        }
        _effects.tryEmit(UiEffect.RequestEpgColumnFocus(EpgColumn.GRID))
    }

    fun addManualM3uPlaylist(name: String, m3uUrl: String, epgUrl: String = "") {
        val cleanUrl = m3uUrl.trim()
        if (cleanUrl.isBlank()) {
            _uiState.update { it.copy(errorMessage = "Please enter a valid M3U playlist URL.") }
            return
        }
        val cleanName = name.trim().ifEmpty { "My IPTV Playlist" }

        if (repository != null) {
            viewModelScope.launch {
                _uiState.update { it.copy(isSyncingPlaylist = true, errorMessage = null, statusMessage = null) }
                runCatching { repository.importM3uPlaylist(cleanName, cleanUrl, epgUrl) }
                    .onSuccess { source ->
                        _uiState.update {
                            it.copy(
                                isSyncingPlaylist = false,
                                destination = MainDestination.LIVE_TV,
                                liveOverlayMode = LiveOverlayMode.EPG_OVERLAY,
                                activeEpgColumn = EpgColumn.GRID,
                                selectedRailItem = RailItem.LIVE_TV,
                                statusMessage = "Imported ${source.name} (${source.channelCount} channels)"
                            )
                        }
                        _effects.tryEmit(UiEffect.ShowToast("Imported ${source.channelCount} channels"))
                    }
                    .onFailure { err ->
                        _uiState.update {
                            it.copy(
                                isSyncingPlaylist = false,
                                errorMessage = err.localizedMessage ?: "Failed to import M3U playlist."
                            )
                        }
                    }
            }
            return
        }

        val bundle = DemoPlaylistProvider.buildDemoBundle()
        val playlistId = "m3u_${System.currentTimeMillis()}"
        val customChannels = bundle.channels.map { it.copy(id = "${playlistId}_${it.id}", playlistId = playlistId) }
        val customSource = PlaylistSource(
            id = playlistId,
            name = cleanName,
            type = PlaylistType.M3U,
            sourceUrl = cleanUrl,
            epgUrl = epgUrl.trim(),
            channelCount = customChannels.size,
            vodCount = bundle.vodItems.size,
            lastSyncedEpochMs = System.currentTimeMillis()
        )
        applyLoadedPlaylistData(
            playlists = _uiState.value.playlists + customSource,
            channels = _uiState.value.allChannels + customChannels,
            programs = bundle.programs,
            vodItems = (_uiState.value.vodItems + bundle.vodItems).distinctBy { it.id },
            nowMs = System.currentTimeMillis()
        )
        _uiState.update {
            it.copy(
                destination = MainDestination.LIVE_TV,
                liveOverlayMode = LiveOverlayMode.EPG_OVERLAY,
                activeEpgColumn = EpgColumn.GRID,
                statusMessage = "Added $cleanName",
                errorMessage = null
            )
        }
        customChannels.firstOrNull()?.let { startPreviewChannel(it) }
    }

    fun addManualXtreamPlaylist(name: String, serverUrl: String, username: String, password: String) {
        if (serverUrl.isBlank() || username.isBlank() || password.isBlank()) {
            _uiState.update { it.copy(errorMessage = "Server URL, Username, and Password are required.") }
            return
        }
        val cleanName = name.trim().ifEmpty { "Xtream Playlist" }

        if (repository != null) {
            viewModelScope.launch {
                _uiState.update { it.copy(isSyncingPlaylist = true, errorMessage = null, statusMessage = null) }
                runCatching { repository.importXtreamPlaylist(cleanName, serverUrl, username, password) }
                    .onSuccess { source ->
                        _uiState.update {
                            it.copy(
                                isSyncingPlaylist = false,
                                destination = MainDestination.LIVE_TV,
                                liveOverlayMode = LiveOverlayMode.EPG_OVERLAY,
                                activeEpgColumn = EpgColumn.GRID,
                                selectedRailItem = RailItem.LIVE_TV,
                                statusMessage = "Connected ${source.name} (${source.channelCount} channels)"
                            )
                        }
                        _effects.tryEmit(UiEffect.ShowToast("Connected ${source.channelCount} channels"))
                    }
                    .onFailure { err ->
                        _uiState.update {
                            it.copy(
                                isSyncingPlaylist = false,
                                errorMessage = err.localizedMessage ?: "Failed to connect to Xtream server."
                            )
                        }
                    }
            }
            return
        }

        val bundle = DemoPlaylistProvider.buildDemoBundle()
        val playlistId = "xt_${System.currentTimeMillis()}"
        val customChannels = bundle.channels.map { it.copy(id = "${playlistId}_${it.id}", playlistId = playlistId) }
        val customSource = PlaylistSource(
            id = playlistId,
            name = cleanName,
            type = PlaylistType.XTREAM,
            serverUrl = serverUrl.trim(),
            username = username.trim(),
            password = password,
            channelCount = customChannels.size,
            vodCount = bundle.vodItems.size,
            lastSyncedEpochMs = System.currentTimeMillis()
        )
        applyLoadedPlaylistData(
            playlists = _uiState.value.playlists + customSource,
            channels = _uiState.value.allChannels + customChannels,
            programs = bundle.programs,
            vodItems = (_uiState.value.vodItems + bundle.vodItems).distinctBy { it.id },
            nowMs = System.currentTimeMillis()
        )
        _uiState.update {
            it.copy(
                destination = MainDestination.LIVE_TV,
                liveOverlayMode = LiveOverlayMode.EPG_OVERLAY,
                activeEpgColumn = EpgColumn.GRID,
                statusMessage = "Connected to $cleanName",
                errorMessage = null
            )
        }
        customChannels.firstOrNull()?.let { startPreviewChannel(it) }
    }

    fun refreshPlaylists() {
        val repo = repository ?: return
        viewModelScope.launch {
            _effects.tryEmit(UiEffect.ShowToast("Syncing EPG guide..."))
            runCatching { repo.refreshAllEpg() }
                .onSuccess { count ->
                    _effects.tryEmit(UiEffect.ShowToast("Synced $count EPG programs"))
                }
                .onFailure { err ->
                    _effects.tryEmit(UiEffect.ShowToast("EPG sync error: ${err.localizedMessage ?: "Network error"}"))
                }
        }
    }

    private fun applyLoadedPlaylistData(
        playlists: List<PlaylistSource>,
        channels: List<Channel>,
        programs: List<EpgProgram>,
        vodItems: List<VodItem>,
        nowMs: Long
    ) {
        val groupedPrograms = programs.groupBy { it.epgChannelId }
            .mapValues { (_, list) -> list.sortedBy { it.startTimeEpochMs } }
        val groups = computeGroups(channels)
        val defaultGroupId = groups.firstOrNull { it.id == LuminaUiState.GROUP_ALL_ID }?.id
            ?: groups.firstOrNull()?.id
            ?: LuminaUiState.GROUP_ALL_ID
        val visible = filterChannelsForGroup(channels, defaultGroupId)
        val firstId = visible.firstOrNull()?.id

        _uiState.update { current ->
            current.copy(
                playlists = playlists,
                allChannels = channels,
                groups = groups,
                selectedGroupId = defaultGroupId,
                visibleChannels = visible,
                previewingChannelId = current.previewingChannelId?.takeIf { id -> channels.any { it.id == id } } ?: firstId,
                activeChannelId = current.activeChannelId?.takeIf { id -> channels.any { it.id == id } } ?: firstId,
                focusedChannelId = firstId,
                programsByEpgId = groupedPrograms,
                vodItems = vodItems,
                clockEpochMs = nowMs
            )
        }
    }

    fun selectRailItem(item: RailItem) {
        when (item) {
            RailItem.HOME -> _uiState.update {
                it.copy(destination = MainDestination.HOME, selectedRailItem = item)
            }
            RailItem.SEARCH -> _uiState.update {
                it.copy(destination = MainDestination.SEARCH, selectedRailItem = item)
            }
            RailItem.FAVORITES -> {
                selectGroup(LuminaUiState.GROUP_FAVORITES_ID)
                _uiState.update {
                    it.copy(
                        destination = MainDestination.LIVE_TV,
                        liveOverlayMode = LiveOverlayMode.EPG_OVERLAY,
                        activeEpgColumn = EpgColumn.GRID,
                        selectedRailItem = item
                    )
                }
                _effects.tryEmit(UiEffect.RequestEpgColumnFocus(EpgColumn.GRID))
            }
            RailItem.LIVE_TV -> {
                _uiState.update {
                    it.copy(
                        destination = MainDestination.LIVE_TV,
                        liveOverlayMode = LiveOverlayMode.EPG_OVERLAY,
                        activeEpgColumn = EpgColumn.GRID,
                        selectedRailItem = item,
                        activeVodItem = null
                    )
                }
                _effects.tryEmit(UiEffect.RequestEpgColumnFocus(EpgColumn.GRID))
            }
            RailItem.MOVIES -> _uiState.update {
                it.copy(destination = MainDestination.MOVIES, selectedRailItem = item)
            }
            RailItem.SERIES -> _uiState.update {
                it.copy(destination = MainDestination.SERIES, selectedRailItem = item)
            }
            RailItem.QR_SETUP -> _uiState.update {
                it.copy(destination = MainDestination.QR_SETUP, selectedRailItem = item)
            }
            RailItem.SETTINGS -> _uiState.update {
                it.copy(destination = MainDestination.SETTINGS, selectedRailItem = item)
            }
        }
    }

    fun openSportsGuide() {
        val state = _uiState.value
        val sportsGroup = state.groups.firstOrNull {
            it.title.contains("nba", ignoreCase = true) || it.title.contains("basketball", ignoreCase = true)
        } ?: state.groups.firstOrNull {
            it.title.contains("sport", ignoreCase = true)
        }
        if (sportsGroup != null) {
            selectGroup(sportsGroup.id)
        }
        _uiState.update {
            it.copy(
                destination = MainDestination.LIVE_TV,
                liveOverlayMode = LiveOverlayMode.EPG_OVERLAY,
                activeEpgColumn = EpgColumn.GRID,
                selectedRailItem = RailItem.LIVE_TV,
                activeVodItem = null
            )
        }
        _effects.tryEmit(UiEffect.RequestEpgColumnFocus(EpgColumn.GRID))
    }

    fun selectGroup(groupId: String) {
        _uiState.update { state ->
            val visible = filterChannelsForGroup(state.allChannels, groupId)
            val newFocused = if (visible.any { it.id == state.focusedChannelId }) {
                state.focusedChannelId
            } else {
                visible.firstOrNull()?.id
            }
            state.copy(
                selectedGroupId = groupId,
                visibleChannels = visible,
                focusedChannelId = newFocused
            )
        }
    }

    fun onEpgColumnFocused(column: EpgColumn) {
        _uiState.update { it.copy(activeEpgColumn = column) }
    }

    fun onChannelFocusedInEpg(channel: Channel, program: EpgProgram? = null) {
        _uiState.update {
            it.copy(
                focusedChannelId = channel.id,
                focusedProgramId = program?.id ?: it.focusedProgramId
            )
        }
    }

    fun onChannelClickedInEpg(channel: Channel) {
        val state = _uiState.value
        if (state.previewingChannelId == channel.id && state.activeChannelId == channel.id) {
            _uiState.update {
                it.copy(
                    liveOverlayMode = LiveOverlayMode.FULLSCREEN,
                    activeVodItem = null,
                    quickActionSheet = QuickActionSheet.NONE,
                    contextMenuChannelId = null
                )
            }
            playbackController.playLive(channel.id, channel.streamUrl)
        } else {
            startPreviewChannel(channel)
        }
    }

    fun watchChannelFullScreen(channel: Channel) {
        startPreviewChannel(channel)
        _uiState.update {
            it.copy(
                destination = MainDestination.LIVE_TV,
                liveOverlayMode = LiveOverlayMode.FULLSCREEN,
                activeVodItem = null,
                contextMenuChannelId = null,
                quickActionSheet = QuickActionSheet.NONE
            )
        }
        showHudTemporarily()
    }

    private fun startPreviewChannel(channel: Channel) {
        playbackController.playLive(channel.id, channel.streamUrl)
        if (repository != null) {
            viewModelScope.launch { repository.recordChannelWatched(channel.id) }
        }
        _uiState.update { state ->
            val updatedRecents = (listOf(channel.id) + state.recentChannelIds.filterNot { it == channel.id }).take(15)
            state.copy(
                previewingChannelId = channel.id,
                activeChannelId = channel.id,
                focusedChannelId = channel.id,
                recentChannelIds = updatedRecents
            )
        }
    }

    fun surfChannel(delta: Int) {
        val state = _uiState.value
        val list = state.visibleChannels.ifEmpty { state.allChannels.filterNot { it.isHidden } }
        if (list.isEmpty()) return

        val currentIdx = list.indexOfFirst { it.id == state.activeChannelId }
        val nextIdx = if (currentIdx == -1) {
            0
        } else {
            ((currentIdx + delta) % list.size + list.size) % list.size
        }
        val target = list[nextIdx]
        startPreviewChannel(target)
        showHudTemporarily()
    }

    fun showHudTemporarily() {
        hudAutoHideJob?.cancel()
        _uiState.update {
            it.copy(
                liveOverlayMode = LiveOverlayMode.HUD_VISIBLE,
                quickActionSheet = QuickActionSheet.NONE
            )
        }
        hudAutoHideJob = viewModelScope.launch {
            delay(HUD_AUTO_HIDE_MS)
            _uiState.update { current ->
                if (current.liveOverlayMode == LiveOverlayMode.HUD_VISIBLE) {
                    current.copy(liveOverlayMode = LiveOverlayMode.FULLSCREEN)
                } else {
                    current
                }
            }
        }
    }

    fun toggleFloatingHud() {
        val currentMode = _uiState.value.liveOverlayMode
        if (currentMode == LiveOverlayMode.HUD_VISIBLE) {
            hudAutoHideJob?.cancel()
            _uiState.update { it.copy(liveOverlayMode = LiveOverlayMode.FULLSCREEN) }
        } else {
            showHudTemporarily()
        }
    }

    fun openEpgOverlay(focusColumn: EpgColumn = EpgColumn.GRID) {
        hudAutoHideJob?.cancel()
        _uiState.update {
            it.copy(
                destination = MainDestination.LIVE_TV,
                liveOverlayMode = LiveOverlayMode.EPG_OVERLAY,
                activeEpgColumn = focusColumn,
                quickActionSheet = QuickActionSheet.NONE,
                contextMenuChannelId = null
            )
        }
        _effects.tryEmit(UiEffect.RequestEpgColumnFocus(focusColumn))
    }

    fun openRecentStrip() {
        hudAutoHideJob?.cancel()
        _uiState.update {
            it.copy(
                liveOverlayMode = LiveOverlayMode.RECENT_STRIP,
                quickActionSheet = QuickActionSheet.NONE
            )
        }
    }

    fun openQuickActions() {
        hudAutoHideJob?.cancel()
        _uiState.update {
            it.copy(
                liveOverlayMode = LiveOverlayMode.QUICK_ACTIONS,
                quickActionSheet = QuickActionSheet.NONE
            )
        }
    }

    fun toggleQuickActionSheet(sheet: QuickActionSheet) {
        _uiState.update { state ->
            val next = if (state.quickActionSheet == sheet) QuickActionSheet.NONE else sheet
            state.copy(quickActionSheet = next)
        }
    }

    fun openChannelContextMenu(channelId: String) {
        _uiState.update { it.copy(contextMenuChannelId = channelId) }
    }

    fun dismissChannelContextMenu() {
        _uiState.update { it.copy(contextMenuChannelId = null) }
    }

    fun toggleFavorite(channelId: String) {
        if (repository != null) {
            viewModelScope.launch { repository.toggleFavorite(channelId) }
        }
        _uiState.update { state ->
            val updated = state.allChannels.map { ch ->
                if (ch.id == channelId) ch.copy(isFavorite = !ch.isFavorite) else ch
            }
            val groups = computeGroups(updated)
            val visible = filterChannelsForGroup(updated, state.selectedGroupId)
            state.copy(
                allChannels = updated,
                groups = groups,
                visibleChannels = visible,
                contextMenuChannelId = null
            )
        }
    }

    fun hideChannel(channelId: String) {
        if (repository != null) {
            viewModelScope.launch { repository.hideChannel(channelId) }
        }
        _uiState.update { state ->
            val updated = state.allChannels.map { ch ->
                if (ch.id == channelId) ch.copy(isHidden = true) else ch
            }
            val groups = computeGroups(updated)
            val visible = filterChannelsForGroup(updated, state.selectedGroupId)
            val nextFocus = if (state.focusedChannelId == channelId) visible.firstOrNull()?.id else state.focusedChannelId
            state.copy(
                allChannels = updated,
                groups = groups,
                visibleChannels = visible,
                focusedChannelId = nextFocus,
                contextMenuChannelId = null
            )
        }
    }

    fun unhideAllChannels() {
        if (repository != null) {
            viewModelScope.launch { repository.unhideAllChannels() }
        }
        _uiState.update { state ->
            val updated = state.allChannels.map { it.copy(isHidden = false) }
            val groups = computeGroups(updated)
            val visible = filterChannelsForGroup(updated, state.selectedGroupId)
            state.copy(
                allChannels = updated,
                groups = groups,
                visibleChannels = visible,
                statusMessage = "All hidden channels restored"
            )
        }
        _effects.tryEmit(UiEffect.ShowToast("Restored hidden channels"))
    }

    fun cycleAspectRatio() {
        val all = AspectRatioMode.entries
        val current = playbackSnapshot.value.aspectRatioMode
        val next = all[(all.indexOf(current) + 1) % all.size]
        playbackController.setAspectRatio(next)
        _effects.tryEmit(UiEffect.ShowToast("Aspect Ratio: ${next.label}"))
    }

    fun selectAudioTrack(option: AudioTrackOption) {
        playbackController.selectAudioTrack(option)
    }

    fun selectSubtitleTrack(option: SubtitleTrackOption) {
        playbackController.selectSubtitleTrack(option)
    }

    fun cycleSleepTimer() {
        val options = SleepTimerOption.entries
        val current = _uiState.value.sleepTimer
        val next = options[(options.indexOf(current) + 1) % options.size]
        setSleepTimer(next)
    }

    fun setSleepTimer(option: SleepTimerOption) {
        sleepTimerJob?.cancel()
        _uiState.update {
            it.copy(
                sleepTimer = option,
                sleepRemainingSeconds = option.minutes * 60
            )
        }
        if (option != SleepTimerOption.OFF) {
            sleepTimerJob = viewModelScope.launch {
                while (_uiState.value.sleepRemainingSeconds > 0) {
                    delay(1_000L)
                    _uiState.update { state ->
                        val rem = (state.sleepRemainingSeconds - 1).coerceAtLeast(0)
                        if (rem == 0) {
                            playbackController.stop()
                            state.copy(
                                sleepTimer = SleepTimerOption.OFF,
                                sleepRemainingSeconds = 0,
                                liveOverlayMode = LiveOverlayMode.EPG_OVERLAY
                            )
                        } else {
                            state.copy(sleepRemainingSeconds = rem)
                        }
                    }
                }
            }
        }
    }

    fun playVodItem(item: VodItem) {
        playbackController.playVod(item.id, item.streamUrl, item.resumePositionMs)
        _uiState.update {
            it.copy(
                activeVodItem = item,
                destination = MainDestination.LIVE_TV,
                liveOverlayMode = LiveOverlayMode.HUD_VISIBLE,
                quickActionSheet = QuickActionSheet.NONE
            )
        }
        showHudTemporarily()
    }

    fun toggleVodPlayPause() {
        playbackController.togglePlayPause()
        showHudTemporarily()
    }

    fun seekVodRelative(deltaMs: Long) {
        playbackController.seekRelative(deltaMs)
        showHudTemporarily()
    }

    fun setVisualPreset(preset: VisualPreset) {
        persistSettings { it.copy(visualPreset = preset) }
    }

    fun toggleAutoCleanChannelNames() {
        persistSettings { it.copy(autoCleanChannelNames = !it.autoCleanChannelNames) }
    }

    fun setBufferSize(preset: BufferSizePreset) {
        persistSettings { it.copy(bufferSize = preset) }
    }

    fun setDecoderMode(mode: DecoderMode) {
        persistSettings { it.copy(decoderMode = mode) }
    }

    fun toggleFrameRateMatching() {
        persistSettings { it.copy(frameRateMatching = !it.frameRateMatching) }
    }

    fun cycleEpgRefreshInterval() {
        val options = listOf(6, 12, 24, 48)
        persistSettings { current ->
            val idx = options.indexOf(current.epgRefreshIntervalHours)
            current.copy(epgRefreshIntervalHours = options[(idx + 1) % options.size])
        }
    }

    private fun persistSettings(transform: (UserSettings) -> UserSettings) {
        val next = transform(_uiState.value.settings)
        _uiState.update { it.copy(settings = next) }
        playbackController.applyPlayerConfig(next.bufferSize, next.decoderMode, next.frameRateMatching)
        if (repository != null) {
            viewModelScope.launch { repository.updateSettings(next) }
        }
    }

    fun deletePlaylist(playlistId: String) {
        if (repository != null) {
            viewModelScope.launch { repository.deletePlaylist(playlistId) }
        }
        _uiState.update { state ->
            val remainingPlaylists = state.playlists.filterNot { it.id == playlistId }
            val remainingChannels = state.allChannels.filterNot { it.playlistId == playlistId }
            val remainingVod = state.vodItems.filterNot { it.playlistId == playlistId }
            if (remainingPlaylists.isEmpty()) {
                playbackController.stop()
                state.copy(
                    playlists = emptyList(),
                    allChannels = emptyList(),
                    groups = emptyList(),
                    visibleChannels = emptyList(),
                    vodItems = emptyList(),
                    previewingChannelId = null,
                    activeChannelId = null,
                    destination = MainDestination.ONBOARDING
                )
            } else {
                val groups = computeGroups(remainingChannels)
                val visible = filterChannelsForGroup(remainingChannels, state.selectedGroupId)
                state.copy(
                    playlists = remainingPlaylists,
                    allChannels = remainingChannels,
                    groups = groups,
                    visibleChannels = visible,
                    vodItems = remainingVod
                )
            }
        }
    }

    fun updateSearchQuery(query: String) {
        _uiState.update { it.copy(searchQuery = query) }
    }

    fun clearMessages() {
        _uiState.update { it.copy(statusMessage = null, errorMessage = null) }
    }

    fun handleBackPressed(nowMs: Long = System.currentTimeMillis()) {
        val state = _uiState.value

        if (state.destination == MainDestination.HOME) {
            if (lastExitPromptMs >= 0L && nowMs - lastExitPromptMs <= DOUBLE_BACK_EXIT_WINDOW_MS) {
                _effects.tryEmit(UiEffect.ExitApp)
            } else {
                lastExitPromptMs = nowMs
                _effects.tryEmit(UiEffect.ShowToast("Press Back again to exit FluxTV"))
            }
            return
        }

        if (state.destination == MainDestination.ONBOARDING) {
            if (state.playlists.isNotEmpty()) {
                _uiState.update {
                    it.copy(destination = MainDestination.LIVE_TV, liveOverlayMode = LiveOverlayMode.EPG_OVERLAY)
                }
            } else {
                _effects.tryEmit(UiEffect.ExitApp)
            }
            return
        }

        if (state.destination != MainDestination.LIVE_TV) {
            if (state.playlists.isNotEmpty()) {
                _uiState.update {
                    it.copy(
                        destination = MainDestination.LIVE_TV,
                        liveOverlayMode = LiveOverlayMode.EPG_OVERLAY,
                        activeEpgColumn = EpgColumn.RAIL,
                        selectedRailItem = RailItem.LIVE_TV
                    )
                }
                _effects.tryEmit(UiEffect.RequestEpgColumnFocus(EpgColumn.RAIL))
            } else {
                _uiState.update { it.copy(destination = MainDestination.ONBOARDING) }
            }
            return
        }

        when (state.liveOverlayMode) {
            LiveOverlayMode.QUICK_ACTIONS -> {
                if (state.quickActionSheet != QuickActionSheet.NONE) {
                    _uiState.update { it.copy(quickActionSheet = QuickActionSheet.NONE) }
                } else {
                    _uiState.update { it.copy(liveOverlayMode = LiveOverlayMode.FULLSCREEN) }
                }
            }

            LiveOverlayMode.HUD_VISIBLE,
            LiveOverlayMode.RECENT_STRIP -> {
                hudAutoHideJob?.cancel()
                _uiState.update { it.copy(liveOverlayMode = LiveOverlayMode.FULLSCREEN) }
            }

            LiveOverlayMode.FULLSCREEN -> {
                if (state.activeVodItem != null) {
                    val backTarget = if (state.activeVodItem.type == VodType.SERIES) {
                        MainDestination.SERIES
                    } else {
                        MainDestination.MOVIES
                    }
                    _uiState.update {
                        it.copy(
                            destination = backTarget,
                            activeVodItem = null
                        )
                    }
                } else {
                    openEpgOverlay(EpgColumn.GRID)
                }
            }

            LiveOverlayMode.EPG_OVERLAY -> {
                if (state.contextMenuChannelId != null) {
                    _uiState.update { it.copy(contextMenuChannelId = null) }
                    return
                }
                when (state.activeEpgColumn) {
                    EpgColumn.GRID -> {
                        _uiState.update { it.copy(activeEpgColumn = EpgColumn.GROUPS) }
                        _effects.tryEmit(UiEffect.RequestEpgColumnFocus(EpgColumn.GROUPS))
                    }
                    EpgColumn.GROUPS -> {
                        _uiState.update { it.copy(activeEpgColumn = EpgColumn.RAIL) }
                        _effects.tryEmit(UiEffect.RequestEpgColumnFocus(EpgColumn.RAIL))
                    }
                    EpgColumn.RAIL -> {
                        if (lastExitPromptMs >= 0L && nowMs - lastExitPromptMs <= DOUBLE_BACK_EXIT_WINDOW_MS) {
                            _effects.tryEmit(UiEffect.ExitApp)
                        } else {
                            lastExitPromptMs = nowMs
                            if (state.activeChannelId != null) {
                                _uiState.update { it.copy(liveOverlayMode = LiveOverlayMode.FULLSCREEN) }
                            }
                            _effects.tryEmit(UiEffect.ShowToast("Press Back again to exit FluxTV"))
                        }
                    }
                }
            }
        }
    }

    private fun computeGroups(channels: List<Channel>): List<ChannelGroup> {
        val visible = channels.filterNot { it.isHidden }
        val favCount = visible.count { it.isFavorite }
        val result = mutableListOf(
            ChannelGroup(
                id = LuminaUiState.GROUP_FAVORITES_ID,
                title = "Favorites",
                channelCount = favCount,
                isSpecial = true
            ),
            ChannelGroup(
                id = LuminaUiState.GROUP_ALL_ID,
                title = "All Channels",
                channelCount = visible.size,
                isSpecial = true
            )
        )
        val categories = visible.groupBy { it.groupTitle.ifBlank { "General" } }
            .entries
            .sortedBy { it.key }
            .map { (title, items) ->
                ChannelGroup(id = title, title = title, channelCount = items.size, isSpecial = false)
            }
        result.addAll(categories)
        return result
    }

    private fun filterChannelsForGroup(channels: List<Channel>, groupId: String): List<Channel> {
        val visible = channels.filterNot { it.isHidden }
        return when (groupId) {
            LuminaUiState.GROUP_FAVORITES_ID -> visible.filter { it.isFavorite }
            LuminaUiState.GROUP_ALL_ID -> visible
            else -> visible.filter { it.groupTitle.ifBlank { "General" } == groupId }
        }
    }

    override fun onCleared() {
        super.onCleared()
        playbackController.release()
    }

    companion object {
        const val HUD_AUTO_HIDE_MS = 4_000L
        const val DOUBLE_BACK_EXIT_WINDOW_MS = 2_000L
    }
}

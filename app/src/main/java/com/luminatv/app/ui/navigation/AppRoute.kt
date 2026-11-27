package com.luminatv.app.ui.navigation

import androidx.compose.runtime.Immutable
import com.luminatv.app.model.AspectRatioMode
import com.luminatv.app.model.Channel
import com.luminatv.app.model.ChannelGroup
import com.luminatv.app.model.EpgProgram
import com.luminatv.app.model.PlaylistSource
import com.luminatv.app.model.SleepTimerOption
import com.luminatv.app.model.UserSettings
import com.luminatv.app.model.VodItem

enum class MainDestination {
    HOME,
    ONBOARDING,
    LIVE_TV,
    MOVIES,
    SERIES,
    SEARCH,
    QR_SETUP,
    SETTINGS
}

enum class LiveOverlayMode {
    FULLSCREEN,
    HUD_VISIBLE,
    EPG_OVERLAY,
    RECENT_STRIP,
    QUICK_ACTIONS
}

enum class EpgColumn {
    RAIL,
    GROUPS,
    GRID
}

enum class RailItem(val label: String) {
    HOME("Home"),
    SEARCH("Search"),
    FAVORITES("Favorites"),
    LIVE_TV("Live TV"),
    MOVIES("Movies"),
    SERIES("Series"),
    QR_SETUP("QR Setup"),
    SETTINGS("Settings")
}

enum class QuickActionSheet {
    NONE,
    AUDIO_SUBTITLES,
    STREAM_INFO
}

@Immutable
data class LuminaUiState(
    val destination: MainDestination = MainDestination.ONBOARDING,
    val liveOverlayMode: LiveOverlayMode = LiveOverlayMode.EPG_OVERLAY,
    val activeEpgColumn: EpgColumn = EpgColumn.GRID,
    val selectedRailItem: RailItem = RailItem.LIVE_TV,
    val playlists: List<PlaylistSource> = emptyList(),
    val allChannels: List<Channel> = emptyList(),
    val groups: List<ChannelGroup> = emptyList(),
    val selectedGroupId: String = GROUP_ALL_ID,
    val visibleChannels: List<Channel> = emptyList(),
    val previewingChannelId: String? = null,
    val activeChannelId: String? = null,
    val focusedChannelId: String? = null,
    val focusedProgramId: String? = null,
    val programsByEpgId: Map<String, List<EpgProgram>> = emptyMap(),
    val recentChannelIds: List<String> = emptyList(),
    val vodItems: List<VodItem> = emptyList(),
    val activeVodItem: VodItem? = null,
    val contextMenuChannelId: String? = null,
    val quickActionSheet: QuickActionSheet = QuickActionSheet.NONE,
    val sleepTimer: SleepTimerOption = SleepTimerOption.OFF,
    val sleepRemainingSeconds: Int = 0,
    val settings: UserSettings = UserSettings(),
    val searchQuery: String = "",
    val isSyncingPlaylist: Boolean = false,
    val statusMessage: String? = null,
    val errorMessage: String? = null,
    val clockEpochMs: Long = System.currentTimeMillis()
) {
    val activeChannel: Channel?
        get() = allChannels.firstOrNull { it.id == activeChannelId }

    val previewingChannel: Channel?
        get() = allChannels.firstOrNull { it.id == previewingChannelId }

    val focusedChannel: Channel?
        get() = allChannels.firstOrNull { it.id == focusedChannelId } ?: previewingChannel ?: visibleChannels.firstOrNull()

    val aspectRatioMode: AspectRatioMode
        get() = AspectRatioMode.FIT

    companion object {
        const val GROUP_FAVORITES_ID = "__favorites__"
        const val GROUP_ALL_ID = "__all__"
    }
}

sealed interface UiEffect {
    data object ExitApp : UiEffect
    data class ShowToast(val message: String) : UiEffect
    data class RequestEpgColumnFocus(val column: EpgColumn) : UiEffect
}

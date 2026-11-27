package com.luminatv.app.model

import androidx.compose.runtime.Immutable

enum class VisualPreset(val label: String, val description: String) {
    MODERN_GLASS("Modern Glass", "Translucent dark panels over live video with generous spacing"),
    CLASSIC_GUIDE("Classic Guide", "Opaque high-contrast dark surfaces for maximum readability"),
    COMPACT_GRID("Compact Grid", "Tighter row height and denser EPG blocks to show more channels")
}

enum class AspectRatioMode(val label: String) {
    FIT("Fit"),
    FILL("Fill"),
    STRETCH_16_9("16:9"),
    ZOOM_4_3("4:3")
}

enum class DecoderMode(val label: String) {
    HARDWARE("Hardware (Default)"),
    SOFTWARE("Software Fallback")
}

enum class BufferSizePreset(val label: String, val minBufferMs: Int, val maxBufferMs: Int, val playbackMs: Int) {
    LOW_LATENCY("Low Latency (5s)", 2_500, 8_000, 1_000),
    BALANCED("Balanced (15s)", 5_000, 15_000, 1_500),
    HIGH("High (30s)", 10_000, 30_000, 2_500),
    ULTRA("Ultra (50s)", 15_000, 50_000, 3_500)
}

enum class SleepTimerOption(val label: String, val minutes: Int) {
    OFF("Off", 0),
    MIN_15("15 min", 15),
    MIN_30("30 min", 30),
    MIN_60("60 min", 60),
    MIN_90("90 min", 90)
}

enum class VodType {
    MOVIE,
    SERIES
}

enum class PlaylistType {
    DEMO,
    M3U,
    XTREAM
}

enum class QualityBadge(val label: String) {
    UHD_4K("4K"),
    HDR("HDR"),
    FHD("FHD"),
    HD("HD"),
    SD("SD"),
    FPS_60("60fps"),
    FPS_50("50fps"),
    AUDIO_5_1("5.1"),
    ATMOS("ATMOS"),
    HEVC("HEVC"),
    AV1("AV1")
}

@Immutable
data class Channel(
    val id: String,
    val playlistId: String,
    val number: Int,
    val rawName: String,
    val groupTitle: String,
    val streamUrl: String,
    val logoUrl: String = "",
    val epgChannelId: String = id,
    val isFavorite: Boolean = false,
    val isHidden: Boolean = false
)

@Immutable
data class ChannelGroup(
    val id: String,
    val title: String,
    val channelCount: Int,
    val isSpecial: Boolean = false
)

@Immutable
data class EpgProgram(
    val id: String,
    val epgChannelId: String,
    val title: String,
    val description: String,
    val startTimeEpochMs: Long,
    val endTimeEpochMs: Long,
    val category: String = ""
) {
    fun isLiveAt(nowMs: Long): Boolean = nowMs in startTimeEpochMs until endTimeEpochMs

    fun progressAt(nowMs: Long): Float {
        val duration = (endTimeEpochMs - startTimeEpochMs).coerceAtLeast(1L)
        return ((nowMs - startTimeEpochMs).toFloat() / duration.toFloat()).coerceIn(0f, 1f)
    }

    fun remainingMinutesAt(nowMs: Long): Int {
        val remMs = (endTimeEpochMs - nowMs).coerceAtLeast(0L)
        return ((remMs + 59_999L) / 60_000L).toInt()
    }
}

@Immutable
data class VodItem(
    val id: String,
    val playlistId: String,
    val title: String,
    val type: VodType,
    val genre: String,
    val year: Int,
    val rating: String,
    val durationLabel: String,
    val durationMs: Long,
    val synopsis: String,
    val posterUrl: String = "",
    val backdropUrl: String = "",
    val streamUrl: String,
    val addedEpochMs: Long = 0L,
    val resumePositionMs: Long = 0L,
    val accentColorHex: Long = 0xFF1E3A8A
) {
    val progressFraction: Float
        get() = if (durationMs <= 0L) 0f else (resumePositionMs.toFloat() / durationMs.toFloat()).coerceIn(0f, 1f)
}

@Immutable
data class PlaylistSource(
    val id: String,
    val name: String,
    val type: PlaylistType,
    val sourceUrl: String = "",
    val epgUrl: String = "",
    val serverUrl: String = "",
    val username: String = "",
    val password: String = "",
    val channelCount: Int = 0,
    val vodCount: Int = 0,
    val lastSyncedEpochMs: Long = 0L
)

@Immutable
data class UserSettings(
    val visualPreset: VisualPreset = VisualPreset.MODERN_GLASS,
    val autoCleanChannelNames: Boolean = true,
    val bufferSize: BufferSizePreset = BufferSizePreset.BALANCED,
    val decoderMode: DecoderMode = DecoderMode.HARDWARE,
    val frameRateMatching: Boolean = true,
    val epgRefreshIntervalHours: Int = 12
)

@Immutable
data class StreamInfo(
    val resolution: String = "1920x1080",
    val fps: String = "60 fps",
    val videoCodec: String = "HEVC",
    val audioCodec: String = "AAC 5.1",
    val bitrateKbps: Int = 12_400,
    val decoder: String = "Hardware",
    val isBuffering: Boolean = false,
    val errorMessage: String? = null
)

@Immutable
data class AudioTrackOption(
    val id: String,
    val groupIndex: Int,
    val trackIndex: Int,
    val label: String,
    val language: String,
    val isSelected: Boolean
)

@Immutable
data class SubtitleTrackOption(
    val id: String,
    val groupIndex: Int,
    val trackIndex: Int,
    val label: String,
    val language: String,
    val isSelected: Boolean
)

@Immutable
data class RecentChannelEntry(
    val channelId: String,
    val watchedAtEpochMs: Long
)

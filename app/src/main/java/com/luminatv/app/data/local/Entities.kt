package com.luminatv.app.data.local

import androidx.room.Entity
import androidx.room.Index
import androidx.room.PrimaryKey
import com.luminatv.app.model.BufferSizePreset
import com.luminatv.app.model.DecoderMode
import com.luminatv.app.model.PlaylistType
import com.luminatv.app.model.VisualPreset
import com.luminatv.app.model.VodType

@Entity(tableName = "playlists")
data class PlaylistEntity(
    @PrimaryKey val id: String,
    val name: String,
    val type: PlaylistType,
    val sourceUrl: String,
    val epgUrl: String,
    val serverUrl: String,
    val username: String,
    val password: String,
    val channelCount: Int,
    val vodCount: Int,
    val lastSyncedEpochMs: Long
)

@Entity(
    tableName = "channels",
    indices = [
        Index(value = ["playlistId", "groupTitle"]),
        Index(value = ["playlistId", "isFavorite"]),
        Index(value = ["epgChannelId"])
    ]
)
data class ChannelEntity(
    @PrimaryKey val id: String,
    val playlistId: String,
    val number: Int,
    val rawName: String,
    val groupTitle: String,
    val streamUrl: String,
    val logoUrl: String,
    val epgChannelId: String,
    val isFavorite: Boolean,
    val isHidden: Boolean
)

@Entity(
    tableName = "hidden_groups",
    primaryKeys = ["playlistId", "groupTitle"]
)
data class HiddenGroupEntity(
    val playlistId: String,
    val groupTitle: String
)

@Entity(
    tableName = "epg_programs",
    indices = [
        Index(value = ["epgChannelId", "startTimeEpochMs", "endTimeEpochMs"]),
        Index(value = ["endTimeEpochMs"])
    ]
)
data class EpgProgramEntity(
    @PrimaryKey val id: String,
    val epgChannelId: String,
    val title: String,
    val description: String,
    val startTimeEpochMs: Long,
    val endTimeEpochMs: Long,
    val category: String
)

@Entity(
    tableName = "vod_items",
    indices = [
        Index(value = ["playlistId", "type", "genre"])
    ]
)
data class VodItemEntity(
    @PrimaryKey val id: String,
    val playlistId: String,
    val title: String,
    val type: VodType,
    val genre: String,
    val year: Int,
    val rating: String,
    val durationLabel: String,
    val durationMs: Long,
    val synopsis: String,
    val posterUrl: String,
    val backdropUrl: String,
    val streamUrl: String,
    val addedEpochMs: Long,
    val resumePositionMs: Long,
    val accentColorHex: Long
)

@Entity(
    tableName = "watch_history",
    indices = [Index(value = ["watchedAtEpochMs"])]
)
data class WatchHistoryEntity(
    @PrimaryKey val itemId: String,
    val itemType: String, // "CHANNEL" or "VOD"
    val channelId: String?,
    val vodId: String?,
    val positionMs: Long,
    val durationMs: Long,
    val watchedAtEpochMs: Long
)

@Entity(tableName = "user_settings")
data class UserSettingsEntity(
    @PrimaryKey val id: Int = 1,
    val visualPreset: VisualPreset = VisualPreset.MODERN_GLASS,
    val autoCleanChannelNames: Boolean = true,
    val bufferSize: BufferSizePreset = BufferSizePreset.BALANCED,
    val decoderMode: DecoderMode = DecoderMode.HARDWARE,
    val frameRateMatching: Boolean = true,
    val epgRefreshIntervalHours: Int = 12
)

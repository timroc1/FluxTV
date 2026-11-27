package com.luminatv.app.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

data class GroupCountRow(
    val groupTitle: String,
    val channelCount: Int
)

@Dao
interface PlaylistDao {
    @Query("SELECT * FROM playlists ORDER BY lastSyncedEpochMs DESC")
    fun observeAll(): Flow<List<PlaylistEntity>>

    @Query("SELECT * FROM playlists")
    suspend fun getAllOnce(): List<PlaylistEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(playlist: PlaylistEntity)

    @Query("DELETE FROM playlists WHERE id = :playlistId")
    suspend fun deleteById(playlistId: String)
}

@Dao
interface ChannelDao {
    @Query("SELECT * FROM channels ORDER BY number ASC")
    fun observeAll(): Flow<List<ChannelEntity>>

    @Query("SELECT * FROM channels WHERE isHidden = 0 AND groupTitle = :groupTitle ORDER BY number ASC")
    suspend fun getByGroupOnce(groupTitle: String): List<ChannelEntity>

    @Query("SELECT groupTitle, COUNT(*) AS channelCount FROM channels WHERE isHidden = 0 GROUP BY groupTitle ORDER BY groupTitle ASC")
    fun observeGroupCounts(): Flow<List<GroupCountRow>>

    @Query("SELECT * FROM channels WHERE isHidden = 0 AND rawName LIKE '%' || :query || '%' ORDER BY number ASC LIMIT :limit")
    suspend fun searchByName(query: String, limit: Int = 50): List<ChannelEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(channels: List<ChannelEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    fun insertAllSync(channels: List<ChannelEntity>)

    @Query("UPDATE channels SET isFavorite = NOT isFavorite WHERE id = :channelId")
    suspend fun toggleFavorite(channelId: String)

    @Query("UPDATE channels SET isHidden = 1 WHERE id = :channelId")
    suspend fun hideChannel(channelId: String)

    @Query("UPDATE channels SET isHidden = 0")
    suspend fun unhideAll()

    @Query("DELETE FROM channels WHERE playlistId = :playlistId")
    suspend fun deleteByPlaylist(playlistId: String)
}

@Dao
interface HiddenGroupDao {
    @Query("SELECT * FROM hidden_groups")
    fun observeAll(): Flow<List<HiddenGroupEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun hideGroup(entity: HiddenGroupEntity)

    @Query("DELETE FROM hidden_groups")
    suspend fun unhideAll()

    @Query("DELETE FROM hidden_groups WHERE playlistId = :playlistId")
    suspend fun deleteByPlaylist(playlistId: String)
}

@Dao
interface EpgDao {
    @Query(
        "SELECT * FROM epg_programs " +
            "WHERE endTimeEpochMs > :windowStartMs AND startTimeEpochMs < :windowEndMs " +
            "ORDER BY startTimeEpochMs ASC"
    )
    fun observeWindow(windowStartMs: Long, windowEndMs: Long): Flow<List<EpgProgramEntity>>

    @Query(
        "SELECT * FROM epg_programs " +
            "WHERE epgChannelId IN (:channelIds) AND endTimeEpochMs > :windowStartMs AND startTimeEpochMs < :windowEndMs " +
            "ORDER BY startTimeEpochMs ASC"
    )
    suspend fun getForChannelsInWindow(
        channelIds: List<String>,
        windowStartMs: Long,
        windowEndMs: Long
    ): List<EpgProgramEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertBatch(programs: List<EpgProgramEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    fun insertBatchSync(programs: List<EpgProgramEntity>)

    @Query("DELETE FROM epg_programs WHERE endTimeEpochMs < :cutoffMs")
    suspend fun pruneOlderThan(cutoffMs: Long)
}

@Dao
interface VodDao {
    @Query("SELECT * FROM vod_items ORDER BY addedEpochMs DESC")
    fun observeAll(): Flow<List<VodItemEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(items: List<VodItemEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    fun insertAllSync(items: List<VodItemEntity>)

    @Query("UPDATE vod_items SET resumePositionMs = :positionMs WHERE id = :vodId")
    suspend fun updateResumePosition(vodId: String, positionMs: Long)

    @Query("DELETE FROM vod_items WHERE playlistId = :playlistId")
    suspend fun deleteByPlaylist(playlistId: String)
}

@Dao
interface WatchHistoryDao {
    @Query("SELECT channelId FROM watch_history WHERE itemType = 'CHANNEL' AND channelId IS NOT NULL ORDER BY watchedAtEpochMs DESC LIMIT :limit")
    fun observeRecentChannelIds(limit: Int = 15): Flow<List<String>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entry: WatchHistoryEntity)
}

@Dao
interface SettingsDao {
    @Query("SELECT * FROM user_settings WHERE id = 1")
    fun observe(): Flow<UserSettingsEntity?>

    @Query("SELECT * FROM user_settings WHERE id = 1")
    suspend fun getOnce(): UserSettingsEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(settings: UserSettingsEntity)
}

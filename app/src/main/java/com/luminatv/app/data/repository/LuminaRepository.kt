package com.luminatv.app.data.repository

import com.luminatv.app.data.local.ChannelDao
import com.luminatv.app.data.local.LuminaDatabase
import com.luminatv.app.data.local.WatchHistoryEntity
import com.luminatv.app.data.local.toDomain
import com.luminatv.app.data.local.toEntity
import com.luminatv.app.data.mock.DemoPlaylistProvider
import com.luminatv.app.data.parser.M3uParser
import com.luminatv.app.data.parser.XmltvParser
import com.luminatv.app.data.parser.XtreamApi
import com.luminatv.app.data.parser.XtreamUrlBuilder
import com.luminatv.app.model.Channel
import com.luminatv.app.model.EpgProgram
import com.luminatv.app.model.PlaylistSource
import com.luminatv.app.model.PlaylistType
import com.luminatv.app.model.UserSettings
import com.luminatv.app.model.VodItem
import com.luminatv.app.model.VodType
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.util.concurrent.TimeUnit

interface LuminaDataRepository {
    fun observePlaylists(): Flow<List<PlaylistSource>>
    fun observeChannels(): Flow<List<Channel>>
    fun observeProgramsWindow(windowStartMs: Long, windowEndMs: Long): Flow<List<EpgProgram>>
    fun observeVodItems(): Flow<List<VodItem>>
    fun observeRecentChannelIds(): Flow<List<String>>
    fun observeSettings(): Flow<UserSettings>

    suspend fun getPlaylistsOnce(): List<PlaylistSource>
    suspend fun loadDemoPlaylist(nowMs: Long = System.currentTimeMillis()): PlaylistSource
    suspend fun importM3uPlaylist(name: String, m3uUrl: String, epgUrl: String = ""): PlaylistSource
    suspend fun importXtreamPlaylist(
        name: String,
        serverUrl: String,
        username: String,
        password: String
    ): PlaylistSource
    suspend fun refreshAllEpg(nowMs: Long = System.currentTimeMillis()): Int

    suspend fun toggleFavorite(channelId: String)
    suspend fun hideChannel(channelId: String)
    suspend fun unhideAllChannels()
    suspend fun recordChannelWatched(channelId: String, nowMs: Long = System.currentTimeMillis())
    suspend fun updateVodProgress(vodId: String, positionMs: Long, durationMs: Long, nowMs: Long = System.currentTimeMillis())
    suspend fun updateSettings(settings: UserSettings)
    suspend fun deletePlaylist(playlistId: String)
}

class RoomLuminaRepository(
    private val database: LuminaDatabase
) : LuminaDataRepository {

    private val playlistDao = database.playlistDao()
    private val channelDao: ChannelDao = database.channelDao()
    private val epgDao = database.epgDao()
    private val vodDao = database.vodDao()
    private val watchHistoryDao = database.watchHistoryDao()
    private val settingsDao = database.settingsDao()

    private val json = Json {
        ignoreUnknownKeys = true
        isLenient = true
        coerceInputValues = true
    }

    private val okHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(45, TimeUnit.SECONDS)
        .followRedirects(true)
        .followSslRedirects(true)
        .build()

    override fun observePlaylists(): Flow<List<PlaylistSource>> =
        playlistDao.observeAll().map { list -> list.map { it.toDomain() } }

    override fun observeChannels(): Flow<List<Channel>> =
        channelDao.observeAll().map { list -> list.map { it.toDomain() } }

    override fun observeProgramsWindow(windowStartMs: Long, windowEndMs: Long): Flow<List<EpgProgram>> =
        epgDao.observeWindow(windowStartMs, windowEndMs).map { list -> list.map { it.toDomain() } }

    override fun observeVodItems(): Flow<List<VodItem>> =
        vodDao.observeAll().map { list -> list.map { it.toDomain() } }

    override fun observeRecentChannelIds(): Flow<List<String>> =
        watchHistoryDao.observeRecentChannelIds(15)

    override fun observeSettings(): Flow<UserSettings> =
        settingsDao.observe().map { it?.toDomain() ?: UserSettings() }

    override suspend fun getPlaylistsOnce(): List<PlaylistSource> = withContext(Dispatchers.IO) {
        playlistDao.getAllOnce().map { it.toDomain() }
    }

    override suspend fun loadDemoPlaylist(nowMs: Long): PlaylistSource = withContext(Dispatchers.IO) {
        val bundle = DemoPlaylistProvider.buildDemoBundle(nowMs)
        database.runInTransaction {
            channelDao.deleteByPlaylistSyncPlaceholder()
        }
        playlistDao.upsert(bundle.playlist.toEntity())
        channelDao.insertAll(bundle.channels.map { it.toEntity() })
        vodDao.insertAll(bundle.vodItems.map { it.toEntity() })
        epgDao.insertBatch(bundle.programs.map { it.toEntity() })
        bundle.playlist
    }

    override suspend fun importM3uPlaylist(name: String, m3uUrl: String, epgUrl: String): PlaylistSource =
        withContext(Dispatchers.IO) {
            val cleanUrl = m3uUrl.trim()
            require(cleanUrl.isNotBlank()) { "Playlist URL cannot be blank." }
            val playlistId = "m3u_${System.currentTimeMillis()}"
            val request = Request.Builder().url(cleanUrl).build()

            var channelCount = 0
            var vodCount = 0
            var parsedEpgUrl = epgUrl.trim()

            okHttpClient.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    error("Failed to download M3U playlist (HTTP ${response.code}).")
                }
                val bodyStream = response.body.byteStream()
                val result = M3uParser.parse(
                    inputStream = bodyStream,
                    playlistId = playlistId,
                    chunkSize = 1_000,
                    onChannelChunk = { chunk ->
                        channelCount += chunk.size
                        database.runInTransaction {
                            channelDao.insertAllSync(chunk.map { it.toEntity() })
                        }
                    },
                    onVodChunk = { chunk ->
                        vodCount += chunk.size
                        database.runInTransaction {
                            vodDao.insertAllSync(chunk.map { it.toEntity() })
                        }
                    }
                )
                if (parsedEpgUrl.isBlank() && result.epgUrl.isNotBlank()) {
                    parsedEpgUrl = result.epgUrl
                }
            }

            val source = PlaylistSource(
                id = playlistId,
                name = name.trim().ifEmpty { "M3U Playlist" },
                type = PlaylistType.M3U,
                sourceUrl = cleanUrl,
                epgUrl = parsedEpgUrl,
                channelCount = channelCount,
                vodCount = vodCount,
                lastSyncedEpochMs = System.currentTimeMillis()
            )
            playlistDao.upsert(source.toEntity())

            if (parsedEpgUrl.isNotBlank()) {
                runCatching { syncXmltvFromUrl(parsedEpgUrl) }
            }
            source
        }

    override suspend fun importXtreamPlaylist(
        name: String,
        serverUrl: String,
        username: String,
        password: String
    ): PlaylistSource = withContext(Dispatchers.IO) {
        val baseUrl = XtreamUrlBuilder.normalizeBaseUrl(serverUrl)
        require(baseUrl.isNotBlank() && username.isNotBlank() && password.isNotBlank()) {
            "Server URL, username, and password are required."
        }

        val retrofit = Retrofit.Builder()
            .baseUrl(baseUrl)
            .client(okHttpClient)
            .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
            .build()
        val api = retrofit.create(XtreamApi::class.java)

        val auth = api.authenticate(username, password)
        val userStatus = auth.userInfo?.status.orEmpty()
        if (auth.userInfo != null && auth.userInfo.auth == "0") {
            error("Xtream authentication failed (status: $userStatus).")
        }

        val liveCategories = runCatching { api.getLiveCategories(username, password) }
            .getOrDefault(emptyList())
            .associateBy({ it.categoryId }, { it.categoryName })
        val liveStreams = api.getLiveStreams(username, password)

        val vodCategories = runCatching { api.getVodCategories(username, password) }
            .getOrDefault(emptyList())
            .associateBy({ it.categoryId }, { it.categoryName })
        val vodStreams = runCatching { api.getVodStreams(username, password) }.getOrDefault(emptyList())

        val seriesCategories = runCatching { api.getSeriesCategories(username, password) }
            .getOrDefault(emptyList())
            .associateBy({ it.categoryId }, { it.categoryName })
        val seriesList = runCatching { api.getSeries(username, password) }.getOrDefault(emptyList())

        val playlistId = "xt_${System.currentTimeMillis()}"
        val nowMs = System.currentTimeMillis()

        val channels = liveStreams.mapIndexed { idx, dto ->
            val group = liveCategories[dto.categoryId]?.ifBlank { "General" } ?: "General"
            val chId = "${playlistId}_ch_${dto.streamId.ifBlank { idx.toString() }}"
            Channel(
                id = chId,
                playlistId = playlistId,
                number = dto.num.toIntOrNull() ?: (idx + 1),
                rawName = dto.name.ifBlank { "Channel ${idx + 1}" },
                groupTitle = group,
                streamUrl = XtreamUrlBuilder.liveStreamUrl(baseUrl, username, password, dto.streamId),
                logoUrl = dto.streamIcon,
                epgChannelId = dto.epgChannelId.ifBlank { chId }
            )
        }

        val movies = vodStreams.mapIndexed { idx, dto ->
            val genre = vodCategories[dto.categoryId]?.ifBlank { "Movies" } ?: "Movies"
            VodItem(
                id = "${playlistId}_mov_${dto.streamId.ifBlank { idx.toString() }}",
                playlistId = playlistId,
                title = dto.name.ifBlank { "Movie ${idx + 1}" },
                type = VodType.MOVIE,
                genre = genre,
                year = 2025,
                rating = dto.rating.ifBlank { "7.5" },
                durationLabel = "Movie",
                durationMs = 5_400_000L,
                synopsis = "Xtream VOD movie ($genre).",
                posterUrl = dto.streamIcon,
                streamUrl = XtreamUrlBuilder.vodStreamUrl(
                    baseUrl,
                    username,
                    password,
                    dto.streamId,
                    dto.containerExtension
                ),
                addedEpochMs = (dto.added.toLongOrNull()?.times(1000L)) ?: nowMs
            )
        }

        val series = seriesList.mapIndexed { idx, dto ->
            val genre = dto.genre.ifBlank {
                seriesCategories[dto.categoryId]?.ifBlank { "Series" } ?: "Series"
            }
            VodItem(
                id = "${playlistId}_ser_${dto.seriesId.ifBlank { idx.toString() }}",
                playlistId = playlistId,
                title = dto.name.ifBlank { "Series ${idx + 1}" },
                type = VodType.SERIES,
                genre = genre,
                year = dto.releaseDate.take(4).toIntOrNull() ?: 2025,
                rating = dto.rating.ifBlank { "8.0" },
                durationLabel = "Series",
                durationMs = 3_000_000L,
                synopsis = dto.plot.ifBlank { "Xtream series ($genre)." },
                posterUrl = dto.cover,
                streamUrl = XtreamUrlBuilder.liveStreamUrl(baseUrl, username, password, dto.seriesId, "m3u8"),
                addedEpochMs = (dto.lastModified.toLongOrNull()?.times(1000L)) ?: nowMs
            )
        }

        val allVod = movies + series
        database.runInTransaction {
            channels.chunked(1_000).forEach { chunk ->
                channelDao.insertAllSync(chunk.map { it.toEntity() })
            }
            allVod.chunked(1_000).forEach { chunk ->
                vodDao.insertAllSync(chunk.map { it.toEntity() })
            }
        }

        val xmltvUrl = XtreamUrlBuilder.xmltvUrl(baseUrl, username, password)
        val source = PlaylistSource(
            id = playlistId,
            name = name.trim().ifEmpty { "Xtream IPTV" },
            type = PlaylistType.XTREAM,
            serverUrl = baseUrl,
            username = username.trim(),
            password = password,
            epgUrl = xmltvUrl,
            channelCount = channels.size,
            vodCount = allVod.size,
            lastSyncedEpochMs = nowMs
        )
        playlistDao.upsert(source.toEntity())
        runCatching { syncXmltvFromUrl(xmltvUrl) }
        source
    }

    override suspend fun refreshAllEpg(nowMs: Long): Int = withContext(Dispatchers.IO) {
        val playlists = playlistDao.getAllOnce()
        var total = 0
        epgDao.pruneOlderThan(nowMs - 6 * 3_600_000L)
        playlists.forEach { playlist ->
            if (playlist.type == PlaylistType.DEMO) {
                val demo = DemoPlaylistProvider.buildDemoBundle(nowMs)
                epgDao.insertBatch(demo.programs.map { it.toEntity() })
                total += demo.programs.size
            } else if (playlist.epgUrl.isNotBlank()) {
                total += runCatching { syncXmltvFromUrl(playlist.epgUrl) }.getOrDefault(0)
            }
        }
        total
    }

    private fun syncXmltvFromUrl(epgUrl: String): Int {
        val request = Request.Builder().url(epgUrl).build()
        return okHttpClient.newCall(request).execute().use { response ->
            if (!response.isSuccessful) return 0
            XmltvParser.parse(response.body.byteStream(), batchSize = 1_000) { batch ->
                database.runInTransaction {
                    epgDao.insertBatchSync(batch.map { it.toEntity() })
                }
            }
        }
    }

    override suspend fun toggleFavorite(channelId: String) = withContext(Dispatchers.IO) {
        channelDao.toggleFavorite(channelId)
    }

    override suspend fun hideChannel(channelId: String) = withContext(Dispatchers.IO) {
        channelDao.hideChannel(channelId)
    }

    override suspend fun unhideAllChannels() = withContext(Dispatchers.IO) {
        channelDao.unhideAll()
    }

    override suspend fun recordChannelWatched(channelId: String, nowMs: Long) = withContext(Dispatchers.IO) {
        watchHistoryDao.upsert(
            WatchHistoryEntity(
                itemId = "ch_$channelId",
                itemType = "CHANNEL",
                channelId = channelId,
                vodId = null,
                positionMs = 0L,
                durationMs = 0L,
                watchedAtEpochMs = nowMs
            )
        )
    }

    override suspend fun updateVodProgress(vodId: String, positionMs: Long, durationMs: Long, nowMs: Long) =
        withContext(Dispatchers.IO) {
            vodDao.updateResumePosition(vodId, positionMs)
            watchHistoryDao.upsert(
                WatchHistoryEntity(
                    itemId = "vod_$vodId",
                    itemType = "VOD",
                    channelId = null,
                    vodId = vodId,
                    positionMs = positionMs,
                    durationMs = durationMs,
                    watchedAtEpochMs = nowMs
                )
            )
        }

    override suspend fun updateSettings(settings: UserSettings) = withContext(Dispatchers.IO) {
        settingsDao.upsert(settings.toEntity())
    }

    override suspend fun deletePlaylist(playlistId: String) = withContext(Dispatchers.IO) {
        channelDao.deleteByPlaylist(playlistId)
        vodDao.deleteByPlaylist(playlistId)
        playlistDao.deleteById(playlistId)
    }

    private fun ChannelDao.deleteByPlaylistSyncPlaceholder() {
        // Demo upsert replaces cleanly via OnConflictStrategy.REPLACE
    }
}

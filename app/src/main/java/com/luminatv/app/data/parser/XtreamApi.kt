package com.luminatv.app.data.parser

import kotlinx.serialization.KSerializer
import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.descriptors.PrimitiveKind
import kotlinx.serialization.descriptors.PrimitiveSerialDescriptor
import kotlinx.serialization.descriptors.SerialDescriptor
import kotlinx.serialization.encoding.Decoder
import kotlinx.serialization.encoding.Encoder
import kotlinx.serialization.json.JsonDecoder
import kotlinx.serialization.json.JsonPrimitive
import retrofit2.http.GET
import retrofit2.http.Query

object FlexibleStringSerializer : KSerializer<String> {
    override val descriptor: SerialDescriptor =
        PrimitiveSerialDescriptor("FlexibleString", PrimitiveKind.STRING)

    override fun deserialize(decoder: Decoder): String {
        val jsonDecoder = decoder as? JsonDecoder ?: return decoder.decodeString()
        val element = jsonDecoder.decodeJsonElement()
        return if (element is JsonPrimitive) {
            if (element.isString) element.content else element.content
        } else {
            ""
        }
    }

    override fun serialize(encoder: Encoder, value: String) {
        encoder.encodeString(value)
    }
}

@Serializable
data class XtreamAuthResponse(
    @SerialName("user_info") val userInfo: XtreamUserInfo? = null
)

@Serializable
data class XtreamUserInfo(
    val username: String = "",
    val status: String = "",
    @Serializable(with = FlexibleStringSerializer::class)
    val auth: String = ""
)

@Serializable
data class XtreamCategoryDto(
    @SerialName("category_id")
    @Serializable(with = FlexibleStringSerializer::class)
    val categoryId: String = "",
    @SerialName("category_name") val categoryName: String = ""
)

@Serializable
data class XtreamLiveStreamDto(
    @Serializable(with = FlexibleStringSerializer::class)
    val num: String = "",
    val name: String = "",
    @SerialName("stream_id")
    @Serializable(with = FlexibleStringSerializer::class)
    val streamId: String = "",
    @SerialName("stream_icon") val streamIcon: String = "",
    @SerialName("epg_channel_id") val epgChannelId: String = "",
    @SerialName("category_id")
    @Serializable(with = FlexibleStringSerializer::class)
    val categoryId: String = ""
)

@Serializable
data class XtreamVodStreamDto(
    @SerialName("stream_id")
    @Serializable(with = FlexibleStringSerializer::class)
    val streamId: String = "",
    val name: String = "",
    @SerialName("stream_icon") val streamIcon: String = "",
    @Serializable(with = FlexibleStringSerializer::class)
    val rating: String = "",
    @Serializable(with = FlexibleStringSerializer::class)
    val added: String = "",
    @SerialName("category_id")
    @Serializable(with = FlexibleStringSerializer::class)
    val categoryId: String = "",
    @SerialName("container_extension") val containerExtension: String = "mp4"
)

@Serializable
data class XtreamSeriesDto(
    @SerialName("series_id")
    @Serializable(with = FlexibleStringSerializer::class)
    val seriesId: String = "",
    val name: String = "",
    val cover: String = "",
    val plot: String = "",
    val genre: String = "",
    val releaseDate: String = "",
    @Serializable(with = FlexibleStringSerializer::class)
    val rating: String = "",
    @SerialName("last_modified")
    @Serializable(with = FlexibleStringSerializer::class)
    val lastModified: String = "",
    @SerialName("category_id")
    @Serializable(with = FlexibleStringSerializer::class)
    val categoryId: String = ""
)

interface XtreamApi {
    @GET("player_api.php")
    suspend fun authenticate(
        @Query("username") username: String,
        @Query("password") password: String
    ): XtreamAuthResponse

    @GET("player_api.php")
    suspend fun getLiveCategories(
        @Query("username") username: String,
        @Query("password") password: String,
        @Query("action") action: String = "get_live_categories"
    ): List<XtreamCategoryDto>

    @GET("player_api.php")
    suspend fun getLiveStreams(
        @Query("username") username: String,
        @Query("password") password: String,
        @Query("action") action: String = "get_live_streams"
    ): List<XtreamLiveStreamDto>

    @GET("player_api.php")
    suspend fun getVodCategories(
        @Query("username") username: String,
        @Query("password") password: String,
        @Query("action") action: String = "get_vod_categories"
    ): List<XtreamCategoryDto>

    @GET("player_api.php")
    suspend fun getVodStreams(
        @Query("username") username: String,
        @Query("password") password: String,
        @Query("action") action: String = "get_vod_streams"
    ): List<XtreamVodStreamDto>

    @GET("player_api.php")
    suspend fun getSeriesCategories(
        @Query("username") username: String,
        @Query("password") password: String,
        @Query("action") action: String = "get_series_categories"
    ): List<XtreamCategoryDto>

    @GET("player_api.php")
    suspend fun getSeries(
        @Query("username") username: String,
        @Query("password") password: String,
        @Query("action") action: String = "get_series"
    ): List<XtreamSeriesDto>
}

object XtreamUrlBuilder {

    fun normalizeBaseUrl(serverUrl: String): String {
        val trimmed = serverUrl.trim().trimEnd('/')
        if (trimmed.isEmpty()) return ""
        return if (trimmed.startsWith("http://", ignoreCase = true) ||
            trimmed.startsWith("https://", ignoreCase = true)
        ) {
            "$trimmed/"
        } else {
            "http://$trimmed/"
        }
    }

    fun liveStreamUrl(
        serverUrl: String,
        username: String,
        password: String,
        streamId: String,
        extension: String = "m3u8"
    ): String {
        val base = normalizeBaseUrl(serverUrl)
        return "${base}live/$username/$password/$streamId.$extension"
    }

    fun vodStreamUrl(
        serverUrl: String,
        username: String,
        password: String,
        streamId: String,
        extension: String = "mp4"
    ): String {
        val base = normalizeBaseUrl(serverUrl)
        val ext = extension.ifBlank { "mp4" }
        return "${base}movie/$username/$password/$streamId.$ext"
    }

    fun xmltvUrl(serverUrl: String, username: String, password: String): String {
        val base = normalizeBaseUrl(serverUrl)
        return "${base}xmltv.php?username=$username&password=$password"
    }
}

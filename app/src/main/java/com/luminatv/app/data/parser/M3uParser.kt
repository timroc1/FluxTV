package com.luminatv.app.data.parser

import com.luminatv.app.model.Channel
import com.luminatv.app.model.VodItem
import com.luminatv.app.model.VodType
import java.io.BufferedReader
import java.io.InputStream
import java.io.InputStreamReader
import java.util.Locale

data class M3uParseResult(
    val epgUrl: String,
    val channels: List<Channel>,
    val vodItems: List<VodItem>
)

object M3uParser {

    private val attrRegex = Regex("""([A-Za-z0-9_-]+)\s*=\s*"([^"]*)"""")
    private val singleQuotedAttrRegex = Regex("""([A-Za-z0-9_-]+)\s*=\s*'([^']*)'""")

    fun parse(
        inputStream: InputStream,
        playlistId: String,
        chunkSize: Int = 1_000,
        onChannelChunk: ((List<Channel>) -> Unit)? = null,
        onVodChunk: ((List<VodItem>) -> Unit)? = null
    ): M3uParseResult {
        var detectedEpgUrl = ""
        val allChannels = mutableListOf<Channel>()
        val allVod = mutableListOf<VodItem>()
        val channelChunk = ArrayList<Channel>(chunkSize)
        val vodChunk = ArrayList<VodItem>(chunkSize)

        var pendingName = ""
        var pendingTvgId = ""
        var pendingLogo = ""
        var pendingGroup = "General"
        var pendingChNo: Int? = null
        var hasPendingExtInf = false
        var channelCounter = 1

        BufferedReader(InputStreamReader(inputStream, Charsets.UTF_8), 32 * 1024).use { reader ->
            var rawLine = reader.readLine()
            while (rawLine != null) {
                val line = rawLine.trim().removePrefix("\uFEFF")
                if (line.isNotEmpty()) {
                    when {
                        line.startsWith("#EXTM3U", ignoreCase = true) -> {
                            val attrs = parseAttributes(line)
                            detectedEpgUrl = attrs["url-tvg"]
                                ?: attrs["x-tvg-url"]
                                ?: attrs["tvg-url"]
                                ?: detectedEpgUrl
                        }

                        line.startsWith("#EXTINF:", ignoreCase = true) -> {
                            val attrs = parseAttributes(line)
                            val titlePart = extractExtInfTitle(line)
                            pendingName = titlePart.ifBlank { attrs["tvg-name"].orEmpty() }.ifBlank { "Channel $channelCounter" }
                            pendingTvgId = attrs["tvg-id"].orEmpty()
                            pendingLogo = attrs["tvg-logo"].orEmpty()
                            pendingGroup = attrs["group-title"].orEmpty().ifBlank { "General" }
                            pendingChNo = attrs["tvg-chno"]?.toIntOrNull()
                            hasPendingExtInf = true
                        }

                        line.startsWith("#EXTGRP:", ignoreCase = true) -> {
                            val grp = line.substringAfter(':').trim()
                            if (grp.isNotEmpty()) {
                                pendingGroup = grp
                            }
                        }

                        !line.startsWith("#") -> {
                            val streamUrl = line
                            val name = if (hasPendingExtInf) pendingName else "Channel $channelCounter"
                            val number = pendingChNo ?: channelCounter
                            val group = pendingGroup.ifBlank { "General" }

                            if (isVodStreamUrl(streamUrl)) {
                                val vodType = if (streamUrl.contains("/series/", ignoreCase = true) ||
                                    group.contains("series", ignoreCase = true)
                                ) VodType.SERIES else VodType.MOVIE

                                val vod = VodItem(
                                    id = "${playlistId}_vod_${allVod.size + vodChunk.size + 1}",
                                    playlistId = playlistId,
                                    title = name,
                                    type = vodType,
                                    genre = group,
                                    year = 2025,
                                    rating = "7.8",
                                    durationLabel = if (vodType == VodType.SERIES) "Series" else "Movie",
                                    durationMs = 5_400_000L,
                                    synopsis = "Imported from M3U playlist ($group).",
                                    posterUrl = pendingLogo,
                                    streamUrl = streamUrl,
                                    addedEpochMs = System.currentTimeMillis()
                                )
                                if (onVodChunk != null) {
                                    vodChunk.add(vod)
                                    if (vodChunk.size >= chunkSize) {
                                        onVodChunk(vodChunk.toList())
                                        vodChunk.clear()
                                    }
                                } else {
                                    allVod.add(vod)
                                }
                            } else {
                                val id = "${playlistId}_ch_${channelCounter}"
                                val channel = Channel(
                                    id = id,
                                    playlistId = playlistId,
                                    number = number,
                                    rawName = name,
                                    groupTitle = group,
                                    streamUrl = streamUrl,
                                    logoUrl = pendingLogo,
                                    epgChannelId = pendingTvgId.ifBlank { id }
                                )
                                if (onChannelChunk != null) {
                                    channelChunk.add(channel)
                                    if (channelChunk.size >= chunkSize) {
                                        onChannelChunk(channelChunk.toList())
                                        channelChunk.clear()
                                    }
                                } else {
                                    allChannels.add(channel)
                                }
                                channelCounter++
                            }

                            hasPendingExtInf = false
                            pendingName = ""
                            pendingTvgId = ""
                            pendingLogo = ""
                            pendingGroup = "General"
                            pendingChNo = null
                        }
                    }
                }
                rawLine = reader.readLine()
            }
        }

        if (onChannelChunk != null && channelChunk.isNotEmpty()) {
            onChannelChunk(channelChunk.toList())
            channelChunk.clear()
        }
        if (onVodChunk != null && vodChunk.isNotEmpty()) {
            onVodChunk(vodChunk.toList())
            vodChunk.clear()
        }

        return M3uParseResult(
            epgUrl = detectedEpgUrl.trim(),
            channels = allChannels,
            vodItems = allVod
        )
    }

    private fun parseAttributes(line: String): Map<String, String> {
        val map = HashMap<String, String>(8)
        attrRegex.findAll(line).forEach { m ->
            map[m.groupValues[1].lowercase(Locale.US)] = m.groupValues[2].trim()
        }
        singleQuotedAttrRegex.findAll(line).forEach { m ->
            val key = m.groupValues[1].lowercase(Locale.US)
            if (!map.containsKey(key)) {
                map[key] = m.groupValues[2].trim()
            }
        }
        return map
    }

    private fun extractExtInfTitle(line: String): String {
        // Ignore commas inside quoted attributes before locating display title separator
        var inDoubleQuotes = false
        var inSingleQuotes = false
        var splitIdx = -1
        for (i in line.indices) {
            when (line[i]) {
                '"' -> if (!inSingleQuotes) inDoubleQuotes = !inDoubleQuotes
                '\'' -> if (!inDoubleQuotes) inSingleQuotes = !inSingleQuotes
                ',' -> if (!inDoubleQuotes && !inSingleQuotes) splitIdx = i
            }
        }
        return if (splitIdx >= 0 && splitIdx + 1 < line.length) {
            line.substring(splitIdx + 1).trim()
        } else {
            ""
        }
    }

    internal fun isVodStreamUrl(url: String): Boolean {
        val lower = url.lowercase(Locale.US)
        val path = lower.substringBefore('?')
        return path.contains("/movie/") ||
            path.contains("/series/") ||
            path.endsWith(".mp4") ||
            path.endsWith(".mkv") ||
            path.endsWith(".avi") ||
            path.endsWith(".mov")
    }
}

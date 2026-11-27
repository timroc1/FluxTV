package com.luminatv.app.data.parser

import com.luminatv.app.model.VodType
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream

class M3uParserTest {

    @Test
    fun parsesAttributesExtGrpAndDistinguishesLiveVsVod() {
        val sample = """
            #EXTM3U url-tvg="https://epg.example.com/guide.xml.gz"
            #EXTINF:-1 tvg-id="espn.us" tvg-name="ESPN 4K" tvg-logo="https://img/espn.png" tvg-chno="101" group-title="Sports",US| VIP: ESPN 4K UHD 60fps
            https://cdn.example.com/live/espn.m3u8
            #EXTINF:-1 tvg-id="skynews.uk",UK| Sky News HD
            #EXTGRP:News
            https://cdn.example.com/live/skynews.ts
            #EXTINF:-1 tvg-logo="https://img/poster.jpg" group-title="Sci-Fi Movies",Tears of Steel
            https://cdn.example.com/movie/user/pass/901.mp4
            #EXTINF:-1 group-title="Series",Neon Protocol S01E01
            https://cdn.example.com/series/user/pass/902.mkv
        """.trimIndent()

        val result = M3uParser.parse(
            inputStream = ByteArrayInputStream(sample.toByteArray(Charsets.UTF_8)),
            playlistId = "pl_1"
        )

        assertEquals("https://epg.example.com/guide.xml.gz", result.epgUrl)
        assertEquals(2, result.channels.size)
        assertEquals(2, result.vodItems.size)

        val ch1 = result.channels[0]
        assertEquals(101, ch1.number)
        assertEquals("espn.us", ch1.epgChannelId)
        assertEquals("Sports", ch1.groupTitle)
        assertEquals("US| VIP: ESPN 4K UHD 60fps", ch1.rawName)

        val ch2 = result.channels[1]
        assertEquals("News", ch2.groupTitle)

        assertEquals(VodType.MOVIE, result.vodItems[0].type)
        assertEquals(VodType.SERIES, result.vodItems[1].type)
    }

    @Test
    fun parsesTenThousandChannelsInChunksEfficiently() {
        val sb = StringBuilder(1_200_000)
        sb.appendLine("#EXTM3U")
        for (i in 1..10_000) {
            sb.append("#EXTINF:-1 tvg-id=\"ch_$i\" group-title=\"Group ${i % 25}\",Channel $i FHD\n")
            sb.append("http://stream.example.com/live/$i.ts\n")
        }

        var chunkedCount = 0
        var chunkInvocations = 0
        val startMs = System.currentTimeMillis()
        M3uParser.parse(
            inputStream = ByteArrayInputStream(sb.toString().toByteArray(Charsets.UTF_8)),
            playlistId = "stress",
            chunkSize = 1_000,
            onChannelChunk = { chunk ->
                chunkInvocations++
                chunkedCount += chunk.size
            }
        )
        val elapsedMs = System.currentTimeMillis() - startMs

        assertEquals(10_000, chunkedCount)
        assertEquals(10, chunkInvocations)
        assertTrue("10k M3U parse took ${elapsedMs}ms", elapsedMs < 3_000L)
    }
}

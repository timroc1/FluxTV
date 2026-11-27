package com.luminatv.app.data.parser

import org.junit.Assert.assertEquals
import org.junit.Test

class XtreamUrlBuilderTest {

    @Test
    fun normalizesServerUrlsAndBuildsLiveVodXmltvUrls() {
        assertEquals("http://tv.example.com:8080/", XtreamUrlBuilder.normalizeBaseUrl("tv.example.com:8080///"))
        assertEquals("https://tv.example.com/", XtreamUrlBuilder.normalizeBaseUrl("https://tv.example.com/"))

        assertEquals(
            "http://tv.example.com:8080/live/alice/secret/4521.m3u8",
            XtreamUrlBuilder.liveStreamUrl("tv.example.com:8080", "alice", "secret", "4521")
        )
        assertEquals(
            "https://tv.example.com/movie/alice/secret/998.mkv",
            XtreamUrlBuilder.vodStreamUrl("https://tv.example.com/", "alice", "secret", "998", "mkv")
        )
        assertEquals(
            "https://tv.example.com/xmltv.php?username=alice&password=secret",
            XtreamUrlBuilder.xmltvUrl("https://tv.example.com", "alice", "secret")
        )
    }
}

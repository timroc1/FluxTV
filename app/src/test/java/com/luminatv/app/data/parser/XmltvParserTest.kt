package com.luminatv.app.data.parser

import com.luminatv.app.model.EpgProgram
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.util.zip.GZIPOutputStream

class XmltvParserTest {

    private val sampleXml = """
        <?xml version="1.0" encoding="UTF-8"?>
        <tv>
          <programme start="20261126180000 +0000" stop="20261126190000 +0000" channel="espn.us">
            <title>Live Matchday</title>
            <desc>Championship coverage in 4K.</desc>
            <category>Sports</category>
          </programme>
          <programme start="20261126140000 -0500" stop="20261126153000 -0500" channel="skynews.uk">
            <title>World Tonight</title>
            <desc>Global headlines.</desc>
            <category>News</category>
          </programme>
        </tv>
    """.trimIndent()

    @Test
    fun parsesPlainXmltvProgrammesAndTimezonesAccurately() {
        val collected = mutableListOf<EpgProgram>()
        val total = XmltvParser.parse(ByteArrayInputStream(sampleXml.toByteArray(Charsets.UTF_8))) { batch ->
            collected.addAll(batch)
        }

        assertEquals(2, total)
        assertEquals(2, collected.size)
        assertEquals("espn.us", collected[0].epgChannelId)
        assertEquals("Live Matchday", collected[0].title)
        assertEquals("Sports", collected[0].category)

        // 2026-11-26 14:00:00 -0500 == 2026-11-26 19:00:00 UTC == stop of first programme
        assertEquals(collected[0].endTimeEpochMs, collected[1].startTimeEpochMs)
    }

    @Test
    fun autoDetectsAndParsesGzippedXmltvStream() {
        val baos = ByteArrayOutputStream()
        GZIPOutputStream(baos).use { it.write(sampleXml.toByteArray(Charsets.UTF_8)) }

        val collected = mutableListOf<EpgProgram>()
        val total = XmltvParser.parse(ByteArrayInputStream(baos.toByteArray())) { batch ->
            collected.addAll(batch)
        }

        assertEquals(2, total)
        assertEquals("World Tonight", collected[1].title)
    }
}

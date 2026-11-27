package com.luminatv.app.player

import androidx.compose.ui.layout.ContentScale
import androidx.media3.common.MimeTypes
import com.luminatv.app.model.AspectRatioMode
import com.luminatv.app.model.BufferSizePreset
import com.luminatv.app.model.DecoderMode
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class StreamTelemetryMapperTest {

    @Test
    fun infersHlsAndDashMimeTypesAndLeavesTsNullForExtractorAutoDetect() {
        assertEquals(MimeTypes.APPLICATION_M3U8, StreamTelemetryMapper.inferMimeType("https://cdn.example.com/live/stream.m3u8?token=abc"))
        assertEquals(MimeTypes.APPLICATION_MPD, StreamTelemetryMapper.inferMimeType("https://cdn.example.com/live/manifest.mpd"))
        assertNull(StreamTelemetryMapper.inferMimeType("http://iptv.example:8080/live/user/pass/10234.ts"))
        assertNull(StreamTelemetryMapper.inferMimeType("https://cdn.example.com/vod/movie.mp4"))
    }

    @Test
    fun mapsVideoAndAudioCodecsToCleanLabels() {
        assertEquals("HEVC", StreamTelemetryMapper.mapVideoCodecLabel("video/hevc", "hvc1.1.6.L120"))
        assertEquals("AV1", StreamTelemetryMapper.mapVideoCodecLabel("video/av01", null))
        assertEquals("H.264", StreamTelemetryMapper.mapVideoCodecLabel("video/avc", null))
        assertEquals("AAC 5.1", StreamTelemetryMapper.mapAudioLabel("audio/mp4a-latm", 6))
        assertEquals("E-AC3 Stereo", StreamTelemetryMapper.mapAudioLabel("audio/eac3", 2))
    }

    @Test
    fun mapsAspectRatioAndBufferPresetsCleanly() {
        assertEquals(ContentScale.Fit, StreamTelemetryMapper.mapAspectRatioToContentScale(AspectRatioMode.FIT))
        assertEquals(ContentScale.Crop, StreamTelemetryMapper.mapAspectRatioToContentScale(AspectRatioMode.FILL))
        assertEquals(ContentScale.FillBounds, StreamTelemetryMapper.mapAspectRatioToContentScale(AspectRatioMode.STRETCH_16_9))
        assertEquals("Software", StreamTelemetryMapper.decoderLabel(DecoderMode.SOFTWARE))
        assertEquals(Triple(5_000, 15_000, 1_500), StreamTelemetryMapper.buildBufferDurations(BufferSizePreset.BALANCED))
    }
}

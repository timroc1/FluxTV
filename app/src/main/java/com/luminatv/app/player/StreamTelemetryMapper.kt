package com.luminatv.app.player

import androidx.compose.ui.layout.ContentScale
import androidx.media3.common.MimeTypes
import com.luminatv.app.model.AspectRatioMode
import com.luminatv.app.model.BufferSizePreset
import com.luminatv.app.model.DecoderMode
import java.util.Locale

object StreamTelemetryMapper {

    fun mapAspectRatioToContentScale(mode: AspectRatioMode): ContentScale = when (mode) {
        AspectRatioMode.FIT -> ContentScale.Fit
        AspectRatioMode.FILL -> ContentScale.Crop
        AspectRatioMode.STRETCH_16_9 -> ContentScale.FillBounds
        AspectRatioMode.ZOOM_4_3 -> ContentScale.Crop
    }

    fun inferMimeType(streamUrl: String): String? {
        val lower = streamUrl.lowercase(Locale.US)
        val pathOnly = lower.substringBefore('?')
        return when {
            pathOnly.endsWith(".m3u8") || lower.contains(".m3u8?") -> MimeTypes.APPLICATION_M3U8
            pathOnly.endsWith(".mpd") || lower.contains(".mpd?") -> MimeTypes.APPLICATION_MPD
            else -> null
        }
    }

    fun mapVideoCodecLabel(sampleMimeType: String?, codecs: String? = null): String {
        val mime = (sampleMimeType ?: "").lowercase(Locale.US)
        val codecStr = (codecs ?: "").lowercase(Locale.US)
        return when {
            mime.contains("hevc") || mime.contains("h265") || codecStr.startsWith("hev1") || codecStr.startsWith("hvc1") -> "HEVC"
            mime.contains("av01") || codecStr.startsWith("av01") -> "AV1"
            mime.contains("avc") || mime.contains("h264") || codecStr.startsWith("avc1") -> "H.264"
            mime.contains("vp9") -> "VP9"
            mime.contains("mpeg2") -> "MPEG-2"
            mime.isNotBlank() -> mime.substringAfter('/').uppercase(Locale.US)
            else -> "Adaptive"
        }
    }

    fun mapAudioLabel(sampleMimeType: String?, channelCount: Int): String {
        val mime = (sampleMimeType ?: "").lowercase(Locale.US)
        val codec = when {
            mime.contains("eac3") -> "E-AC3"
            mime.contains("ac3") -> "AC3"
            mime.contains("mp4a") || mime.contains("aac") -> "AAC"
            mime.contains("opus") -> "Opus"
            mime.contains("mpeg") -> "MP3"
            mime.isNotBlank() -> mime.substringAfter('/').uppercase(Locale.US)
            else -> "Audio"
        }
        val layout = when {
            channelCount >= 8 -> "7.1"
            channelCount >= 6 -> "5.1"
            channelCount == 2 -> "Stereo"
            channelCount == 1 -> "Mono"
            else -> ""
        }
        return if (layout.isNotEmpty()) "$codec $layout" else codec
    }

    fun formatFps(frameRate: Float): String {
        if (frameRate <= 0f) return "Auto"
        val rounded = kotlin.math.round(frameRate).toInt()
        return if (kotlin.math.abs(frameRate - rounded) < 0.1f) {
            "$rounded fps"
        } else {
            String.format(Locale.US, "%.2f fps", frameRate)
        }
    }

    fun formatResolution(width: Int, height: Int): String {
        return if (width > 0 && height > 0) "${width}x${height}" else "Adaptive"
    }

    fun decoderLabel(mode: DecoderMode): String =
        if (mode == DecoderMode.HARDWARE) "Hardware" else "Software"

    fun buildBufferDurations(preset: BufferSizePreset): Triple<Int, Int, Int> =
        Triple(preset.minBufferMs, preset.maxBufferMs, preset.playbackMs)
}

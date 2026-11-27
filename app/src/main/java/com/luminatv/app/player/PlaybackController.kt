package com.luminatv.app.player

import com.luminatv.app.model.AspectRatioMode
import com.luminatv.app.model.AudioTrackOption
import com.luminatv.app.model.BufferSizePreset
import com.luminatv.app.model.DecoderMode
import com.luminatv.app.model.StreamInfo
import com.luminatv.app.model.SubtitleTrackOption
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

data class PlaybackSnapshot(
    val loadedStreamId: String? = null,
    val loadedStreamUrl: String? = null,
    val isVod: Boolean = false,
    val isPlaying: Boolean = false,
    val isBuffering: Boolean = false,
    val positionMs: Long = 0L,
    val durationMs: Long = 0L,
    val aspectRatioMode: AspectRatioMode = AspectRatioMode.FIT,
    val streamInfo: StreamInfo = StreamInfo(),
    val audioTracks: List<AudioTrackOption> = defaultMockAudioTracks(),
    val subtitleTracks: List<SubtitleTrackOption> = defaultMockSubtitleTracks(),
    val errorMessage: String? = null
)

fun defaultMockAudioTracks(): List<AudioTrackOption> = listOf(
    AudioTrackOption(id = "aud_0", groupIndex = 0, trackIndex = 0, label = "English (AAC 5.1)", language = "en", isSelected = true),
    AudioTrackOption(id = "aud_1", groupIndex = 1, trackIndex = 0, label = "Original Stereo (AAC 2.0)", language = "und", isSelected = false)
)

fun defaultMockSubtitleTracks(): List<SubtitleTrackOption> = listOf(
    SubtitleTrackOption(id = "sub_off", groupIndex = -1, trackIndex = -1, label = "Off", language = "", isSelected = true),
    SubtitleTrackOption(id = "sub_en", groupIndex = 2, trackIndex = 0, label = "English (CC)", language = "en", isSelected = false)
)

interface PlaybackController {
    val snapshot: StateFlow<PlaybackSnapshot>
    val prepareCount: Int

    fun playLive(channelId: String, streamUrl: String)
    fun playVod(vodId: String, streamUrl: String, startPositionMs: Long)
    fun togglePlayPause()
    fun seekRelative(deltaMs: Long)
    fun retry()
    fun stop()
    fun setAspectRatio(mode: AspectRatioMode)
    fun selectAudioTrack(option: AudioTrackOption)
    fun selectSubtitleTrack(option: SubtitleTrackOption)
    fun applyPlayerConfig(bufferSize: BufferSizePreset, decoderMode: DecoderMode, frameRateMatching: Boolean)
    fun release()
}

/**
 * Lightweight Phase 1 controller used for UI testing and JVM unit tests.
 * Replaced in Phase 2 by Media3PlaybackController backed by ExoPlayer.
 */
class PreviewPlaybackController : PlaybackController {
    private val _snapshot = MutableStateFlow(PlaybackSnapshot())
    override val snapshot: StateFlow<PlaybackSnapshot> = _snapshot.asStateFlow()

    override var prepareCount: Int = 0
        private set

    override fun playLive(channelId: String, streamUrl: String) {
        if (_snapshot.value.loadedStreamId == channelId && _snapshot.value.loadedStreamUrl == streamUrl) {
            // Preserve seamless playback without reload when expanding Mini-Preview -> Full-Screen
            return
        }
        prepareCount++
        _snapshot.update {
            it.copy(
                loadedStreamId = channelId,
                loadedStreamUrl = streamUrl,
                isVod = false,
                isPlaying = true,
                isBuffering = false,
                positionMs = 0L,
                durationMs = 0L,
                errorMessage = null
            )
        }
    }

    override fun playVod(vodId: String, streamUrl: String, startPositionMs: Long) {
        if (_snapshot.value.loadedStreamId == vodId && _snapshot.value.loadedStreamUrl == streamUrl) {
            return
        }
        prepareCount++
        _snapshot.update {
            it.copy(
                loadedStreamId = vodId,
                loadedStreamUrl = streamUrl,
                isVod = true,
                isPlaying = true,
                isBuffering = false,
                positionMs = startPositionMs,
                durationMs = 5_400_000L,
                errorMessage = null
            )
        }
    }

    override fun togglePlayPause() {
        _snapshot.update { it.copy(isPlaying = !it.isPlaying) }
    }

    override fun seekRelative(deltaMs: Long) {
        _snapshot.update { current ->
            if (!current.isVod) return@update current
            val max = current.durationMs.coerceAtLeast(1L)
            current.copy(positionMs = (current.positionMs + deltaMs).coerceIn(0L, max))
        }
    }

    override fun retry() {
        prepareCount++
        _snapshot.update { it.copy(isPlaying = true, errorMessage = null) }
    }

    override fun stop() {
        _snapshot.update { it.copy(loadedStreamId = null, loadedStreamUrl = null, isPlaying = false) }
    }

    override fun setAspectRatio(mode: AspectRatioMode) {
        _snapshot.update { it.copy(aspectRatioMode = mode) }
    }

    override fun selectAudioTrack(option: AudioTrackOption) {
        _snapshot.update { current ->
            current.copy(
                audioTracks = current.audioTracks.map { it.copy(isSelected = it.id == option.id) }
            )
        }
    }

    override fun selectSubtitleTrack(option: SubtitleTrackOption) {
        _snapshot.update { current ->
            current.copy(
                subtitleTracks = current.subtitleTracks.map { it.copy(isSelected = it.id == option.id) }
            )
        }
    }

    override fun applyPlayerConfig(bufferSize: BufferSizePreset, decoderMode: DecoderMode, frameRateMatching: Boolean) {
        _snapshot.update { current ->
            current.copy(
                streamInfo = current.streamInfo.copy(
                    decoder = if (decoderMode == DecoderMode.HARDWARE) "Hardware" else "Software"
                )
            )
        }
    }

    override fun release() = Unit
}

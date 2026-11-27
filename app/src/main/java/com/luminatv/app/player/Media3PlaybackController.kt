package com.luminatv.app.player

import android.content.Context
import android.os.Handler
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.mediacodec.MediaCodecInfo
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.extractor.DefaultExtractorsFactory
import com.luminatv.app.model.AspectRatioMode
import com.luminatv.app.model.AudioTrackOption
import com.luminatv.app.model.BufferSizePreset
import com.luminatv.app.model.DecoderMode
import com.luminatv.app.model.StreamInfo
import com.luminatv.app.model.SubtitleTrackOption
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

@OptIn(UnstableApi::class)
class Media3PlaybackController(
    context: Context,
    private val onVodProgressUpdate: ((vodId: String, positionMs: Long, durationMs: Long) -> Unit)? = null
) : PlaybackController {

    private val appContext = context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)

    private val _snapshot = MutableStateFlow(PlaybackSnapshot())
    override val snapshot: StateFlow<PlaybackSnapshot> = _snapshot.asStateFlow()

    private val _playerState = MutableStateFlow<Player?>(null)
    val playerState: StateFlow<Player?> = _playerState.asStateFlow()

    override var prepareCount: Int = 0
        private set

    private var currentBufferPreset: BufferSizePreset = BufferSizePreset.BALANCED
    private var currentDecoderMode: DecoderMode = DecoderMode.HARDWARE
    private var currentFrameRateMatching: Boolean = true
    private var wasPlayingBeforeStop: Boolean = false

    private var exoPlayer: ExoPlayer? = null
    private var vodPollerJob: Job? = null

    private val playerListener = object : Player.Listener {
        override fun onVideoSizeChanged(videoSize: VideoSize) {
            _snapshot.update { current ->
                current.copy(
                    streamInfo = current.streamInfo.copy(
                        resolution = StreamTelemetryMapper.formatResolution(videoSize.width, videoSize.height)
                    )
                )
            }
        }

        override fun onPlaybackStateChanged(playbackState: Int) {
            val isBuffering = playbackState == Player.STATE_BUFFERING
            val player = exoPlayer
            _snapshot.update { current ->
                current.copy(
                    isBuffering = isBuffering,
                    durationMs = if (current.isVod && player != null && player.duration != C.TIME_UNSET) {
                        player.duration
                    } else current.durationMs,
                    streamInfo = current.streamInfo.copy(isBuffering = isBuffering)
                )
            }
        }

        override fun onIsPlayingChanged(isPlaying: Boolean) {
            _snapshot.update { it.copy(isPlaying = isPlaying) }
        }

        override fun onTracksChanged(tracks: Tracks) {
            parseTracksIntoSnapshot(tracks)
        }

        override fun onPlayerError(error: PlaybackException) {
            val msg = error.cause?.localizedMessage ?: error.localizedMessage ?: "Stream playback error"
            _snapshot.update { current ->
                current.copy(
                    isPlaying = false,
                    isBuffering = false,
                    errorMessage = msg,
                    streamInfo = current.streamInfo.copy(isBuffering = false, errorMessage = msg)
                )
            }
        }
    }

    private fun ensurePlayer(): ExoPlayer {
        val existing = exoPlayer
        if (existing != null) return existing

        val httpFactory = DefaultHttpDataSource.Factory()
            .setUserAgent("LuminaTV/1.0 (Android TV; Media3)")
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(12_000)
            .setReadTimeoutMs(12_000)

        val extractorsFactory = DefaultExtractorsFactory()
            .setConstantBitrateSeekingEnabled(true)

        val mediaSourceFactory = DefaultMediaSourceFactory(appContext, extractorsFactory)
            .setDataSourceFactory(httpFactory)

        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(
                currentBufferPreset.minBufferMs,
                currentBufferPreset.maxBufferMs,
                currentBufferPreset.playbackMs,
                (currentBufferPreset.playbackMs * 2).coerceAtMost(currentBufferPreset.minBufferMs)
            )
            .build()

        val renderersFactory = DefaultRenderersFactory(appContext)
            .setEnableDecoderFallback(true)
            .apply {
                if (currentDecoderMode == DecoderMode.SOFTWARE) {
                    setMediaCodecSelector(SoftwarePreferredCodecSelector)
                }
            }

        val player = ExoPlayer.Builder(appContext, renderersFactory)
            .setMediaSourceFactory(mediaSourceFactory)
            .setLoadControl(loadControl)
            .setLooper(Looper.getMainLooper())
            .build()
            .apply {
                videoChangeFrameRateStrategy = if (currentFrameRateMatching) {
                    C.VIDEO_CHANGE_FRAME_RATE_STRATEGY_ONLY_IF_SEAMLESS
                } else {
                    C.VIDEO_CHANGE_FRAME_RATE_STRATEGY_OFF
                }
                addListener(playerListener)
                playWhenReady = true
            }

        exoPlayer = player
        _playerState.value = player
        return player
    }

    override fun playLive(channelId: String, streamUrl: String) {
        val current = _snapshot.value
        val existing = exoPlayer
        if (current.loadedStreamId == channelId &&
            current.loadedStreamUrl == streamUrl &&
            existing != null &&
            existing.playbackState != Player.STATE_IDLE &&
            current.errorMessage == null
        ) {
            // Preserve seamless playback when expanding Mini-Preview -> Full-Screen
            return
        }
        startPlayback(streamId = channelId, streamUrl = streamUrl, isVod = false, startPositionMs = 0L)
    }

    override fun playVod(vodId: String, streamUrl: String, startPositionMs: Long) {
        val current = _snapshot.value
        val existing = exoPlayer
        if (current.loadedStreamId == vodId &&
            current.loadedStreamUrl == streamUrl &&
            existing != null &&
            existing.playbackState != Player.STATE_IDLE &&
            current.errorMessage == null
        ) {
            return
        }
        startPlayback(streamId = vodId, streamUrl = streamUrl, isVod = true, startPositionMs = startPositionMs)
    }

    private fun startPlayback(
        streamId: String,
        streamUrl: String,
        isVod: Boolean,
        startPositionMs: Long
    ) {
        prepareCount++
        val player = ensurePlayer()
        val mediaItemBuilder = MediaItem.Builder()
            .setMediaId(streamId)
            .setUri(streamUrl)
        StreamTelemetryMapper.inferMimeType(streamUrl)?.let { mime ->
            mediaItemBuilder.setMimeType(mime)
        }

        _snapshot.update {
            it.copy(
                loadedStreamId = streamId,
                loadedStreamUrl = streamUrl,
                isVod = isVod,
                isBuffering = true,
                positionMs = startPositionMs,
                durationMs = 0L,
                errorMessage = null,
                streamInfo = StreamInfo(
                    resolution = "Buffering...",
                    fps = "Auto",
                    videoCodec = "Auto",
                    audioCodec = "Auto",
                    bitrateKbps = 0,
                    decoder = StreamTelemetryMapper.decoderLabel(currentDecoderMode),
                    isBuffering = true,
                    errorMessage = null
                )
            )
        }

        player.setMediaItem(mediaItemBuilder.build(), startPositionMs.coerceAtLeast(0L))
        player.prepare()
        player.playWhenReady = true

        restartVodPollerIfNeeded(isVod, streamId)
    }

    private fun restartVodPollerIfNeeded(isVod: Boolean, streamId: String) {
        vodPollerJob?.cancel()
        if (!isVod) return
        vodPollerJob = scope.launch {
            while (true) {
                delay(1_000L)
                val player = exoPlayer ?: continue
                val pos = player.currentPosition.coerceAtLeast(0L)
                val dur = player.duration.takeIf { it != C.TIME_UNSET } ?: 0L
                _snapshot.update { it.copy(positionMs = pos, durationMs = dur) }
                if (pos > 0L) {
                    onVodProgressUpdate?.invoke(streamId, pos, dur)
                }
            }
        }
    }

    override fun togglePlayPause() {
        val player = exoPlayer ?: return
        if (player.isPlaying) {
            player.pause()
        } else {
            player.play()
        }
    }

    override fun seekRelative(deltaMs: Long) {
        val player = exoPlayer ?: return
        if (!_snapshot.value.isVod) return
        val dur = player.duration.takeIf { it != C.TIME_UNSET } ?: Long.MAX_VALUE
        val target = (player.currentPosition + deltaMs).coerceIn(0L, dur)
        player.seekTo(target)
        _snapshot.update { it.copy(positionMs = target) }
    }

    override fun retry() {
        val snap = _snapshot.value
        val id = snap.loadedStreamId ?: return
        val url = snap.loadedStreamUrl ?: return
        startPlayback(id, url, snap.isVod, snap.positionMs)
    }

    override fun stop() {
        vodPollerJob?.cancel()
        exoPlayer?.stop()
        exoPlayer?.clearMediaItems()
        _snapshot.update {
            it.copy(
                loadedStreamId = null,
                loadedStreamUrl = null,
                isPlaying = false,
                isBuffering = false,
                errorMessage = null
            )
        }
    }

    override fun setAspectRatio(mode: AspectRatioMode) {
        _snapshot.update { it.copy(aspectRatioMode = mode) }
    }

    override fun selectAudioTrack(option: AudioTrackOption) {
        val player = exoPlayer ?: return
        val groups = player.currentTracks.groups
        val group = groups.getOrNull(option.groupIndex) ?: return
        player.trackSelectionParameters = player.trackSelectionParameters
            .buildUpon()
            .setTrackTypeDisabled(C.TRACK_TYPE_AUDIO, false)
            .setOverrideForType(TrackSelectionOverride(group.mediaTrackGroup, option.trackIndex))
            .build()
    }

    override fun selectSubtitleTrack(option: SubtitleTrackOption) {
        val player = exoPlayer ?: return
        val builder = player.trackSelectionParameters.buildUpon()
        if (option.groupIndex < 0) {
            builder
                .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
                .clearOverridesOfType(C.TRACK_TYPE_TEXT)
        } else {
            val group = player.currentTracks.groups.getOrNull(option.groupIndex) ?: return
            builder
                .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
                .setOverrideForType(TrackSelectionOverride(group.mediaTrackGroup, option.trackIndex))
        }
        player.trackSelectionParameters = builder.build()
    }

    override fun applyPlayerConfig(
        bufferSize: BufferSizePreset,
        decoderMode: DecoderMode,
        frameRateMatching: Boolean
    ) {
        val needsRebuild = currentBufferPreset != bufferSize || currentDecoderMode != decoderMode
        currentBufferPreset = bufferSize
        currentDecoderMode = decoderMode
        currentFrameRateMatching = frameRateMatching

        val existing = exoPlayer
        if (!needsRebuild) {
            existing?.videoChangeFrameRateStrategy = if (frameRateMatching) {
                C.VIDEO_CHANGE_FRAME_RATE_STRATEGY_ONLY_IF_SEAMLESS
            } else {
                C.VIDEO_CHANGE_FRAME_RATE_STRATEGY_OFF
            }
            return
        }

        val snap = _snapshot.value
        val resumeId = snap.loadedStreamId
        val resumeUrl = snap.loadedStreamUrl
        val resumeVod = snap.isVod
        val resumePos = existing?.currentPosition?.coerceAtLeast(0L) ?: snap.positionMs

        if (existing != null) {
            existing.removeListener(playerListener)
            existing.release()
            exoPlayer = null
            _playerState.value = null
        }

        if (resumeId != null && resumeUrl != null) {
            startPlayback(resumeId, resumeUrl, resumeVod, if (resumeVod) resumePos else 0L)
        }
    }

    fun onLifecycleStart() {
        val player = exoPlayer ?: return
        if (wasPlayingBeforeStop) {
            player.playWhenReady = true
            player.play()
        }
    }

    fun onLifecycleStop() {
        val player = exoPlayer ?: return
        wasPlayingBeforeStop = player.isPlaying || player.playWhenReady
        player.pause()
    }

    override fun release() {
        vodPollerJob?.cancel()
        exoPlayer?.removeListener(playerListener)
        exoPlayer?.release()
        exoPlayer = null
        _playerState.value = null
        scope.cancel()
    }

    private fun parseTracksIntoSnapshot(tracks: Tracks) {
        var videoFormatWidth = 0
        var videoFormatHeight = 0
        var videoFps = 0f
        var videoCodec = "Adaptive"
        var videoBitrate = 0
        var audioCodec = "Stereo"

        val audioOptions = mutableListOf<AudioTrackOption>()
        val subtitleOptions = mutableListOf<SubtitleTrackOption>()
        var anyTextSelected = false

        tracks.groups.forEachIndexed { groupIdx, group ->
            when (group.type) {
                C.TRACK_TYPE_VIDEO -> {
                    for (t in 0 until group.length) {
                        if (group.isTrackSelected(t)) {
                            val fmt = group.getTrackFormat(t)
                            videoFormatWidth = fmt.width
                            videoFormatHeight = fmt.height
                            videoFps = fmt.frameRate
                            videoCodec = StreamTelemetryMapper.mapVideoCodecLabel(fmt.sampleMimeType, fmt.codecs)
                            if (fmt.bitrate > 0) videoBitrate = fmt.bitrate / 1000
                        }
                    }
                }

                C.TRACK_TYPE_AUDIO -> {
                    for (t in 0 until group.length) {
                        if (!group.isTrackSupported(t)) continue
                        val fmt = group.getTrackFormat(t)
                        val selected = group.isTrackSelected(t)
                        val lang = fmt.language?.uppercase()?.takeIf { it.isNotBlank() } ?: "Track ${audioOptions.size + 1}"
                        val label = "$lang (${StreamTelemetryMapper.mapAudioLabel(fmt.sampleMimeType, fmt.channelCount)})"
                        if (selected) {
                            audioCodec = StreamTelemetryMapper.mapAudioLabel(fmt.sampleMimeType, fmt.channelCount)
                            if (fmt.bitrate > 0) videoBitrate += fmt.bitrate / 1000
                        }
                        audioOptions += AudioTrackOption(
                            id = "aud_${groupIdx}_$t",
                            groupIndex = groupIdx,
                            trackIndex = t,
                            label = label,
                            language = fmt.language.orEmpty(),
                            isSelected = selected
                        )
                    }
                }

                C.TRACK_TYPE_TEXT -> {
                    for (t in 0 until group.length) {
                        if (!group.isTrackSupported(t)) continue
                        val fmt = group.getTrackFormat(t)
                        val selected = group.isTrackSelected(t)
                        if (selected) anyTextSelected = true
                        val label = fmt.label?.takeIf { it.isNotBlank() }
                            ?: fmt.language?.uppercase()?.takeIf { it.isNotBlank() }
                            ?: "Subtitle ${subtitleOptions.size + 1}"
                        subtitleOptions += SubtitleTrackOption(
                            id = "sub_${groupIdx}_$t",
                            groupIndex = groupIdx,
                            trackIndex = t,
                            label = label,
                            language = fmt.language.orEmpty(),
                            isSelected = selected
                        )
                    }
                }
            }
        }

        val finalSubtitles = listOf(
            SubtitleTrackOption(
                id = "sub_off",
                groupIndex = -1,
                trackIndex = -1,
                label = "Off",
                language = "",
                isSelected = !anyTextSelected
            )
        ) + subtitleOptions

        _snapshot.update { current ->
            current.copy(
                audioTracks = audioOptions.ifEmpty { current.audioTracks },
                subtitleTracks = finalSubtitles,
                streamInfo = current.streamInfo.copy(
                    resolution = if (videoFormatWidth > 0 && videoFormatHeight > 0) {
                        StreamTelemetryMapper.formatResolution(videoFormatWidth, videoFormatHeight)
                    } else current.streamInfo.resolution,
                    fps = if (videoFps > 0f) StreamTelemetryMapper.formatFps(videoFps) else current.streamInfo.fps,
                    videoCodec = videoCodec,
                    audioCodec = audioCodec,
                    bitrateKbps = videoBitrate,
                    decoder = StreamTelemetryMapper.decoderLabel(currentDecoderMode)
                )
            )
        }
    }

    private object SoftwarePreferredCodecSelector : MediaCodecSelector {
        override fun getDecoderInfos(
            mimeType: String,
            requiresSecureDecoder: Boolean,
            requiresTunnelingDecoder: Boolean
        ): MutableList<MediaCodecInfo> {
            val all = MediaCodecSelector.DEFAULT.getDecoderInfos(
                mimeType,
                requiresSecureDecoder,
                requiresTunnelingDecoder
            )
            val sorted = all.sortedBy { info ->
                val isSw = info.softwareOnly ||
                    info.name.startsWith("c2.android.", ignoreCase = true) ||
                    info.name.startsWith("OMX.google.", ignoreCase = true)
                if (isSw) 0 else 1
            }
            return sorted.toMutableList()
        }
    }
}

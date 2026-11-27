package com.luminatv.app.data.local

import com.luminatv.app.model.Channel
import com.luminatv.app.model.EpgProgram
import com.luminatv.app.model.PlaylistSource
import com.luminatv.app.model.UserSettings
import com.luminatv.app.model.VodItem

fun PlaylistEntity.toDomain(): PlaylistSource = PlaylistSource(
    id = id,
    name = name,
    type = type,
    sourceUrl = sourceUrl,
    epgUrl = epgUrl,
    serverUrl = serverUrl,
    username = username,
    password = password,
    channelCount = channelCount,
    vodCount = vodCount,
    lastSyncedEpochMs = lastSyncedEpochMs
)

fun PlaylistSource.toEntity(): PlaylistEntity = PlaylistEntity(
    id = id,
    name = name,
    type = type,
    sourceUrl = sourceUrl,
    epgUrl = epgUrl,
    serverUrl = serverUrl,
    username = username,
    password = password,
    channelCount = channelCount,
    vodCount = vodCount,
    lastSyncedEpochMs = lastSyncedEpochMs
)

fun ChannelEntity.toDomain(): Channel = Channel(
    id = id,
    playlistId = playlistId,
    number = number,
    rawName = rawName,
    groupTitle = groupTitle,
    streamUrl = streamUrl,
    logoUrl = logoUrl,
    epgChannelId = epgChannelId,
    isFavorite = isFavorite,
    isHidden = isHidden
)

fun Channel.toEntity(): ChannelEntity = ChannelEntity(
    id = id,
    playlistId = playlistId,
    number = number,
    rawName = rawName,
    groupTitle = groupTitle,
    streamUrl = streamUrl,
    logoUrl = logoUrl,
    epgChannelId = epgChannelId,
    isFavorite = isFavorite,
    isHidden = isHidden
)

fun EpgProgramEntity.toDomain(): EpgProgram = EpgProgram(
    id = id,
    epgChannelId = epgChannelId,
    title = title,
    description = description,
    startTimeEpochMs = startTimeEpochMs,
    endTimeEpochMs = endTimeEpochMs,
    category = category
)

fun EpgProgram.toEntity(): EpgProgramEntity = EpgProgramEntity(
    id = id,
    epgChannelId = epgChannelId,
    title = title,
    description = description,
    startTimeEpochMs = startTimeEpochMs,
    endTimeEpochMs = endTimeEpochMs,
    category = category
)

fun VodItemEntity.toDomain(): VodItem = VodItem(
    id = id,
    playlistId = playlistId,
    title = title,
    type = type,
    genre = genre,
    year = year,
    rating = rating,
    durationLabel = durationLabel,
    durationMs = durationMs,
    synopsis = synopsis,
    posterUrl = posterUrl,
    backdropUrl = backdropUrl,
    streamUrl = streamUrl,
    addedEpochMs = addedEpochMs,
    resumePositionMs = resumePositionMs,
    accentColorHex = accentColorHex
)

fun VodItem.toEntity(): VodItemEntity = VodItemEntity(
    id = id,
    playlistId = playlistId,
    title = title,
    type = type,
    genre = genre,
    year = year,
    rating = rating,
    durationLabel = durationLabel,
    durationMs = durationMs,
    synopsis = synopsis,
    posterUrl = posterUrl,
    backdropUrl = backdropUrl,
    streamUrl = streamUrl,
    addedEpochMs = addedEpochMs,
    resumePositionMs = resumePositionMs,
    accentColorHex = accentColorHex
)

fun UserSettingsEntity.toDomain(): UserSettings = UserSettings(
    visualPreset = visualPreset,
    autoCleanChannelNames = autoCleanChannelNames,
    bufferSize = bufferSize,
    decoderMode = decoderMode,
    frameRateMatching = frameRateMatching,
    epgRefreshIntervalHours = epgRefreshIntervalHours
)

fun UserSettings.toEntity(): UserSettingsEntity = UserSettingsEntity(
    id = 1,
    visualPreset = visualPreset,
    autoCleanChannelNames = autoCleanChannelNames,
    bufferSize = bufferSize,
    decoderMode = decoderMode,
    frameRateMatching = frameRateMatching,
    epgRefreshIntervalHours = epgRefreshIntervalHours
)

package com.luminatv.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Star
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Icon
import androidx.tv.material3.Text
import coil3.compose.AsyncImage
import com.luminatv.app.model.VodItem
import com.luminatv.app.model.VodType
import com.luminatv.app.ui.components.CollapsibleLeftRail
import com.luminatv.app.ui.components.LiveProgressBar
import com.luminatv.app.ui.components.LuminaFocusSurface
import com.luminatv.app.ui.navigation.RailItem
import com.luminatv.app.ui.theme.LuminaColors
import com.luminatv.app.ui.theme.LocalLuminaTokens

private data class VodRail(
    val title: String,
    val items: List<VodItem>
)

@Composable
fun VodHubScreen(
    vodType: VodType,
    allVodItems: List<VodItem>,
    selectedRailItem: RailItem,
    onSelectRailItem: (RailItem) -> Unit,
    onPlayVod: (VodItem) -> Unit
) {
    val tokens = LocalLuminaTokens.current
    val railFocusRequester = remember { FocusRequester() }
    val firstPosterFocusRequester = remember { FocusRequester() }

    val filtered = remember(allVodItems, vodType) {
        allVodItems.filter { it.type == vodType }
    }

    val rails = remember(filtered) {
        if (filtered.isEmpty()) emptyList()
        else buildList {
            val continueItems = filtered.filter { it.resumePositionMs > 0L }
            if (continueItems.isNotEmpty()) {
                add(VodRail("Continue Watching", continueItems))
            }
            add(VodRail("Recently Added", filtered.sortedByDescending { it.addedEpochMs }))
            filtered.groupBy { it.genre }.entries.sortedBy { it.key }.forEach { (genre, list) ->
                add(VodRail(genre, list))
            }
        }
    }

    var focusedVod by remember(vodType, filtered) { mutableStateOf(filtered.firstOrNull()) }

    LaunchedEffect(vodType, rails.isNotEmpty()) {
        if (rails.isNotEmpty()) {
            runCatching { firstPosterFocusRequester.requestFocus() }
        }
    }

    val heroAccent = Color(focusedVod?.accentColorHex ?: 0xFF1E3A8A)

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.radialGradient(
                    colors = listOf(heroAccent.copy(alpha = 0.28f), LuminaColors.OledBlack),
                    radius = 1350f
                )
            )
    ) {
        val isCompact = maxHeight < 480.dp
        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(if (isCompact) 10.dp else 18.dp),
            horizontalArrangement = Arrangement.spacedBy(if (isCompact) 10.dp else 16.dp)
        ) {
            CollapsibleLeftRail(
                selectedItem = selectedRailItem,
                onSelectItem = onSelectRailItem,
                railFocusRequester = railFocusRequester,
                rightTargetFocusRequester = firstPosterFocusRequester
            )

            if (filtered.isEmpty()) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight(),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = if (vodType == VodType.MOVIE) "No Movies available in active playlists."
                        else "No Series available in active playlists.",
                        color = LuminaColors.TextSecondary,
                        fontSize = 16.sp
                    )
                }
            } else {
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight(),
                    verticalArrangement = Arrangement.spacedBy(if (isCompact) 10.dp else 16.dp)
                ) {
                    // Top Hero Banner for Focused Title
                    focusedVod?.let { hero ->
                        VodHeroBanner(
                            item = hero,
                            isCompact = isCompact,
                            onPlay = { onPlayVod(hero) }
                        )
                    }

                    // Horizontal Poster Rails
                    LazyColumn(
                        modifier = Modifier
                            .fillMaxWidth()
                            .weight(1f),
                        verticalArrangement = Arrangement.spacedBy(18.dp),
                        contentPadding = PaddingValues(bottom = 18.dp)
                    ) {
                        itemsIndexed(
                            items = rails,
                            key = { _, rail -> rail.title },
                            contentType = { _, _ -> "vod_rail" }
                        ) { railIdx, rail ->
                            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Text(
                                    text = rail.title,
                                    color = LuminaColors.TextPrimary,
                                    fontSize = 17.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier.padding(start = 4.dp)
                                )
                                LazyRow(
                                    horizontalArrangement = Arrangement.spacedBy(14.dp),
                                    contentPadding = PaddingValues(horizontal = 4.dp)
                                ) {
                                    itemsIndexed(
                                        items = rail.items,
                                        key = { _, item -> "${rail.title}_${item.id}" },
                                        contentType = { _, _ -> "vod_poster" }
                                    ) { itemIdx, vod ->
                                        val isFirstOverall = railIdx == 0 && itemIdx == 0
                                        VodPosterCard(
                                            item = vod,
                                            posterWidth = if (isCompact) 104.dp else 154.dp,
                                            cornerRadius = tokens.cornerRadius,
                                            modifier = Modifier
                                                .let { m -> if (isFirstOverall) m.focusRequester(firstPosterFocusRequester) else m }
                                                .let { m ->
                                                    if (itemIdx == 0) m.focusProperties { left = railFocusRequester } else m
                                                }
                                                .onFocusChanged { if (it.isFocused) focusedVod = vod },
                                            onClick = { onPlayVod(vod) }
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun VodHeroBanner(
    item: VodItem,
    isCompact: Boolean,
    onPlay: () -> Unit
) {
    val tokens = LocalLuminaTokens.current
    val accent = Color(item.accentColorHex)

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .height(if (isCompact) 134.dp else 236.dp)
            .clip(RoundedCornerShape(tokens.pillRadius))
            .background(
                Brush.horizontalGradient(
                    colors = listOf(tokens.panelColor, accent.copy(alpha = 0.35f), tokens.panelColor)
                )
            )
            .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.pillRadius))
            .padding(if (isCompact) 14.dp else 24.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth(if (isCompact) 0.92f else 0.72f)
                .align(Alignment.CenterStart),
            verticalArrangement = Arrangement.spacedBy(if (isCompact) 5.dp else 10.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(LuminaColors.FocusElectricBlue.copy(alpha = 0.22f))
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                ) {
                    Text(
                        text = if (item.type == VodType.MOVIE) "MOVIE" else "SERIES",
                        color = LuminaColors.FocusElectricBlue,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
                Text(text = "${item.year}", color = LuminaColors.TextSecondary, fontSize = 13.sp)
                Text(text = "•", color = LuminaColors.TextMuted, fontSize = 13.sp)
                Text(text = item.durationLabel, color = LuminaColors.TextSecondary, fontSize = 13.sp)
                Text(text = "•", color = LuminaColors.TextMuted, fontSize = 13.sp)
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Star,
                        contentDescription = null,
                        tint = LuminaColors.BadgeGold,
                        modifier = Modifier.size(14.dp)
                    )
                    Text(
                        text = item.rating,
                        color = LuminaColors.BadgeGold,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            Text(
                text = item.title,
                color = LuminaColors.TextPrimary,
                fontSize = if (isCompact) 20.sp else 30.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            if (!isCompact) {
                Text(
                    text = item.synopsis,
                    color = LuminaColors.TextSecondary,
                    fontSize = 14.sp,
                    lineHeight = 20.sp,
                    maxLines = 3,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                LuminaFocusSurface(
                    onClick = onPlay,
                    containerColor = LuminaColors.FocusElectricBlue.copy(alpha = 0.28f),
                    focusedContainerColor = LuminaColors.FocusElectricBlue,
                    cornerRadius = 12.dp
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 20.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.PlayArrow,
                            contentDescription = null,
                            modifier = Modifier.size(20.dp)
                        )
                        Text(
                            text = if (item.resumePositionMs > 0L) "Resume" else "Play",
                            fontSize = 15.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }

                if (item.resumePositionMs > 0L) {
                    Column(
                        modifier = Modifier.width(180.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        LiveProgressBar(progress = item.progressFraction, height = 4.dp)
                        Text(
                            text = "${(item.progressFraction * 100).toInt()}% watched",
                            color = LuminaColors.TextSecondary,
                            fontSize = 11.sp
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun VodPosterCard(
    item: VodItem,
    posterWidth: androidx.compose.ui.unit.Dp,
    cornerRadius: androidx.compose.ui.unit.Dp,
    modifier: Modifier = Modifier,
    onClick: () -> Unit
) {
    val accent = Color(item.accentColorHex)
    LuminaFocusSurface(
        onClick = onClick,
        modifier = modifier.width(posterWidth),
        cornerRadius = cornerRadius
    ) {
        Column(modifier = Modifier.fillMaxWidth()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .aspectRatio(2f / 3f)
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(accent.copy(alpha = 0.7f), LuminaColors.ClassicSurface)
                        )
                    )
            ) {
                if (item.posterUrl.isNotBlank()) {
                    AsyncImage(
                        model = item.posterUrl,
                        contentDescription = item.title,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                } else {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(14.dp),
                        verticalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            text = item.genre.uppercase(),
                            color = Color.White.copy(alpha = 0.72f),
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = item.title,
                            color = LuminaColors.TextPrimary,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 3,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                if (item.resumePositionMs > 0L) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .fillMaxWidth()
                            .padding(8.dp)
                    ) {
                        LiveProgressBar(progress = item.progressFraction, height = 4.dp)
                    }
                }
            }

            Column(
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(
                    text = item.title,
                    color = LuminaColors.TextPrimary,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = "${item.year} • ★ ${item.rating}",
                    color = LuminaColors.TextSecondary,
                    fontSize = 11.sp,
                    maxLines = 1
                )
            }
        }
    }
}

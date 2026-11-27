package com.luminatv.app.ui.screens

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.FavoriteBorder
import androidx.compose.material.icons.rounded.LiveTv
import androidx.compose.material.icons.rounded.Movie
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Tv
import androidx.compose.material.icons.rounded.Whatshot
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Icon
import androidx.tv.material3.Text
import com.luminatv.app.R
import com.luminatv.app.data.epg.EpgTimelineIndexer
import com.luminatv.app.data.epg.NbaChannelSelector
import com.luminatv.app.data.epg.NbaMatchKind
import com.luminatv.app.data.epg.RankedNbaChannel
import com.luminatv.app.model.Channel
import com.luminatv.app.model.EpgProgram
import com.luminatv.app.model.VodType
import com.luminatv.app.ui.components.CollapsibleLeftRail
import com.luminatv.app.ui.components.LuminaFocusSurface
import com.luminatv.app.ui.navigation.LuminaUiState
import com.luminatv.app.ui.navigation.RailItem
import com.luminatv.app.ui.theme.LuminaColors
import com.luminatv.app.ui.theme.LocalLuminaTokens
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

@Composable
fun HomeScreen(
    uiState: LuminaUiState,
    onSelectRailItem: (RailItem) -> Unit,
    onWatchChannel: (Channel) -> Unit,
    onToggleFavorite: (String) -> Unit,
    onOpenSportsGuide: () -> Unit,
    modifier: Modifier = Modifier
) {
    val tokens = LocalLuminaTokens.current
    val railFocusRequester = remember { FocusRequester() }

    val topNba = remember(uiState.allChannels, uiState.programsByEpgId, uiState.clockEpochMs, uiState.settings.autoCleanChannelNames) {
        NbaChannelSelector.selectTopNbaLiveChannels(
            channels = uiState.allChannels,
            programsByEpgId = uiState.programsByEpgId,
            nowMs = uiState.clockEpochMs,
            autoClean = uiState.settings.autoCleanChannelNames,
            limit = 14
        )
    }

    val featured = topNba.firstOrNull()
    val timeText = remember(uiState.clockEpochMs) {
        SimpleDateFormat("EEE, MMM d • h:mm a", Locale.getDefault()).format(Date(uiState.clockEpochMs))
    }
    val moviesCount = remember(uiState.vodItems) { uiState.vodItems.count { it.type == VodType.MOVIE } }
    val seriesCount = remember(uiState.vodItems) { uiState.vodItems.count { it.type == VodType.SERIES } }
    val favCount = remember(uiState.allChannels) { uiState.allChannels.count { !it.isHidden && it.isFavorite } }

    BoxWithConstraints(
        modifier = modifier
            .fillMaxSize()
            .background(
                Brush.radialGradient(
                    colors = listOf(Color(0xFF131E3A), LuminaColors.OledBlack)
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
                selectedItem = RailItem.HOME,
                onSelectItem = onSelectRailItem,
                railFocusRequester = railFocusRequester
            )

            LazyColumn(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight(),
                verticalArrangement = Arrangement.spacedBy(if (isCompact) 12.dp else 18.dp),
                contentPadding = PaddingValues(bottom = 24.dp)
            ) {
                // Header
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Image(
                                painter = painterResource(id = R.drawable.app_logo),
                                contentDescription = "FluxTV",
                                modifier = Modifier
                                    .size(if (isCompact) 36.dp else 44.dp)
                                    .clip(RoundedCornerShape(10.dp)),
                                contentScale = ContentScale.Crop
                            )
                            Column {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(
                                        text = "FluxTV Home",
                                        color = LuminaColors.TextPrimary,
                                        fontSize = if (isCompact) 18.sp else 24.sp,
                                        fontWeight = FontWeight.ExtraBold
                                    )
                                    Box(
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(999.dp))
                                            .background(Color(0x33EF4444))
                                            .border(1.dp, Color(0x99EF4444), RoundedCornerShape(999.dp))
                                            .padding(horizontal = 8.dp, vertical = 2.dp)
                                    ) {
                                        Text(
                                            text = "${topNba.size} NBA LIVE",
                                            color = Color(0xFFFCA5A5),
                                            fontSize = 10.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                    }
                                }
                                Text(
                                    text = timeText,
                                    color = LuminaColors.TextSecondary,
                                    fontSize = if (isCompact) 11.sp else 13.sp
                                )
                            }
                        }

                        LuminaFocusSurface(
                            onClick = { onSelectRailItem(RailItem.SEARCH) },
                            containerColor = tokens.panelColor,
                            cornerRadius = 12.dp
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Search,
                                    contentDescription = "Search",
                                    tint = LuminaColors.TextPrimary,
                                    modifier = Modifier.size(16.dp)
                                )
                                Text(
                                    text = "Search",
                                    color = LuminaColors.TextPrimary,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                        }
                    }
                }

                // Featured NBA Hero Card
                if (featured != null) {
                    item {
                        FeaturedNbaHeroCard(
                            item = featured,
                            clockEpochMs = uiState.clockEpochMs,
                            isCompact = isCompact,
                            onWatch = { onWatchChannel(featured.channel) },
                            onOpenGuide = onOpenSportsGuide
                        )
                    }
                }

                // Top NBA Live Channels Section
                item {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Whatshot,
                                    contentDescription = null,
                                    tint = Color(0xFFF97316),
                                    modifier = Modifier.size(20.dp)
                                )
                                Text(
                                    text = "Top NBA Live Channels",
                                    color = LuminaColors.TextPrimary,
                                    fontSize = if (isCompact) 16.sp else 19.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }

                            LuminaFocusSurface(
                                onClick = onOpenSportsGuide,
                                containerColor = tokens.panelColor,
                                cornerRadius = 999.dp
                            ) {
                                Text(
                                    text = "All Sports Guide →",
                                    color = LuminaColors.FocusElectricBlue,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                                )
                            }
                        }

                        if (topNba.isEmpty()) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(tokens.panelColor)
                                    .padding(20.dp)
                            ) {
                                Text(
                                    text = "No live sports channels found yet. Add an M3U or Xtream playlist to see Top NBA Live Channels.",
                                    color = LuminaColors.TextSecondary,
                                    fontSize = 13.sp
                                )
                            }
                        } else {
                            LazyRow(
                                horizontalArrangement = Arrangement.spacedBy(12.dp),
                                contentPadding = PaddingValues(end = 12.dp)
                            ) {
                                itemsIndexed(topNba, key = { _, item -> item.channel.id }) { idx, item ->
                                    NbaLiveChannelCard(
                                        item = item,
                                        index = idx,
                                        clockEpochMs = uiState.clockEpochMs,
                                        isCompact = isCompact,
                                        onWatch = { onWatchChannel(item.channel) },
                                        onToggleFavorite = { onToggleFavorite(item.channel.id) }
                                    )
                                }
                            }
                        }
                    }
                }

                // Quick Jump Hub Row
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        QuickHubTile(
                            title = "Live TV Guide",
                            subtitle = "${uiState.allChannels.count { !it.isHidden }} channels",
                            icon = Icons.Rounded.LiveTv,
                            accent = Color(0xFF38BDF8),
                            onClick = { onSelectRailItem(RailItem.LIVE_TV) },
                            modifier = Modifier.weight(1f)
                        )
                        QuickHubTile(
                            title = "Movies",
                            subtitle = "$moviesCount titles",
                            icon = Icons.Rounded.Movie,
                            accent = Color(0xFFA855F7),
                            onClick = { onSelectRailItem(RailItem.MOVIES) },
                            modifier = Modifier.weight(1f)
                        )
                        QuickHubTile(
                            title = "Series",
                            subtitle = "$seriesCount shows",
                            icon = Icons.Rounded.Tv,
                            accent = Color(0xFFF59E0B),
                            onClick = { onSelectRailItem(RailItem.SERIES) },
                            modifier = Modifier.weight(1f)
                        )
                        QuickHubTile(
                            title = "Favorites",
                            subtitle = "$favCount saved",
                            icon = Icons.Rounded.Favorite,
                            accent = Color(0xFFF43F5E),
                            onClick = { onSelectRailItem(RailItem.FAVORITES) },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun FeaturedNbaHeroCard(
    item: RankedNbaChannel,
    clockEpochMs: Long,
    isCompact: Boolean,
    onWatch: () -> Unit,
    onOpenGuide: () -> Unit
) {
    val progress = item.currentProgram?.let { prog ->
        val dur = (prog.endTimeEpochMs - prog.startTimeEpochMs).coerceAtLeast(1L)
        ((clockEpochMs - prog.startTimeEpochMs).toFloat() / dur.toFloat()).coerceIn(0f, 1f)
    } ?: 0f

    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(18.dp))
            .background(
                Brush.linearGradient(
                    colors = listOf(
                        Color(0x55F97316),
                        Color(0x661E3A8A),
                        Color(0xDD0F172A)
                    )
                )
            )
            .border(1.dp, Color(0x66F97316), RoundedCornerShape(18.dp))
            .padding(if (isCompact) 14.dp else 20.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(if (isCompact) 6.dp else 10.dp)) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0xFFEF4444))
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                ) {
                    Text(
                        text = "FEATURED NBA LIVE",
                        color = Color.White,
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0x33F97316))
                        .border(1.dp, Color(0x88F97316), RoundedCornerShape(999.dp))
                        .padding(horizontal = 8.dp, vertical = 3.dp)
                ) {
                    Text(
                        text = item.badgeLabel,
                        color = Color(0xFFFDBA74),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
                Text(
                    text = "CH ${item.channel.number}",
                    color = LuminaColors.TextSecondary,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }

            Text(
                text = item.displayName,
                color = LuminaColors.TextPrimary,
                fontSize = if (isCompact) 20.sp else 26.sp,
                fontWeight = FontWeight.ExtraBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            Text(
                text = item.currentProgram?.let { "${it.title} — ${it.description}" }
                    ?: "Live NBA broadcast ready for instant fullscreen streaming.",
                color = LuminaColors.TextSecondary,
                fontSize = if (isCompact) 12.sp else 14.sp,
                maxLines = if (isCompact) 1 else 2,
                overflow = TextOverflow.Ellipsis
            )

            if (item.currentProgram != null) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth(0.5f)
                        .height(4.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0x33FFFFFF))
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(progress.coerceIn(0.08f, 1f))
                            .fillMaxHeight()
                            .background(Brush.horizontalGradient(listOf(Color(0xFFF97316), Color(0xFF38BDF8))))
                    )
                }
            }

            Row(
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.padding(top = 4.dp)
            ) {
                LuminaFocusSurface(
                    onClick = onWatch,
                    containerColor = Color(0xFFEA580C),
                    focusedContainerColor = Color(0xFFF97316),
                    cornerRadius = 12.dp
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.PlayArrow,
                            contentDescription = null,
                            tint = Color.White,
                            modifier = Modifier.size(18.dp)
                        )
                        Text(
                            text = "Watch Live Now",
                            color = Color.White,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }

                LuminaFocusSurface(
                    onClick = onOpenGuide,
                    containerColor = Color(0x33FFFFFF),
                    cornerRadius = 12.dp
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.LiveTv,
                            contentDescription = null,
                            tint = LuminaColors.TextPrimary,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = "Open TV Guide",
                            color = LuminaColors.TextPrimary,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun NbaLiveChannelCard(
    item: RankedNbaChannel,
    index: Int,
    clockEpochMs: Long,
    isCompact: Boolean,
    onWatch: () -> Unit,
    onToggleFavorite: () -> Unit
) {
    val progress = item.currentProgram?.let { prog ->
        val dur = (prog.endTimeEpochMs - prog.startTimeEpochMs).coerceAtLeast(1L)
        ((clockEpochMs - prog.startTimeEpochMs).toFloat() / dur.toFloat()).coerceIn(0f, 1f)
    } ?: 0f
    val cardBg = when {
        item.matchKind == NbaMatchKind.NBA && index % 2 == 0 -> Color(0x33F97316)
        item.matchKind == NbaMatchKind.NBA -> Color(0x33EF4444)
        item.matchKind == NbaMatchKind.BROADCAST -> Color(0x333B82F6)
        else -> Color(0x2810B981)
    }

    LuminaFocusSurface(
        onClick = onWatch,
        containerColor = cardBg,
        cornerRadius = 16.dp,
        modifier = Modifier.width(if (isCompact) 215.dp else 255.dp)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(7.dp)
                            .clip(CircleShape)
                            .background(Color(0xFFEF4444))
                    )
                    Text(
                        text = item.badgeLabel,
                        color = Color(0xFFFCA5A5),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                    Text(
                        text = "#${item.channel.number}",
                        color = LuminaColors.TextSecondary,
                        fontSize = 10.sp
                    )
                }

                LuminaFocusSurface(
                    onClick = onToggleFavorite,
                    containerColor = Color(0x44000000),
                    cornerRadius = 8.dp
                ) {
                    Icon(
                        imageVector = if (item.channel.isFavorite) Icons.Rounded.Favorite else Icons.Rounded.FavoriteBorder,
                        contentDescription = "Favorite",
                        tint = if (item.channel.isFavorite) Color(0xFFF43F5E) else LuminaColors.TextSecondary,
                        modifier = Modifier
                            .padding(5.dp)
                            .size(14.dp)
                    )
                }
            }

            Text(
                text = item.displayName,
                color = LuminaColors.TextPrimary,
                fontSize = 15.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            Text(
                text = item.currentProgram?.title ?: item.channel.groupTitle.ifBlank { "Live Broadcast" },
                color = LuminaColors.TextSecondary,
                fontSize = 12.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            if (item.currentProgram != null) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(3.dp)
                        .clip(RoundedCornerShape(999.dp))
                        .background(Color(0x28FFFFFF))
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth(progress.coerceIn(0.08f, 1f))
                            .fillMaxHeight()
                            .background(Brush.horizontalGradient(listOf(Color(0xFFF97316), Color(0xFF38BDF8))))
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = item.channel.groupTitle.ifBlank { "Sports" },
                    color = LuminaColors.TextSecondary,
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Spacer(modifier = Modifier.width(6.dp))
                Text(
                    text = "▶ Watch",
                    color = Color(0xFF38BDF8),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}

@Composable
private fun QuickHubTile(
    title: String,
    subtitle: String,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    accent: Color,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val tokens = LocalLuminaTokens.current
    LuminaFocusSurface(
        onClick = onClick,
        containerColor = tokens.panelColor,
        cornerRadius = 14.dp,
        modifier = modifier
    ) {
        Row(
            modifier = Modifier.padding(12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(34.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(accent.copy(alpha = 0.2f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = title,
                    tint = accent,
                    modifier = Modifier.size(18.dp)
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    color = LuminaColors.TextPrimary,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = subtitle,
                    color = LuminaColors.TextSecondary,
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

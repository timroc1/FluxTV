package com.luminatv.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Movie
import androidx.compose.material.icons.rounded.Search
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusProperties
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Icon
import androidx.tv.material3.Text
import com.luminatv.app.model.Channel
import com.luminatv.app.model.ChannelNameCleaner
import com.luminatv.app.model.VodItem
import com.luminatv.app.ui.components.ChannelLogo
import com.luminatv.app.ui.components.CollapsibleLeftRail
import com.luminatv.app.ui.components.LuminaFocusSurface
import com.luminatv.app.ui.components.QualityBadgeRow
import com.luminatv.app.ui.navigation.LuminaUiState
import com.luminatv.app.ui.navigation.RailItem
import com.luminatv.app.ui.theme.LuminaColors
import com.luminatv.app.ui.theme.LocalLuminaTokens

@Composable
fun SearchOverlayScreen(
    uiState: LuminaUiState,
    onSelectRailItem: (RailItem) -> Unit,
    onQueryChange: (String) -> Unit,
    onSelectChannel: (Channel) -> Unit,
    onSelectVod: (VodItem) -> Unit
) {
    val tokens = LocalLuminaTokens.current
    val railFocusRequester = remember { FocusRequester() }
    val searchFieldFocus = remember { FocusRequester() }

    LaunchedEffect(Unit) {
        runCatching { searchFieldFocus.requestFocus() }
    }

    val query = uiState.searchQuery.trim()
    val matchedChannels = remember(query, uiState.allChannels, uiState.settings.autoCleanChannelNames) {
        val visible = uiState.allChannels.filterNot { it.isHidden }
        if (query.isEmpty()) visible.take(12)
        else visible.filter { ch ->
            val cleaned = ChannelNameCleaner.clean(ch.rawName, uiState.settings.autoCleanChannelNames)
            cleaned.displayName.contains(query, ignoreCase = true) ||
                ch.rawName.contains(query, ignoreCase = true) ||
                ch.groupTitle.contains(query, ignoreCase = true)
        }.take(40)
    }

    val matchedVod = remember(query, uiState.vodItems) {
        if (query.isEmpty()) uiState.vodItems.take(6)
        else uiState.vodItems.filter {
            it.title.contains(query, ignoreCase = true) || it.genre.contains(query, ignoreCase = true)
        }.take(20)
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.radialGradient(
                    colors = listOf(Color(0xFF172038), LuminaColors.OledBlack),
                    radius = 1200f
                )
            )
            .padding(18.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxSize(),
            horizontalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            CollapsibleLeftRail(
                selectedItem = RailItem.SEARCH,
                onSelectItem = onSelectRailItem,
                railFocusRequester = railFocusRequester,
                rightTargetFocusRequester = searchFieldFocus
            )

            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .clip(RoundedCornerShape(tokens.pillRadius))
                    .background(tokens.panelColor)
                    .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.pillRadius))
                    .padding(24.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(14.dp))
                        .background(LuminaColors.OledBlack.copy(alpha = 0.6f))
                        .border(1.5.dp, LuminaColors.FocusElectricBlue.copy(alpha = 0.65f), RoundedCornerShape(14.dp))
                        .padding(horizontal = 16.dp, vertical = 14.dp)
                        .focusRequester(searchFieldFocus)
                        .focusProperties { left = railFocusRequester },
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Icon(Icons.Rounded.Search, contentDescription = null, tint = LuminaColors.FocusElectricBlue)
                    Box(modifier = Modifier.weight(1f)) {
                        if (uiState.searchQuery.isEmpty()) {
                            Text(
                                text = "Search channels, categories, movies, or series...",
                                color = LuminaColors.TextMuted,
                                fontSize = 16.sp
                            )
                        }
                        BasicTextField(
                            value = uiState.searchQuery,
                            onValueChange = onQueryChange,
                            singleLine = true,
                            textStyle = TextStyle(color = LuminaColors.TextPrimary, fontSize = 16.sp),
                            cursorBrush = SolidColor(LuminaColors.FocusElectricBlue),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                }

                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    contentPadding = PaddingValues(bottom = 12.dp)
                ) {
                    if (matchedChannels.isNotEmpty()) {
                        item(key = "hdr_ch") {
                            Text(
                                text = "Live Channels (${matchedChannels.size})",
                                color = LuminaColors.TextSecondary,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(vertical = 4.dp)
                            )
                        }
                        itemsIndexed(
                            items = matchedChannels,
                            key = { _, ch -> "s_ch_${ch.id}" },
                            contentType = { _, _ -> "search_channel" }
                        ) { _, ch ->
                            val cleaned = ChannelNameCleaner.clean(ch.rawName, uiState.settings.autoCleanChannelNames)
                            LuminaFocusSurface(
                                onClick = { onSelectChannel(ch) },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .focusProperties { left = railFocusRequester },
                                cornerRadius = 12.dp
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 14.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    ChannelLogo(channelName = cleaned.displayName, logoUrl = ch.logoUrl, size = 36.dp)
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = "${ch.number} • ${cleaned.displayName}",
                                            color = LuminaColors.TextPrimary,
                                            fontSize = 15.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Text(text = ch.groupTitle, color = LuminaColors.TextSecondary, fontSize = 12.sp)
                                    }
                                    QualityBadgeRow(badges = cleaned.badges)
                                }
                            }
                        }
                    }

                    if (matchedVod.isNotEmpty()) {
                        item(key = "hdr_vod") {
                            Text(
                                text = "Movies & Series (${matchedVod.size})",
                                color = LuminaColors.TextSecondary,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(top = 10.dp, bottom = 4.dp)
                            )
                        }
                        itemsIndexed(
                            items = matchedVod,
                            key = { _, v -> "s_vod_${v.id}" },
                            contentType = { _, _ -> "search_vod" }
                        ) { _, vod ->
                            LuminaFocusSurface(
                                onClick = { onSelectVod(vod) },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .focusProperties { left = railFocusRequester },
                                cornerRadius = 12.dp
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 14.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    Icon(
                                        Icons.Rounded.Movie,
                                        contentDescription = null,
                                        tint = LuminaColors.FocusElectricBlue,
                                        modifier = Modifier.size(22.dp)
                                    )
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = vod.title,
                                            color = LuminaColors.TextPrimary,
                                            fontSize = 15.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                        Text(
                                            text = "${vod.type.name} • ${vod.genre} • ${vod.year} • ★ ${vod.rating}",
                                            color = LuminaColors.TextSecondary,
                                            fontSize = 12.sp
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

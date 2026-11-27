package com.luminatv.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.Visibility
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
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Icon
import androidx.tv.material3.Text
import com.luminatv.app.model.BufferSizePreset
import com.luminatv.app.model.ChannelNameCleaner
import com.luminatv.app.model.DecoderMode
import com.luminatv.app.model.VisualPreset
import com.luminatv.app.ui.components.CollapsibleLeftRail
import com.luminatv.app.ui.components.LuminaFocusSurface
import com.luminatv.app.ui.components.QualityBadgeRow
import com.luminatv.app.ui.navigation.LuminaUiState
import com.luminatv.app.ui.navigation.RailItem
import com.luminatv.app.ui.theme.LuminaColors
import com.luminatv.app.ui.theme.LocalLuminaTokens

@Composable
fun SettingsScreen(
    uiState: LuminaUiState,
    onSelectRailItem: (RailItem) -> Unit,
    onSelectVisualPreset: (VisualPreset) -> Unit,
    onToggleAutoClean: () -> Unit,
    onOpenQrSetup: () -> Unit,
    onLoadDemoPlaylist: () -> Unit,
    onRefreshPlaylists: () -> Unit,
    onDeletePlaylist: (String) -> Unit,
    onUnhideAll: () -> Unit,
    onSelectBufferSize: (BufferSizePreset) -> Unit,
    onSelectDecoderMode: (DecoderMode) -> Unit,
    onToggleFrameRateMatching: () -> Unit,
    onCycleEpgRefresh: () -> Unit
) {
    val tokens = LocalLuminaTokens.current
    val railFocusRequester = remember { FocusRequester() }
    val firstSettingFocusRequester = remember { FocusRequester() }
    var showAdvancedSubmenu by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        runCatching { firstSettingFocusRequester.requestFocus() }
    }

    val sampleRaw = "US| VIP: ESPN 4K UHD HEVC 60fps 5.1"
    val samplePreview = ChannelNameCleaner.clean(sampleRaw, uiState.settings.autoCleanChannelNames)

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
                selectedItem = RailItem.SETTINGS,
                onSelectItem = onSelectRailItem,
                railFocusRequester = railFocusRequester,
                rightTargetFocusRequester = firstSettingFocusRequester
            )

            LazyColumn(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight()
                    .clip(RoundedCornerShape(tokens.pillRadius))
                    .background(tokens.panelColor)
                    .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.pillRadius)),
                contentPadding = PaddingValues(26.dp),
                verticalArrangement = Arrangement.spacedBy(22.dp)
            ) {
                item(key = "header") {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "Settings",
                            color = LuminaColors.TextPrimary,
                            fontSize = 28.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "Customize visual presets, channel cleanup, playlists, and playback engine.",
                            color = LuminaColors.TextSecondary,
                            fontSize = 14.sp
                        )
                    }
                }

                // 1. Live Visual Preset Switcher
                item(key = "presets") {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = "Visual Preset (Updates Live)",
                            color = LuminaColors.TextPrimary,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            VisualPreset.entries.forEachIndexed { idx, preset ->
                                val selected = preset == uiState.settings.visualPreset
                                LuminaFocusSurface(
                                    onClick = { onSelectVisualPreset(preset) },
                                    isSelected = selected,
                                    modifier = Modifier
                                        .weight(1f)
                                        .let { if (idx == 0) it.focusRequester(firstSettingFocusRequester) else it }
                                        .let { if (idx == 0) it.focusProperties { left = railFocusRequester } else it },
                                    cornerRadius = 14.dp
                                ) {
                                    Column(
                                        modifier = Modifier.padding(16.dp),
                                        verticalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Text(
                                            text = preset.label,
                                            color = if (selected) LuminaColors.FocusElectricBlue else LuminaColors.TextPrimary,
                                            fontSize = 16.sp,
                                            fontWeight = FontWeight.Bold
                                        )
                                        Text(
                                            text = preset.description,
                                            color = LuminaColors.TextSecondary,
                                            fontSize = 12.sp,
                                            lineHeight = 16.sp
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // 2. Auto-Clean Channel Names
                item(key = "autoclean") {
                    LuminaFocusSurface(
                        onClick = onToggleAutoClean,
                        isSelected = uiState.settings.autoCleanChannelNames,
                        modifier = Modifier
                            .fillMaxWidth()
                            .focusProperties { left = railFocusRequester },
                        cornerRadius = 14.dp
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(18.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = "Auto-Clean Channel Names",
                                    color = LuminaColors.TextPrimary,
                                    fontSize = 16.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                                Text(
                                    text = "Strips messy prefixes (US|, VIP:, FHD) and shows clean quality badges.",
                                    color = LuminaColors.TextSecondary,
                                    fontSize = 13.sp
                                )
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Text(
                                        text = "Preview: ${samplePreview.displayName}",
                                        color = LuminaColors.FocusElectricBlue,
                                        fontSize = 13.sp,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                    QualityBadgeRow(badges = samplePreview.badges)
                                }
                            }
                            TogglePill(enabled = uiState.settings.autoCleanChannelNames)
                        }
                    }
                }

                // 3. Playlist Management
                item(key = "playlists") {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = "Playlist Management",
                            color = LuminaColors.TextPrimary,
                            fontSize = 17.sp,
                            fontWeight = FontWeight.SemiBold
                        )

                        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                            LuminaFocusSurface(
                                onClick = onOpenQrSetup,
                                modifier = Modifier.focusProperties { left = railFocusRequester },
                                cornerRadius = 12.dp
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(Icons.Rounded.QrCode2, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Text("Add via QR / Manual", fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                }
                            }

                            LuminaFocusSurface(onClick = onRefreshPlaylists, cornerRadius = 12.dp) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(Icons.Rounded.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Text("Sync EPG & Channels", fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                }
                            }

                            LuminaFocusSurface(onClick = onLoadDemoPlaylist, cornerRadius = 12.dp) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(Icons.Rounded.AutoAwesome, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Text("Load Demo", fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                }
                            }

                            LuminaFocusSurface(onClick = onUnhideAll, cornerRadius = 12.dp) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Icon(Icons.Rounded.Visibility, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Text("Restore Hidden", fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                                }
                            }
                        }

                        uiState.playlists.forEach { playlist ->
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(tokens.cardColor)
                                    .border(1.dp, tokens.borderColor, RoundedCornerShape(12.dp))
                                    .padding(horizontal = 16.dp, vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                    Text(
                                        text = "${playlist.name} (${playlist.type.name})",
                                        color = LuminaColors.TextPrimary,
                                        fontSize = 14.sp,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                    Text(
                                        text = "${playlist.channelCount} channels • ${playlist.vodCount} VOD items",
                                        color = LuminaColors.TextSecondary,
                                        fontSize = 12.sp
                                    )
                                }
                                LuminaFocusSurface(
                                    onClick = { onDeletePlaylist(playlist.id) },
                                    cornerRadius = 10.dp
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                                    ) {
                                        Icon(
                                            Icons.Rounded.DeleteOutline,
                                            contentDescription = "Remove",
                                            tint = LuminaColors.LiveAccent,
                                            modifier = Modifier.size(17.dp)
                                        )
                                        Text("Remove", color = LuminaColors.LiveAccent, fontSize = 12.sp)
                                    }
                                }
                            }
                        }
                    }
                }

                // 4. Advanced Submenu
                item(key = "advanced_toggle") {
                    LuminaFocusSurface(
                        onClick = { showAdvancedSubmenu = !showAdvancedSubmenu },
                        isSelected = showAdvancedSubmenu,
                        modifier = Modifier
                            .fillMaxWidth()
                            .focusProperties { left = railFocusRequester },
                        cornerRadius = 14.dp
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(18.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                Icon(
                                    Icons.Rounded.Tune,
                                    contentDescription = null,
                                    tint = LuminaColors.FocusElectricBlue,
                                    modifier = Modifier.size(22.dp)
                                )
                                Column {
                                    Text(
                                        text = "Advanced Playback & EPG",
                                        color = LuminaColors.TextPrimary,
                                        fontSize = 16.sp,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                    Text(
                                        text = "Buffer size, decoder mode, frame-rate matching, and EPG refresh interval",
                                        color = LuminaColors.TextSecondary,
                                        fontSize = 12.sp
                                    )
                                }
                            }
                            Text(
                                text = if (showAdvancedSubmenu) "Hide ▲" else "Open ▼",
                                color = LuminaColors.FocusElectricBlue,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }

                if (showAdvancedSubmenu) {
                    item(key = "advanced_content") {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(14.dp))
                                .background(tokens.cardColor)
                                .border(1.dp, tokens.borderColor, RoundedCornerShape(14.dp))
                                .padding(18.dp),
                            verticalArrangement = Arrangement.spacedBy(16.dp)
                        ) {
                            // Buffer Size
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("Playback Buffer Size", color = LuminaColors.TextSecondary, fontSize = 13.sp)
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    BufferSizePreset.entries.forEach { preset ->
                                        LuminaFocusSurface(
                                            onClick = { onSelectBufferSize(preset) },
                                            isSelected = preset == uiState.settings.bufferSize,
                                            cornerRadius = 10.dp
                                        ) {
                                            Text(
                                                text = preset.label,
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.Medium,
                                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)
                                            )
                                        }
                                    }
                                }
                            }

                            // Decoder Toggle
                            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                Text("Video Decoder", color = LuminaColors.TextSecondary, fontSize = 13.sp)
                                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                    DecoderMode.entries.forEach { mode ->
                                        LuminaFocusSurface(
                                            onClick = { onSelectDecoderMode(mode) },
                                            isSelected = mode == uiState.settings.decoderMode,
                                            cornerRadius = 10.dp
                                        ) {
                                            Text(
                                                text = mode.label,
                                                fontSize = 13.sp,
                                                fontWeight = FontWeight.Medium,
                                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)
                                            )
                                        }
                                    }
                                }
                            }

                            // Frame-rate matching & EPG Refresh Interval
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                LuminaFocusSurface(
                                    onClick = onToggleFrameRateMatching,
                                    isSelected = uiState.settings.frameRateMatching,
                                    modifier = Modifier.weight(1f),
                                    cornerRadius = 12.dp
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(14.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text("Auto Frame-Rate Matching", fontSize = 14.sp, fontWeight = FontWeight.Medium)
                                        TogglePill(enabled = uiState.settings.frameRateMatching)
                                    }
                                }

                                LuminaFocusSurface(
                                    onClick = onCycleEpgRefresh,
                                    modifier = Modifier.weight(1f),
                                    cornerRadius = 12.dp
                                ) {
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(14.dp),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text("EPG Refresh Interval", fontSize = 14.sp, fontWeight = FontWeight.Medium)
                                        Text(
                                            text = "Every ${uiState.settings.epgRefreshIntervalHours}h",
                                            color = LuminaColors.FocusElectricBlue,
                                            fontSize = 14.sp,
                                            fontWeight = FontWeight.Bold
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
private fun TogglePill(enabled: Boolean) {
    Box(
        modifier = Modifier
            .clip(RoundedCornerShape(999.dp))
            .background(
                if (enabled) LuminaColors.FocusElectricBlue.copy(alpha = 0.28f)
                else Color.White.copy(alpha = 0.08f)
            )
            .border(
                1.dp,
                if (enabled) LuminaColors.FocusElectricBlue else Color.White.copy(alpha = 0.2f),
                RoundedCornerShape(999.dp)
            )
            .padding(horizontal = 14.dp, vertical = 6.dp)
    ) {
        Text(
            text = if (enabled) "ON" else "OFF",
            color = if (enabled) LuminaColors.FocusElectricBlue else LuminaColors.TextSecondary,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold
        )
    }
}

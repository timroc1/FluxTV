package com.luminatv.app.ui.screens

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Dns
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.PlayArrow
import androidx.compose.material.icons.rounded.QrCode2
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
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Icon
import androidx.tv.material3.Text
import com.luminatv.app.ui.components.CollapsibleLeftRail
import com.luminatv.app.ui.components.LuminaFocusSurface
import com.luminatv.app.ui.navigation.RailItem
import com.luminatv.app.ui.theme.LuminaColors
import com.luminatv.app.ui.theme.LocalLuminaTokens

enum class ManualEntryTab { M3U, XTREAM }

@Composable
fun OnboardingScreen(
    showLeftRail: Boolean,
    selectedRailItem: RailItem,
    onSelectRailItem: (RailItem) -> Unit,
    serverUrlText: String,
    qrBitmap: ImageBitmap?,
    isSyncing: Boolean,
    statusMessage: String?,
    errorMessage: String?,
    onLoadDemoPlaylist: () -> Unit,
    onAddM3uPlaylist: (name: String, url: String, epgUrl: String) -> Unit,
    onAddXtreamPlaylist: (name: String, serverUrl: String, username: String, password: String) -> Unit
) {
    val tokens = LocalLuminaTokens.current
    val railFocusRequester = remember { FocusRequester() }
    val demoButtonFocusRequester = remember { FocusRequester() }

    var manualTab by remember { mutableStateOf(ManualEntryTab.M3U) }
    var playlistName by remember { mutableStateOf("Living Room TV") }
    var m3uUrl by remember { mutableStateOf("") }
    var epgUrl by remember { mutableStateOf("") }
    var xtreamServer by remember { mutableStateOf("") }
    var xtreamUser by remember { mutableStateOf("") }
    var xtreamPassword by remember { mutableStateOf("") }

    LaunchedEffect(Unit) {
        runCatching { demoButtonFocusRequester.requestFocus() }
    }

    BoxWithConstraints(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.radialGradient(
                    colors = listOf(Color(0xFF141E36), LuminaColors.OledBlack),
                    radius = 1200f
                )
            )
            .imePadding()
            .padding(14.dp)
    ) {
        val isCompactHeight = maxHeight < 460.dp
        Row(
            modifier = Modifier.fillMaxSize(),
            horizontalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            if (showLeftRail) {
                CollapsibleLeftRail(
                    selectedItem = selectedRailItem,
                    onSelectItem = onSelectRailItem,
                    railFocusRequester = railFocusRequester,
                    rightTargetFocusRequester = demoButtonFocusRequester
                )
            }

            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxHeight(),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                // Header + Instant Demo button
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Row(
                        modifier = Modifier.weight(1f).padding(end = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        androidx.compose.foundation.Image(
                            painter = androidx.compose.ui.res.painterResource(id = com.luminatv.app.R.drawable.app_logo),
                            contentDescription = "FluxTV",
                            modifier = Modifier
                                .size(if (isCompactHeight) 38.dp else 52.dp)
                                .clip(RoundedCornerShape(12.dp)),
                            contentScale = androidx.compose.ui.layout.ContentScale.Fit
                        )
                        Column(
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Text(
                                text = "FluxTV",
                                color = LuminaColors.TextPrimary,
                                fontSize = if (isCompactHeight) 22.sp else 30.sp,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = "Pair with your phone or enter an M3U / Xtream playlist.",
                                color = LuminaColors.TextSecondary,
                                fontSize = if (isCompactHeight) 12.sp else 15.sp,
                                maxLines = 1
                            )
                        }
                    }

                    LuminaFocusSurface(
                        onClick = onLoadDemoPlaylist,
                        modifier = Modifier.focusRequester(demoButtonFocusRequester),
                        containerColor = LuminaColors.FocusElectricBlue.copy(alpha = 0.26f),
                        focusedContainerColor = LuminaColors.FocusElectricBlue,
                        cornerRadius = 14.dp
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 20.dp, vertical = 14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.AutoAwesome,
                                contentDescription = null,
                                tint = LuminaColors.TextPrimary,
                                modifier = Modifier.size(20.dp)
                            )
                            Text(
                                text = "Load Demo Playlist",
                                color = LuminaColors.TextPrimary,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 15.sp
                            )
                        }
                    }
                }

                if (!statusMessage.isNullOrBlank() || !errorMessage.isNullOrBlank() || isSyncing) {
                    val isError = !errorMessage.isNullOrBlank()
                    val msg = when {
                        isSyncing -> "Syncing channels and TV guide..."
                        !errorMessage.isNullOrBlank() -> errorMessage
                        else -> statusMessage.orEmpty()
                    }
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(
                                if (isError) LuminaColors.LiveAccent.copy(alpha = 0.18f)
                                else LuminaColors.FocusElectricBlue.copy(alpha = 0.18f)
                            )
                            .border(
                                1.dp,
                                if (isError) LuminaColors.LiveAccent.copy(alpha = 0.55f)
                                else LuminaColors.FocusElectricBlue.copy(alpha = 0.55f),
                                RoundedCornerShape(12.dp)
                            )
                            .padding(horizontal = 16.dp, vertical = 10.dp)
                    ) {
                        Text(
                            text = msg,
                            color = LuminaColors.TextPrimary,
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Medium
                        )
                    }
                }

                // Two main cards side by side
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f),
                    horizontalArrangement = Arrangement.spacedBy(20.dp)
                ) {
                    // Option 1: Add via Phone (QR Code)
                    Column(
                        modifier = Modifier
                            .weight(0.82f)
                            .fillMaxHeight()
                            .clip(RoundedCornerShape(tokens.pillRadius))
                            .background(tokens.panelColor)
                            .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.pillRadius))
                            .verticalScroll(rememberScrollState())
                            .padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.QrCode2,
                                    contentDescription = null,
                                    tint = LuminaColors.FocusElectricBlue,
                                    modifier = Modifier.size(20.dp)
                                )
                                Text(
                                    text = "1. Add via Phone (QR)",
                                    color = LuminaColors.TextPrimary,
                                    fontSize = if (isCompactHeight) 16.sp else 20.sp,
                                    fontWeight = FontWeight.SemiBold
                                )
                            }
                            Text(
                                text = "Scan on the same Wi-Fi to paste M3U or Xtream details from your phone.",
                                color = LuminaColors.TextSecondary,
                                fontSize = if (isCompactHeight) 12.sp else 14.sp
                            )
                        }

                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 4.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(if (isCompactHeight) 124.dp else 188.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(Color.White)
                                    .padding(10.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                if (qrBitmap != null) {
                                    Image(
                                        bitmap = qrBitmap,
                                        contentDescription = "QR code for mobile playlist onboarding",
                                        modifier = Modifier.fillMaxSize()
                                    )
                                } else {
                                    PlaceholderQrMatrix()
                                }
                            }
                        }

                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(LuminaColors.OledBlack.copy(alpha = 0.55f))
                                .border(1.dp, tokens.borderColor, RoundedCornerShape(12.dp))
                                .padding(horizontal = 16.dp, vertical = 12.dp),
                            verticalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            Text(
                                text = "Or open in your phone browser:",
                                color = LuminaColors.TextSecondary,
                                fontSize = 12.sp
                            )
                            Text(
                                text = serverUrlText,
                                color = LuminaColors.FocusElectricBlue,
                                fontSize = 16.sp,
                                fontFamily = FontFamily.Monospace,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }

                    // Option 2: Manual Entry (M3U / Xtream)
                    Column(
                        modifier = Modifier
                            .weight(1.15f)
                            .fillMaxHeight()
                            .clip(RoundedCornerShape(tokens.pillRadius))
                            .background(tokens.panelColor)
                            .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.pillRadius))
                            .padding(16.dp)
                            .verticalScroll(rememberScrollState()),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(
                            text = "2. Manual Entry",
                            color = LuminaColors.TextPrimary,
                            fontSize = 18.sp,
                            fontWeight = FontWeight.SemiBold
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            LuminaFocusSurface(
                                onClick = { manualTab = ManualEntryTab.M3U },
                                modifier = Modifier.weight(1f),
                                isSelected = manualTab == ManualEntryTab.M3U,
                                cornerRadius = 10.dp
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.Center
                                ) {
                                    Icon(Icons.Rounded.Link, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text("M3U Playlist", fontWeight = FontWeight.Medium, fontSize = 14.sp)
                                }
                            }

                            LuminaFocusSurface(
                                onClick = { manualTab = ManualEntryTab.XTREAM },
                                modifier = Modifier.weight(1f),
                                isSelected = manualTab == ManualEntryTab.XTREAM,
                                cornerRadius = 10.dp
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.Center
                                ) {
                                    Icon(Icons.Rounded.Dns, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Spacer(modifier = Modifier.width(6.dp))
                                    Text("Xtream Codes", fontWeight = FontWeight.Medium, fontSize = 14.sp)
                                }
                            }
                        }

                        TvFormField(
                            label = "Playlist Name",
                            value = playlistName,
                            placeholder = "e.g. Living Room TV",
                            onValueChange = { playlistName = it }
                        )

                        if (manualTab == ManualEntryTab.M3U) {
                            TvFormField(
                                label = "M3U / M3U8 URL",
                                value = m3uUrl,
                                placeholder = "https://provider.example/playlist.m3u8",
                                onValueChange = { m3uUrl = it }
                            )
                            TvFormField(
                                label = "XMLTV EPG URL (Optional)",
                                value = epgUrl,
                                placeholder = "https://provider.example/epg.xml.gz",
                                onValueChange = { epgUrl = it }
                            )
                        } else {
                            TvFormField(
                                label = "Server URL",
                                value = xtreamServer,
                                placeholder = "http://server.example:8080",
                                onValueChange = { xtreamServer = it }
                            )
                            TvFormField(
                                label = "Username",
                                value = xtreamUser,
                                placeholder = "username",
                                onValueChange = { xtreamUser = it }
                            )
                            TvFormField(
                                label = "Password",
                                value = xtreamPassword,
                                placeholder = "password",
                                isPassword = true,
                                onValueChange = { xtreamPassword = it }
                            )
                        }

                        Spacer(modifier = Modifier.weight(1f, fill = false))

                        LuminaFocusSurface(
                            onClick = {
                                if (manualTab == ManualEntryTab.M3U) {
                                    onAddM3uPlaylist(playlistName, m3uUrl, epgUrl)
                                } else {
                                    onAddXtreamPlaylist(playlistName, xtreamServer, xtreamUser, xtreamPassword)
                                }
                            },
                            containerColor = LuminaColors.FocusElectricBlue.copy(alpha = 0.25f),
                            focusedContainerColor = LuminaColors.FocusElectricBlue,
                            cornerRadius = 12.dp
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 12.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.Center
                            ) {
                                Icon(Icons.Rounded.PlayArrow, contentDescription = null, modifier = Modifier.size(20.dp))
                                Spacer(modifier = Modifier.width(8.dp))
                                Text(
                                    text = if (manualTab == ManualEntryTab.M3U) "Connect M3U Playlist" else "Connect Xtream Codes",
                                    fontWeight = FontWeight.SemiBold,
                                    fontSize = 15.sp
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun TvFormField(
    label: String,
    value: String,
    placeholder: String,
    isPassword: Boolean = false,
    onValueChange: (String) -> Unit
) {
    val tokens = LocalLuminaTokens.current
    var isFocused by remember { mutableStateOf(false) }
    val fieldFocusRequester = remember { FocusRequester() }
    val boxInteraction = remember { MutableInteractionSource() }

    Column(verticalArrangement = Arrangement.spacedBy(5.dp)) {
        Text(
            text = label,
            color = if (isFocused) LuminaColors.FocusElectricBlue else LuminaColors.TextSecondary,
            fontSize = 12.sp,
            fontWeight = FontWeight.Medium
        )
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(10.dp))
                .background(LuminaColors.OledBlack.copy(alpha = 0.55f))
                .border(
                    width = if (isFocused) 2.dp else 1.dp,
                    color = if (isFocused) tokens.focusRingColor else tokens.borderColor,
                    shape = RoundedCornerShape(10.dp)
                )
                .clickable(
                    interactionSource = boxInteraction,
                    indication = null
                ) {
                    runCatching { fieldFocusRequester.requestFocus() }
                }
                .padding(horizontal = 14.dp, vertical = 11.dp)
        ) {
            if (value.isEmpty()) {
                Text(
                    text = placeholder,
                    color = LuminaColors.TextMuted,
                    fontSize = 14.sp
                )
            }
            BasicTextField(
                value = value,
                onValueChange = onValueChange,
                singleLine = true,
                textStyle = TextStyle(
                    color = LuminaColors.TextPrimary,
                    fontSize = 14.sp
                ),
                cursorBrush = SolidColor(LuminaColors.FocusElectricBlue),
                keyboardOptions = KeyboardOptions(
                    keyboardType = if (isPassword) KeyboardType.Password else KeyboardType.Text,
                    imeAction = if (isPassword) ImeAction.Done else ImeAction.Next
                ),
                visualTransformation = if (isPassword) PasswordVisualTransformation() else VisualTransformation.None,
                modifier = Modifier
                    .fillMaxWidth()
                    .focusRequester(fieldFocusRequester)
                    .onFocusChanged { isFocused = it.isFocused }
            )
        }
    }
}

@Composable
private fun PlaceholderQrMatrix() {
    Canvas(modifier = Modifier.fillMaxSize()) {
        val grid = 15
        val cell = size.width / grid
        for (r in 0 until grid) {
            for (c in 0 until grid) {
                val isFinder = (r < 5 && c < 5) || (r < 5 && c >= grid - 5) || (r >= grid - 5 && c < 5)
                val isDark = if (isFinder) {
                    val rr = if (r >= grid - 5) r - (grid - 5) else r
                    val cc = if (c >= grid - 5) c - (grid - 5) else c
                    rr == 0 || rr == 4 || cc == 0 || cc == 4 || (rr == 2 && cc == 2)
                } else {
                    ((r * 7 + c * 13) % 5) < 2
                }
                if (isDark) {
                    drawRect(
                        color = Color(0xFF0B0D12),
                        topLeft = Offset(c * cell, r * cell),
                        size = Size(cell, cell)
                    )
                }
            }
        }
    }
}

package com.luminatv.app.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Favorite
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.LiveTv
import androidx.compose.material.icons.rounded.Movie
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Tv
import androidx.compose.runtime.Composable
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.tv.material3.Icon
import androidx.tv.material3.Text
import com.luminatv.app.ui.navigation.RailItem
import com.luminatv.app.ui.theme.LuminaColors
import com.luminatv.app.ui.theme.LocalLuminaTokens

@Composable
fun CollapsibleLeftRail(
    selectedItem: RailItem,
    onSelectItem: (RailItem) -> Unit,
    railFocusRequester: FocusRequester,
    rightTargetFocusRequester: FocusRequester? = null,
    onRailFocusChanged: (Boolean) -> Unit = {},
    modifier: Modifier = Modifier
) {
    val tokens = LocalLuminaTokens.current
    var isExpanded by remember { mutableStateOf(false) }

    val railWidth by animateDpAsState(
        targetValue = if (isExpanded) 204.dp else 68.dp,
        animationSpec = tween(durationMillis = 180),
        label = "railWidth"
    )

    Column(
        modifier = modifier
            .width(railWidth)
            .fillMaxHeight()
            .clip(RoundedCornerShape(tokens.pillRadius))
            .background(tokens.panelColor)
            .border(1.dp, tokens.borderColor, RoundedCornerShape(tokens.pillRadius))
            .onFocusChanged { state ->
                val focused = state.hasFocus
                if (isExpanded != focused) {
                    isExpanded = focused
                    onRailFocusChanged(focused)
                }
            }
            .verticalScroll(rememberScrollState())
            .padding(vertical = 10.dp, horizontal = 10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        // Brand emblem
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(38.dp)
                .padding(horizontal = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = if (isExpanded) Arrangement.Start else Arrangement.Center
        ) {
            androidx.compose.foundation.Image(
                painter = androidx.compose.ui.res.painterResource(id = com.luminatv.app.R.drawable.app_logo),
                contentDescription = "FluxTV",
                modifier = Modifier
                    .size(28.dp)
                    .clip(RoundedCornerShape(8.dp)),
                contentScale = androidx.compose.ui.layout.ContentScale.Fit
            )
            AnimatedVisibility(
                visible = isExpanded,
                enter = fadeIn(tween(150)),
                exit = fadeOut(tween(100))
            ) {
                Text(
                    text = "FluxTV",
                    color = LuminaColors.TextPrimary,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                    modifier = Modifier.padding(start = 10.dp)
                )
            }
        }

        Spacer(modifier = Modifier.height(6.dp))

        RailItem.entries.forEachIndexed { idx, item ->
            if (idx == 6) {
                Spacer(modifier = Modifier.height(6.dp))
            }
            val isSelected = item == selectedItem
            val itemModifier = Modifier
                .fillMaxWidth()
                .height(40.dp)
                .let { base ->
                    if (isSelected) base.focusRequester(railFocusRequester) else base
                }
                .let { base ->
                    if (rightTargetFocusRequester != null) {
                        base.focusProperties {
                            right = rightTargetFocusRequester
                        }
                    } else {
                        base
                    }
                }

            LuminaFocusSurface(
                onClick = { onSelectItem(item) },
                modifier = itemModifier,
                isSelected = isSelected,
                cornerRadius = 12.dp,
                containerColor = if (isSelected) {
                    LuminaColors.FocusElectricBlue.copy(alpha = 0.20f)
                } else {
                    Color.Transparent
                },
                focusedScale = 1.03f
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .fillMaxHeight()
                        .padding(horizontal = if (isExpanded) 12.dp else 0.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = if (isExpanded) Arrangement.Start else Arrangement.Center
                ) {
                    Icon(
                        imageVector = iconForRailItem(item),
                        contentDescription = item.label,
                        tint = if (isSelected) LuminaColors.FocusElectricBlue else LuminaColors.TextPrimary,
                        modifier = Modifier.size(21.dp)
                    )
                    AnimatedVisibility(
                        visible = isExpanded,
                        enter = fadeIn(tween(140)),
                        exit = fadeOut(tween(90))
                    ) {
                        Text(
                            text = item.label,
                            color = LuminaColors.TextPrimary,
                            fontWeight = if (isSelected) FontWeight.SemiBold else FontWeight.Medium,
                            fontSize = 14.sp,
                            maxLines = 1,
                            modifier = Modifier.padding(start = 12.dp)
                        )
                    }
                }
            }
        }
    }
}

private fun iconForRailItem(item: RailItem): ImageVector = when (item) {
    RailItem.HOME -> Icons.Rounded.Home
    RailItem.SEARCH -> Icons.Rounded.Search
    RailItem.FAVORITES -> Icons.Rounded.Favorite
    RailItem.LIVE_TV -> Icons.Rounded.LiveTv
    RailItem.MOVIES -> Icons.Rounded.Movie
    RailItem.SERIES -> Icons.Rounded.Tv
    RailItem.QR_SETUP -> Icons.Rounded.QrCode2
    RailItem.SETTINGS -> Icons.Rounded.Settings
}

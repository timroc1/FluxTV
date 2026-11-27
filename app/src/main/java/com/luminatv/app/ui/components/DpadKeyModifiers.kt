package com.luminatv.app.ui.components

import android.view.KeyEvent as AndroidKeyEvent
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type

private const val LONG_PRESS_THRESHOLD_MS = 450L

fun Key.isDpadConfirmKey(): Boolean =
    this == Key.DirectionCenter || this == Key.Enter || this == Key.NumPadEnter

fun Key.isBackKey(): Boolean =
    this == Key.Back || this == Key.Escape

/**
 * Intercepts DPAD_CENTER / ENTER long presses cleanly on Android TV remotes
 * without interfering with tv-material3 Surface's normal short-press onClick.
 */
fun Modifier.onDpadLongPress(
    enabled: Boolean = true,
    onLongPress: () -> Unit
): Modifier = composed {
    if (!enabled) return@composed this
    var downTimestampMs by remember { mutableLongStateOf(0L) }
    var longPressFired by remember { mutableLongStateOf(0L) }

    onPreviewKeyEvent { event ->
        if (!event.key.isDpadConfirmKey()) return@onPreviewKeyEvent false

        when (event.type) {
            KeyEventType.KeyDown -> {
                val nativeEvent = event.nativeKeyEvent
                if (nativeEvent.repeatCount == 0) {
                    downTimestampMs = System.currentTimeMillis()
                    longPressFired = 0L
                } else if (
                    longPressFired == 0L &&
                    (nativeEvent.isLongPress ||
                        (downTimestampMs > 0L && System.currentTimeMillis() - downTimestampMs >= LONG_PRESS_THRESHOLD_MS))
                ) {
                    longPressFired = 1L
                    onLongPress()
                    return@onPreviewKeyEvent true
                }
                false
            }

            KeyEventType.KeyUp -> {
                val elapsed = if (downTimestampMs > 0L) System.currentTimeMillis() - downTimestampMs else 0L
                val alreadyFired = longPressFired == 1L
                downTimestampMs = 0L
                longPressFired = 0L
                if (alreadyFired) {
                    true
                } else if (elapsed >= LONG_PRESS_THRESHOLD_MS) {
                    onLongPress()
                    true
                } else {
                    false
                }
            }

            else -> false
        }
    }
}

/**
 * Key handler for Full-Screen playback, supporting strict D-pad remote control mappings.
 */
fun Modifier.fullScreenPlayerKeyHandler(
    isVodMode: Boolean,
    hasModalOpen: Boolean,
    onChannelUp: () -> Unit,
    onChannelDown: () -> Unit,
    onOpenEpg: () -> Unit,
    onOpenRecentStrip: () -> Unit,
    onToggleHudOrPlayPause: () -> Unit,
    onOpenQuickActions: () -> Unit,
    onSeekForward: () -> Unit = {},
    onSeekBackward: () -> Unit = {},
    onBackPressed: () -> Unit
): Modifier = onPreviewKeyEvent { event ->
    if (event.nativeKeyEvent.action == AndroidKeyEvent.ACTION_DOWN) {
        when (event.key) {
            Key.Menu -> {
                onOpenQuickActions()
                return@onPreviewKeyEvent true
            }
            Key.Back, Key.Escape -> {
                if (event.nativeKeyEvent.repeatCount == 0) {
                    onBackPressed()
                }
                return@onPreviewKeyEvent true
            }
            else -> Unit
        }
    }

    if (hasModalOpen) {
        return@onPreviewKeyEvent false
    }

    if (event.type == KeyEventType.KeyDown && event.nativeKeyEvent.repeatCount == 0) {
        when (event.key) {
            Key.DirectionUp, Key.ChannelUp -> {
                if (!isVodMode) onChannelUp()
                return@onPreviewKeyEvent true
            }
            Key.DirectionDown, Key.ChannelDown -> {
                if (!isVodMode) onChannelDown()
                return@onPreviewKeyEvent true
            }
            Key.DirectionLeft -> {
                if (isVodMode) onSeekBackward() else onOpenEpg()
                return@onPreviewKeyEvent true
            }
            Key.DirectionRight -> {
                if (isVodMode) onSeekForward() else onOpenRecentStrip()
                return@onPreviewKeyEvent true
            }
            else -> Unit
        }
    }

    false
}

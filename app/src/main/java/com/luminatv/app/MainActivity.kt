package com.luminatv.app

import android.content.pm.ActivityInfo
import android.graphics.Color
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.core.view.WindowCompat
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import com.luminatv.app.player.Media3PlaybackController
import com.luminatv.app.player.SharedVideoSurface
import com.luminatv.app.ui.LuminaApp
import com.luminatv.app.ui.viewmodel.LuminaViewModel
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {

    private val viewModel: LuminaViewModel by viewModels {
        val app = application as LuminaApplication
        val repo = app.repository
        object : ViewModelProvider.Factory {
            @Suppress("UNCHECKED_CAST")
            override fun <T : ViewModel> create(modelClass: Class<T>): T {
                val controller = Media3PlaybackController(
                    context = applicationContext,
                    onVodProgressUpdate = { vodId, pos, dur ->
                        app.appScope.launch {
                            repo.updateVodProgress(vodId, pos, dur)
                        }
                    }
                )
                return LuminaViewModel(
                    playbackController = controller,
                    repository = repo
                ) as T
            }
        }
    }

    private val playbackController: Media3PlaybackController
        get() = viewModel.playbackController as Media3PlaybackController

    override fun onCreate(savedInstanceState: Bundle?) {
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT)
        )
        WindowCompat.setDecorFitsSystemWindows(window, false)
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        setContent {
            LuminaApp(
                viewModel = viewModel,
                onExitApp = { finish() },
                onRefreshPlaylists = { viewModel.refreshPlaylists() },
                videoSurfaceContent = { modifier, isMiniPreview ->
                    SharedVideoSurface(
                        controller = playbackController,
                        isMiniPreview = isMiniPreview,
                        modifier = modifier
                    )
                }
            )
        }
    }

    override fun onStart() {
        super.onStart()
        playbackController.onLifecycleStart()
    }

    override fun onStop() {
        super.onStop()
        playbackController.onLifecycleStop()
    }
}

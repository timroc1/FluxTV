package com.luminatv.app.ui.viewmodel

import com.luminatv.app.player.PreviewPlaybackController
import com.luminatv.app.ui.navigation.EpgColumn
import com.luminatv.app.ui.navigation.LiveOverlayMode
import com.luminatv.app.ui.navigation.MainDestination
import com.luminatv.app.ui.navigation.UiEffect
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestDispatcher
import kotlinx.coroutines.test.UnconfinedTestDispatcher
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description

@OptIn(ExperimentalCoroutinesApi::class)
class MainDispatcherRule(
    val dispatcher: TestDispatcher = UnconfinedTestDispatcher()
) : TestWatcher() {
    override fun starting(description: Description) {
        Dispatchers.setMain(dispatcher)
    }

    override fun finished(description: Description) {
        Dispatchers.resetMain()
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class LuminaViewModelNavigationTest {

    @get:Rule
    val mainDispatcherRule = MainDispatcherRule()

    @Test
    fun twoClickEpgPreviewAndFullscreenWithoutReload() = runTest {
        val controller = PreviewPlaybackController()
        val vm = LuminaViewModel(playbackController = controller, autoTickClock = false)

        vm.loadDemoPlaylist()
        val stateAfterLoad = vm.uiState.value
        assertEquals(MainDestination.LIVE_TV, stateAfterLoad.destination)
        assertEquals(LiveOverlayMode.EPG_OVERLAY, stateAfterLoad.liveOverlayMode)
        val firstChannel = stateAfterLoad.visibleChannels[0]
        val secondChannel = stateAfterLoad.visibleChannels[1]
        assertEquals(firstChannel.id, stateAfterLoad.previewingChannelId)
        val initialPrepares = controller.prepareCount

        // 1st click on a new channel loads it into Mini-Preview and stays in EPG
        vm.onChannelClickedInEpg(secondChannel)
        assertEquals(secondChannel.id, vm.uiState.value.previewingChannelId)
        assertEquals(LiveOverlayMode.EPG_OVERLAY, vm.uiState.value.liveOverlayMode)
        assertEquals(initialPrepares + 1, controller.prepareCount)

        // 2nd click on the already-previewing channel expands to Full-Screen WITHOUT reloading stream
        vm.onChannelClickedInEpg(secondChannel)
        assertEquals(LiveOverlayMode.FULLSCREEN, vm.uiState.value.liveOverlayMode)
        assertEquals(initialPrepares + 1, controller.prepareCount)
    }

    @Test
    fun strictBackSteppingAcrossEpgColumnsAndDoubleBackExit() = runTest {
        val vm = LuminaViewModel(autoTickClock = false)
        val emittedEffects = mutableListOf<UiEffect>()
        val job = launch(UnconfinedTestDispatcher(testScheduler)) {
            vm.effects.collect { emittedEffects.add(it) }
        }

        vm.loadDemoPlaylist()
        assertEquals(EpgColumn.GRID, vm.uiState.value.activeEpgColumn)

        // GRID -> GROUPS -> RAIL -> FULLSCREEN (+ toast) -> EPG(GRID) -> ...
        vm.handleBackPressed(nowMs = 1_000L)
        assertEquals(EpgColumn.GROUPS, vm.uiState.value.activeEpgColumn)

        vm.handleBackPressed(nowMs = 1_200L)
        assertEquals(EpgColumn.RAIL, vm.uiState.value.activeEpgColumn)

        vm.handleBackPressed(nowMs = 1_400L)
        assertEquals(LiveOverlayMode.FULLSCREEN, vm.uiState.value.liveOverlayMode)
        assertTrue(emittedEffects.any { it is UiEffect.ShowToast })

        // Immediate second Back from Rail scenario: simulate stepping back to Rail and pressing Back again
        vm.openEpgOverlay(EpgColumn.RAIL)
        vm.handleBackPressed(nowMs = 2_000L)
        assertTrue(emittedEffects.contains(UiEffect.ExitApp))
        job.cancel()
    }

    @Test
    fun channelSurfingChangesChannelAndOpensHud() = runTest {
        val vm = LuminaViewModel(autoTickClock = false)
        vm.loadDemoPlaylist()
        val first = vm.uiState.value.visibleChannels.first()
        vm.onChannelClickedInEpg(first) // expand to Fullscreen
        assertEquals(LiveOverlayMode.FULLSCREEN, vm.uiState.value.liveOverlayMode)

        vm.surfChannel(+1)
        val state = vm.uiState.value
        assertNotEquals(first.id, state.activeChannelId)
        assertEquals(LiveOverlayMode.HUD_VISIBLE, state.liveOverlayMode)
    }

    @Test
    fun favoriteAndHideChannelMutationsUpdateGroupsAndVisibility() = runTest {
        val vm = LuminaViewModel(autoTickClock = false)
        vm.loadDemoPlaylist()
        val target = vm.uiState.value.visibleChannels.first { !it.isFavorite }

        vm.toggleFavorite(target.id)
        assertTrue(vm.uiState.value.allChannels.first { it.id == target.id }.isFavorite)

        vm.hideChannel(target.id)
        assertFalse(vm.uiState.value.visibleChannels.any { it.id == target.id })

        vm.unhideAllChannels()
        assertTrue(vm.uiState.value.visibleChannels.any { it.id == target.id })
    }
}

package com.luminatv.app.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ChannelNameCleanerTest {

    @Test
    fun cleansCountryPrefixAndExtractsQualityBadges() {
        val cleaned = ChannelNameCleaner.clean("US| VIP: ESPN 4K UHD HEVC 60fps 5.1", enabled = true)
        assertEquals("ESPN", cleaned.displayName)
        assertTrue(cleaned.badges.containsAll(listOf(
            QualityBadge.UHD_4K,
            QualityBadge.FPS_60,
            QualityBadge.AUDIO_5_1,
            QualityBadge.HEVC
        )))
    }

    @Test
    fun cleansBracketedTagsAndPreservesChannelSubtitle() {
        val cleaned = ChannelNameCleaner.clean("[UK] Sky Sports F1 4K HDR 50fps", enabled = true)
        assertEquals("Sky Sports F1", cleaned.displayName)
        assertTrue(cleaned.badges.contains(QualityBadge.UHD_4K))
        assertTrue(cleaned.badges.contains(QualityBadge.HDR))
        assertTrue(cleaned.badges.contains(QualityBadge.FPS_50))
    }

    @Test
    fun whenDisabledPreservesRawNameWhileStillExtractingBadges() {
        val raw = "CA| HBO Signature 4K HDR 5.1"
        val result = ChannelNameCleaner.clean(raw, enabled = false)
        assertEquals(raw, result.displayName)
        assertTrue(result.badges.contains(QualityBadge.UHD_4K))
        assertTrue(result.badges.contains(QualityBadge.HDR))
        assertTrue(result.badges.contains(QualityBadge.AUDIO_5_1))
    }

    @Test
    fun neverProducesBlankTitleWhenInputOnlyHasTags() {
        val cleaned = ChannelNameCleaner.clean("VIP: 4K FHD", enabled = true)
        assertEquals("VIP: 4K FHD", cleaned.displayName)
    }
}

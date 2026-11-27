package com.luminatv.app.data.epg

import com.luminatv.app.model.EpgProgram
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class EpgTimelineIndexerTest {

    @Test
    fun indexesSixtyThousandProgramsAcrossTenThousandChannelsAndQueriesInMilliseconds() {
        val baseTime = 1_764_000_000_000L
        val programs = ArrayList<EpgProgram>(60_000)

        for (ch in 1..10_000) {
            val chId = "epg_ch_$ch"
            for (slot in 0 until 6) {
                val start = baseTime + slot * 3_600_000L
                val end = start + 3_600_000L
                programs.add(
                    EpgProgram(
                        id = "${chId}_$slot",
                        epgChannelId = chId,
                        title = "Show $ch-$slot",
                        description = "Description",
                        startTimeEpochMs = start,
                        endTimeEpochMs = end
                    )
                )
            }
        }

        val index = EpgTimelineIndexer.buildIndex(programs)
        assertEquals(10_000, index.size)

        val nowMs = baseTime + 2 * 3_600_000L + 1_200_000L // inside slot 2
        val startLookup = System.currentTimeMillis()
        var foundCount = 0
        for (ch in 1..10_000) {
            val list = index["epg_ch_$ch"].orEmpty()
            val (current, next) = EpgTimelineIndexer.findCurrentAndNext(list, nowMs)
            if (current != null && next != null) {
                foundCount++
            }
        }
        val lookupElapsedMs = System.currentTimeMillis() - startLookup

        assertEquals(10_000, foundCount)
        assertTrue("10,000 O(log P) EPG lookups took ${lookupElapsedMs}ms", lookupElapsedMs < 200L)

        val sampleList = index["epg_ch_42"].orEmpty()
        val (cur, nxt) = EpgTimelineIndexer.findCurrentAndNext(sampleList, nowMs)
        assertNotNull(cur)
        assertNotNull(nxt)
        assertEquals("Show 42-2", cur?.title)
        assertEquals("Show 42-3", nxt?.title)

        val sliced = EpgTimelineIndexer.sliceWindow(
            sortedPrograms = sampleList,
            windowStartMs = baseTime + 3_600_000L,
            windowEndMs = baseTime + 4 * 3_600_000L
        )
        assertEquals(3, sliced.size)
        assertEquals(listOf("Show 42-1", "Show 42-2", "Show 42-3"), sliced.map { it.title })
    }
}

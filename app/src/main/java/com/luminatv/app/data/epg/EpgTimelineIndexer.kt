package com.luminatv.app.data.epg

import com.luminatv.app.model.EpgProgram

/**
 * High-performance EPG timeline indexer optimized for 10,000+ channel playlists.
 * Uses binary search over sorted per-channel program lists for O(log P) lookups
 * instead of linear scanning during EPG grid rendering and live HUD updates.
 */
object EpgTimelineIndexer {

    fun buildIndex(programs: List<EpgProgram>): Map<String, List<EpgProgram>> {
        if (programs.isEmpty()) return emptyMap()
        val grouped = HashMap<String, MutableList<EpgProgram>>(programs.size / 4 + 16)
        for (p in programs) {
            grouped.getOrPut(p.epgChannelId) { ArrayList(8) }.add(p)
        }
        grouped.values.forEach { list ->
            if (list.size > 1) {
                list.sortBy { it.startTimeEpochMs }
            }
        }
        return grouped
    }

    fun findCurrentAndNext(
        sortedPrograms: List<EpgProgram>,
        nowMs: Long
    ): Pair<EpgProgram?, EpgProgram?> {
        if (sortedPrograms.isEmpty()) return null to null

        val idx = firstIndexEndingAfter(sortedPrograms, nowMs)
        if (idx >= sortedPrograms.size) return null to null

        val candidate = sortedPrograms[idx]
        return if (candidate.startTimeEpochMs <= nowMs && nowMs < candidate.endTimeEpochMs) {
            val next = sortedPrograms.getOrNull(idx + 1)
            candidate to next
        } else {
            // Current time sits in a gap before candidate
            null to candidate
        }
    }

    fun sliceWindow(
        sortedPrograms: List<EpgProgram>,
        windowStartMs: Long,
        windowEndMs: Long
    ): List<EpgProgram> {
        if (sortedPrograms.isEmpty() || windowEndMs <= windowStartMs) return emptyList()

        val firstIdx = firstIndexEndingAfter(sortedPrograms, windowStartMs)
        if (firstIdx >= sortedPrograms.size) return emptyList()

        val result = ArrayList<EpgProgram>(8)
        for (i in firstIdx until sortedPrograms.size) {
            val prog = sortedPrograms[i]
            if (prog.startTimeEpochMs >= windowEndMs) break
            result.add(prog)
        }
        return result
    }

    private fun firstIndexEndingAfter(sortedPrograms: List<EpgProgram>, thresholdMs: Long): Int {
        var lo = 0
        var hi = sortedPrograms.size
        while (lo < hi) {
            val mid = (lo + hi) ushr 1
            if (sortedPrograms[mid].endTimeEpochMs <= thresholdMs) {
                lo = mid + 1
            } else {
                hi = mid
            }
        }
        return lo
    }
}

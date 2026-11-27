package com.luminatv.app.data.epg

import com.luminatv.app.model.ChannelNameCleaner
import com.luminatv.app.model.Channel
import com.luminatv.app.model.EpgProgram

enum class NbaMatchKind {
    NBA,
    BROADCAST,
    SPORTS
}

data class RankedNbaChannel(
    val channel: Channel,
    val displayName: String,
    val currentProgram: EpgProgram?,
    val matchKind: NbaMatchKind,
    val badgeLabel: String,
    val score: Int
)

object NbaChannelSelector {

    private val DIRECT_NBA_RE = Regex("""\b(nba|nba\s*tv|nba\s*pass|league\s*pass|basketball)\b""", RegexOption.IGNORE_CASE)
    private val LEAGUE_PASS_RE = Regex("""league\s*pass|nba\s*\d+""", RegexOption.IGNORE_CASE)
    private val NBA_TV_RE = Regex("""nba\s*tv""", RegexOption.IGNORE_CASE)
    private val NBA_TEAM_RE = Regex(
        """\b(lakers|celtics|warriors|knicks|heat|bulls|nuggets|mavericks|mavs|bucks|76ers|sixers|suns|clippers|thunder|spurs|nets|rockets|grizzlies|timberwolves|wolves|cavaliers|cavs|pacers|magic|hawks|raptors|pistons|kings|pelicans|blazers|jazz|hornets|wizards)\b""",
        RegexOption.IGNORE_CASE
    )
    private val NBA_BROADCAST_RE = Regex(
        """\b(espn\s*2?|tnt|abc|tsn\s*[1-5]?|sportsnet|msg|yes\s*network|spectrum\s*sportsnet|fanduel\s*sports|bally\s*sports|nbc\s*sports|altitude|nesn|marquee|monumental)\b""",
        RegexOption.IGNORE_CASE
    )
    private val SPORTS_GROUP_RE = Regex("""\b(sport|sports|nba|basketball|espn|ppv|live\s*event)\b""", RegexOption.IGNORE_CASE)
    private val UHD_RE = Regex("""\b(4k|uhd|2160p)\b""", RegexOption.IGNORE_CASE)
    private val FHD_RE = Regex("""\b(fhd|1080p)\b""", RegexOption.IGNORE_CASE)
    private val HD_RE = Regex("""\b(hd|720p)\b""", RegexOption.IGNORE_CASE)
    private val FPS60_RE = Regex("""\b60\s*fps\b""", RegexOption.IGNORE_CASE)
    private val VIP_RE = Regex("""\b(vip|raw)\b""", RegexOption.IGNORE_CASE)
    private val US_PREFIX_RE = Regex("""^\s*(us|usa|en)[\s|:_-]""", RegexOption.IGNORE_CASE)

    fun selectTopNbaLiveChannels(
        channels: List<Channel>,
        programsByEpgId: Map<String, List<EpgProgram>>,
        nowMs: Long,
        autoClean: Boolean,
        limit: Int = 12
    ): List<RankedNbaChannel> {
        val scored = mutableListOf<RankedNbaChannel>()

        for (ch in channels) {
            if (ch.isHidden) continue

            val raw = ch.rawName
            val group = ch.groupTitle
            val combined = "$raw $group"
            val currentProgram = EpgTimelineIndexer.findCurrentAndNext(
                programsByEpgId[ch.epgChannelId].orEmpty(),
                nowMs
            ).first
            val progText = currentProgram?.let { "${it.title} ${it.description}" }.orEmpty()

            var score = 0
            var matchKind: NbaMatchKind? = null
            var badgeLabel = "NBA LIVE"

            when {
                DIRECT_NBA_RE.containsMatchIn(combined) -> {
                    score += 110
                    matchKind = NbaMatchKind.NBA
                    when {
                        LEAGUE_PASS_RE.containsMatchIn(combined) -> {
                            score += 12
                            badgeLabel = "LEAGUE PASS"
                        }
                        NBA_TV_RE.containsMatchIn(combined) -> {
                            score += 18
                            badgeLabel = "NBA TV"
                        }
                        else -> badgeLabel = "NBA LIVE"
                    }
                }
                NBA_TEAM_RE.containsMatchIn(combined) -> {
                    score += 88
                    matchKind = NbaMatchKind.NBA
                    badgeLabel = "NBA TEAM"
                }
                DIRECT_NBA_RE.containsMatchIn(progText) || NBA_TEAM_RE.containsMatchIn(progText) -> {
                    score += 82
                    matchKind = NbaMatchKind.NBA
                    badgeLabel = "ON AIR NOW"
                }
                NBA_BROADCAST_RE.containsMatchIn(raw) -> {
                    score += 62
                    matchKind = NbaMatchKind.BROADCAST
                    badgeLabel = "NBA NETWORK"
                }
                SPORTS_GROUP_RE.containsMatchIn(group) -> {
                    score += 24
                    matchKind = NbaMatchKind.SPORTS
                    badgeLabel = "LIVE SPORTS"
                }
            }

            if (matchKind == null) continue

            score += when {
                UHD_RE.containsMatchIn(raw) -> 14
                FHD_RE.containsMatchIn(raw) -> 9
                HD_RE.containsMatchIn(raw) -> 4
                else -> 0
            }
            if (FPS60_RE.containsMatchIn(raw)) score += 6
            if (VIP_RE.containsMatchIn(raw)) score += 3
            if (ch.isFavorite) score += 10
            if (US_PREFIX_RE.containsMatchIn(raw)) score += 5

            val cleaned = ChannelNameCleaner.clean(raw, autoClean)
            scored.add(
                RankedNbaChannel(
                    channel = ch,
                    displayName = cleaned.displayName,
                    currentProgram = currentProgram,
                    matchKind = matchKind,
                    badgeLabel = badgeLabel,
                    score = score
                )
            )
        }

        scored.sortWith(compareByDescending<RankedNbaChannel> { it.score }.thenBy { it.channel.number })

        val nbaAndNetworks = scored.filter { it.matchKind != NbaMatchKind.SPORTS }
        return if (nbaAndNetworks.size >= minOf(limit, 6)) {
            nbaAndNetworks.take(limit)
        } else {
            scored.take(limit)
        }
    }
}

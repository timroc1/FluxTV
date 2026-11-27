package com.luminatv.app.data.mock

import com.luminatv.app.model.Channel
import com.luminatv.app.model.EpgProgram
import com.luminatv.app.model.PlaylistSource
import com.luminatv.app.model.PlaylistType
import com.luminatv.app.model.VodItem
import com.luminatv.app.model.VodType
import java.util.Calendar

data class DemoBundle(
    val playlist: PlaylistSource,
    val channels: List<Channel>,
    val programs: List<EpgProgram>,
    val vodItems: List<VodItem>
)

object DemoPlaylistProvider {

    const val DEMO_PLAYLIST_ID = "demo-playlist-1"

    // Public legal adaptive test streams for immediate Media3 playback in Phase 2+
    private const val STREAM_BIG_BUCK_BUNNY = "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8"
    private const val STREAM_TEARS_OF_STEEL = "https://demo.unified-streaming.com/k8s/features/stable/video/tears-of-steel/tears-of-steel.ism/.m3u8"
    private const val STREAM_APPLE_BIPBOP = "https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_fmp4/master.m3u8"
    private const val STREAM_SINTEL_DASH = "https://bitmovin-a.akamaihd.net/content/MI201109210084_1/mpds/f08e80da-bf1d-4e3d-8899-f0f6155f6efa.mpd"
    private const val STREAM_ANGEL_ONE = "https://storage.googleapis.com/shaka-demo-assets/angel-one-hls/hls.m3u8"
    private const val STREAM_SYNTHETIC_MP4 = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4"
    private const val STREAM_ELEPHANTS_MP4 = "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4"

    fun buildDemoBundle(nowMs: Long = System.currentTimeMillis()): DemoBundle {
        val channels = listOf(
            Channel("ch_nba", DEMO_PLAYLIST_ID, 101, "US| VIP: NBA TV 4K UHD 60fps", "NBA Live", STREAM_ANGEL_ONE, isFavorite = true),
            Channel("ch_nba_lp1", DEMO_PLAYLIST_ID, 102, "US| NBA League Pass 1: Lakers vs Celtics FHD 60fps", "NBA Live", STREAM_BIG_BUCK_BUNNY, isFavorite = true),
            Channel("ch_espn", DEMO_PLAYLIST_ID, 103, "US| VIP: ESPN NBA Live 4K UHD HEVC 60fps 5.1", "NBA Live", STREAM_BIG_BUCK_BUNNY, isFavorite = true),
            Channel("ch_tnt_nba", DEMO_PLAYLIST_ID, 104, "US| TNT NBA Tip-Off FHD 60fps 5.1", "NBA Live", STREAM_TEARS_OF_STEEL, isFavorite = true),
            Channel("ch_nba_lp2", DEMO_PLAYLIST_ID, 105, "US| NBA League Pass 2: Warriors vs Nuggets FHD 60fps", "NBA Live", STREAM_APPLE_BIPBOP),
            Channel("ch_abc_nba", DEMO_PLAYLIST_ID, 106, "US| ABC NBA Primetime FHD 60fps", "NBA Live", STREAM_ANGEL_ONE),
            Channel("ch_f1", DEMO_PLAYLIST_ID, 107, "[UK] Sky Sports F1 4K HDR 50fps", "Sports", STREAM_TEARS_OF_STEEL, isFavorite = true),
            Channel("ch_dazn", DEMO_PLAYLIST_ID, 108, "RAW: DAZN Combat HD", "Sports", STREAM_APPLE_BIPBOP),

            Channel("ch_skynews", DEMO_PLAYLIST_ID, 201, "[UK] Sky News FHD", "News", STREAM_APPLE_BIPBOP, isFavorite = true),
            Channel("ch_bbc", DEMO_PLAYLIST_ID, 202, "UK: BBC World News HD", "News", STREAM_BIG_BUCK_BUNNY),
            Channel("ch_bloomberg", DEMO_PLAYLIST_ID, 203, "US| Bloomberg TV 4K", "News", STREAM_TEARS_OF_STEEL),
            Channel("ch_euronews", DEMO_PLAYLIST_ID, 204, "EU| Euronews Live HD", "News", STREAM_ANGEL_ONE),

            Channel("ch_hbo", DEMO_PLAYLIST_ID, 301, "US| VIP: HBO Signature 4K HDR 5.1", "Movies", STREAM_TEARS_OF_STEEL, isFavorite = true),
            Channel("ch_cinema", DEMO_PLAYLIST_ID, 302, "CA| Lumina Cinema Premiere 4K Atmos", "Movies", STREAM_SINTEL_DASH),
            Channel("ch_scifi", DEMO_PLAYLIST_ID, 303, "US| SyFy Action FHD HEVC", "Movies", STREAM_SYNTHETIC_MP4),

            Channel("ch_natgeo", DEMO_PLAYLIST_ID, 401, "VIP: National Geographic 4K HDR", "Documentary", STREAM_BIG_BUCK_BUNNY, isFavorite = true),
            Channel("ch_discovery", DEMO_PLAYLIST_ID, 402, "US| Discovery Science FHD 60fps", "Documentary", STREAM_ELEPHANTS_MP4),
            Channel("ch_planet", DEMO_PLAYLIST_ID, 403, "[UK] Earth Horizon 4K AV1", "Documentary", STREAM_ANGEL_ONE),

            Channel("ch_fx", DEMO_PLAYLIST_ID, 501, "US| FX Originals FHD 5.1", "Entertainment", STREAM_TEARS_OF_STEEL),
            Channel("ch_comedy", DEMO_PLAYLIST_ID, 502, "US| Comedy Central HD", "Entertainment", STREAM_APPLE_BIPBOP),
            Channel("ch_anime", DEMO_PLAYLIST_ID, 503, "JP| Anime Pulse 1080p 60fps", "Entertainment", STREAM_BIG_BUCK_BUNNY),

            Channel("ch_mtv", DEMO_PLAYLIST_ID, 601, "VIP: Acoustic Sessions 4K 5.1", "Music", STREAM_ANGEL_ONE),
            Channel("ch_lofi", DEMO_PLAYLIST_ID, 602, "RAW: Neon Beats Lounge HD", "Music", STREAM_APPLE_BIPBOP)
        )

        val programs = generateContiguousEpg(channels, nowMs)
        val vodItems = buildDemoVodItems(nowMs)

        val playlist = PlaylistSource(
            id = DEMO_PLAYLIST_ID,
            name = "Lumina Demo Showcase",
            type = PlaylistType.DEMO,
            sourceUrl = "demo://luminatv.showcase",
            channelCount = channels.size,
            vodCount = vodItems.size,
            lastSyncedEpochMs = nowMs
        )

        return DemoBundle(
            playlist = playlist,
            channels = channels,
            programs = programs,
            vodItems = vodItems
        )
    }

    private fun generateContiguousEpg(channels: List<Channel>, nowMs: Long): List<EpgProgram> {
        val cal = Calendar.getInstance().apply {
            timeInMillis = nowMs
            set(Calendar.MINUTE, if (get(Calendar.MINUTE) >= 30) 30 else 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val anchorStart = cal.timeInMillis - 60 * 60_000L // 1 hour before current half-hour slot
        val slotTemplates = mapOf(
            "NBA Live" to listOf(
                "NBA Tip-Off Live Studio" to "Pre-game matchups, injury reports, and starting five breakdowns.",
                "NBA Primetime Live Game" to "Live hardwood action in crisp 60fps with courtside commentary.",
                "NBA GameTime & Post-Game" to "Instant highlights, box score analysis, and locker room interviews.",
                "Inside the NBA Live" to "Hall of Fame analysts break down tonight's biggest dunks and clutch plays."
            ),
            "Sports" to listOf(
                "Pre-Game Tactical Breakdown" to "Studio analysts preview matchups, lineups, and key tactical battles.",
                "Championship Live Matchday" to "Live stadium broadcast with multi-angle 4K telemetry and commentary.",
                "Post-Match Press & Highlights" to "Immediate reactions from coaches, players, and extended highlight reels.",
                "Trackside Telemetry Special" to "Deep dive into aerodynamics, pit strategy, and sector splits.",
                "SportsCenter Midnight Edition" to "Complete wrap-up of scores, transfers, and top plays."
            ),
            "News" to listOf(
                "Global Morning Briefing" to "Live reports from bureaus across London, New York, and Tokyo.",
                "Markets & Tech Live" to "Real-time equity tracking, semiconductor updates, and central bank watch.",
                "World Tonight Special Report" to "In-depth investigative reporting on international affairs.",
                "Prime Debate & Analysis" to "Policy experts examine the top headlines of the day.",
                "Overnight Wire" to "Continuous breaking updates and weather tracking."
            ),
            "Movies" to listOf(
                "Tears of Steel (Director's Cut)" to "In a futuristic Amsterdam, warriors and scientists battle to rescue the city from robots.",
                "Sintel: The Dragon's Quest" to "A lone wanderer crosses dangerous realms searching for her lost companion.",
                "Midnight Sci-Fi Showcase" to "Feature presentation mastered in HDR with spatial 5.1 surround sound.",
                "Behind the Frame: Cinematography" to "How anamorphic lenses and practical lighting shaped modern cinema."
            ),
            "Documentary" to listOf(
                "Deep Ocean Bioluminescence" to "Submersibles explore hydrothermal vents two miles beneath the Pacific.",
                "Wild Horizons: Alpine Peaks" to "Following snow leopards and golden eagles across high-altitude ridges.",
                "Orbital Engineering" to "Inside next-generation reusable rockets and deep-space telescopes.",
                "Ancient Megastructures" to "LiDAR scans uncover hidden cities beneath dense rainforest canopies."
            ),
            "Entertainment" to listOf(
                "The Late Studio Session" to "Live interviews, sketch comedy, and musical guests.",
                "Neon Drift: Episode 4" to "A courier uncovers a syndicate conspiracy across rain-soaked skyscrapers.",
                "Stand-Up Underground" to "Uncut sets from rising international comedy headliners.",
                "Culinary Night Markets" to "Exploring street food traditions from Osaka to Mexico City."
            ),
            "Music" to listOf(
                "Unplugged in Reykjavik" to "Intimate acoustic live concert recorded in 4K with spatial audio.",
                "Synthwave Sunset Mix" to "Curated electronic visuals and analog synth performances.",
                "Jazz at Blue Note" to "Classic quartet improvisations captured live on stage."
            )
        )

        val durationsMin = listOf(45, 60, 45, 90, 60, 60)
        val result = ArrayList<EpgProgram>(channels.size * 7)

        channels.forEachIndexed { chIdx, channel ->
            val templates = slotTemplates[channel.groupTitle] ?: slotTemplates.getValue("Entertainment")
            var cursorMs = anchorStart + ((chIdx % 3) * 15 - 15) * 60_000L
            for (slotIdx in 0 until 7) {
                val durMin = durationsMin[(chIdx + slotIdx) % durationsMin.size]
                val endMs = cursorMs + durMin * 60_000L
                val (title, desc) = templates[(chIdx + slotIdx) % templates.size]
                result += EpgProgram(
                    id = "${channel.id}_epg_$slotIdx",
                    epgChannelId = channel.epgChannelId,
                    title = title,
                    description = desc,
                    startTimeEpochMs = cursorMs,
                    endTimeEpochMs = endMs,
                    category = channel.groupTitle
                )
                cursorMs = endMs
            }
        }
        return result
    }

    private fun buildDemoVodItems(nowMs: Long): List<VodItem> = listOf(
        VodItem(
            id = "vod_tears_of_steel",
            playlistId = DEMO_PLAYLIST_ID,
            title = "Tears of Steel",
            type = VodType.MOVIE,
            genre = "Sci-Fi",
            year = 2024,
            rating = "8.4",
            durationLabel = "1h 42m",
            durationMs = 6_120_000L,
            synopsis = "In a dystopian near-future Amsterdam, a team of resistance engineers faces an artificial intelligence uprising to rewrite a broken past.",
            streamUrl = STREAM_TEARS_OF_STEEL,
            addedEpochMs = nowMs - 1 * 86_400_000L,
            resumePositionMs = 2_450_000L,
            accentColorHex = 0xFF1D4ED8
        ),
        VodItem(
            id = "vod_big_buck_bunny",
            playlistId = DEMO_PLAYLIST_ID,
            title = "Big Buck Bunny",
            type = VodType.MOVIE,
            genre = "Animation",
            year = 2025,
            rating = "8.1",
            durationLabel = "1h 18m",
            durationMs = 4_680_000L,
            synopsis = "A gentle giant of the forest is pushed to his limit when three mischievous rodents disrupt his peaceful meadow.",
            streamUrl = STREAM_BIG_BUCK_BUNNY,
            addedEpochMs = nowMs - 2 * 86_400_000L,
            resumePositionMs = 1_120_000L,
            accentColorHex = 0xFF047857
        ),
        VodItem(
            id = "vod_angel_one",
            playlistId = DEMO_PLAYLIST_ID,
            title = "Angel One Chronicles",
            type = VodType.SERIES,
            genre = "Sci-Fi",
            year = 2026,
            rating = "8.9",
            durationLabel = "3 Seasons",
            durationMs = 3_240_000L,
            synopsis = "A deep-space diplomatic vessel navigates uncharted sectors where political intrigue collides with alien anomalies.",
            streamUrl = STREAM_ANGEL_ONE,
            addedEpochMs = nowMs - 3_600_000L,
            resumePositionMs = 980_000L,
            accentColorHex = 0xFF6D28D9
        ),
        VodItem(
            id = "vod_sintel",
            playlistId = DEMO_PLAYLIST_ID,
            title = "Sintel: Path of Ember",
            type = VodType.MOVIE,
            genre = "Action",
            year = 2025,
            rating = "8.6",
            durationLabel = "1h 54m",
            durationMs = 6_840_000L,
            synopsis = "Armed only with a weathered staff, a solitary traveler braves frozen peaks and desert ruins in pursuit of a stolen dragon.",
            streamUrl = STREAM_SINTEL_DASH,
            addedEpochMs = nowMs - 3 * 86_400_000L,
            resumePositionMs = 0L,
            accentColorHex = 0xFFB45309
        ),
        VodItem(
            id = "vod_for_bigger_blazes",
            playlistId = DEMO_PLAYLIST_ID,
            title = "Velocity Drift",
            type = VodType.MOVIE,
            genre = "Action",
            year = 2025,
            rating = "7.9",
            durationLabel = "1h 48m",
            durationMs = 6_480_000L,
            synopsis = "Underground night racers in Tokyo face off in an all-or-nothing mountain pass tournament.",
            streamUrl = STREAM_SYNTHETIC_MP4,
            addedEpochMs = nowMs - 4 * 86_400_000L,
            resumePositionMs = 0L,
            accentColorHex = 0xFFBE123C
        ),
        VodItem(
            id = "vod_elephants_dream",
            playlistId = DEMO_PLAYLIST_ID,
            title = "Clockwork Metropolis",
            type = VodType.MOVIE,
            genre = "Documentary",
            year = 2024,
            rating = "8.2",
            durationLabel = "1h 32m",
            durationMs = 5_520_000L,
            synopsis = "Inside the surreal mechanical architecture and visionary soundscapes that inspired modern industrial cinema.",
            streamUrl = STREAM_ELEPHANTS_MP4,
            addedEpochMs = nowMs - 5 * 86_400_000L,
            resumePositionMs = 0L,
            accentColorHex = 0xFF0F766E
        ),
        VodItem(
            id = "vod_bipbop_doc",
            playlistId = DEMO_PLAYLIST_ID,
            title = "Signal & Horizon",
            type = VodType.MOVIE,
            genre = "Documentary",
            year = 2026,
            rating = "8.7",
            durationLabel = "1h 25m",
            durationMs = 5_100_000L,
            synopsis = "How ultra-low-latency broadcast networks bring live global events from stadiums to living rooms in milliseconds.",
            streamUrl = STREAM_APPLE_BIPBOP,
            addedEpochMs = nowMs - 7_200_000L,
            resumePositionMs = 0L,
            accentColorHex = 0xFF0369A1
        ),
        VodItem(
            id = "vod_neon_protocol",
            playlistId = DEMO_PLAYLIST_ID,
            title = "Neon Protocol",
            type = VodType.SERIES,
            genre = "Action",
            year = 2026,
            rating = "9.1",
            durationLabel = "2 Seasons",
            durationMs = 3_000_000L,
            synopsis = "An ex-cryptographer races across Europe to stop an encrypted satellite network from falling into rogue hands.",
            streamUrl = STREAM_TEARS_OF_STEEL,
            addedEpochMs = nowMs - 12 * 3_600_000L,
            resumePositionMs = 600_000L,
            accentColorHex = 0xFF4338CA
        ),
        VodItem(
            id = "vod_arctic_pulse",
            playlistId = DEMO_PLAYLIST_ID,
            title = "Arctic Pulse",
            type = VodType.SERIES,
            genre = "Documentary",
            year = 2025,
            rating = "8.8",
            durationLabel = "1 Season",
            durationMs = 2_880_000L,
            synopsis = "A year-long expedition following polar researchers and wildlife along the shifting ice shelves of Svalbard.",
            streamUrl = STREAM_BIG_BUCK_BUNNY,
            addedEpochMs = nowMs - 2 * 86_400_000L,
            resumePositionMs = 0L,
            accentColorHex = 0xFF0284C7
        ),
        VodItem(
            id = "vod_quantum_echo",
            playlistId = DEMO_PLAYLIST_ID,
            title = "Quantum Echo",
            type = VodType.SERIES,
            genre = "Sci-Fi",
            year = 2026,
            rating = "8.5",
            durationLabel = "4 Seasons",
            durationMs = 3_120_000L,
            synopsis = "Every 72 hours, a research station receives radio transmissions from an alternate timeline.",
            streamUrl = STREAM_APPLE_BIPBOP,
            addedEpochMs = nowMs - 6 * 86_400_000L,
            resumePositionMs = 0L,
            accentColorHex = 0xFF7C3AED
        )
    )
}

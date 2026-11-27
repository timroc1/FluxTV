package com.luminatv.app.model

data class CleanedChannelTitle(
    val displayName: String,
    val badges: List<QualityBadge>
)

object ChannelNameCleaner {

    private val leadingBracketPrefixRegex = Regex(
        """^\s*(\[[A-Za-z0-9._\-\s]{1,12}]|\([A-Za-z0-9._\-\s]{1,12}\)|\|[A-Za-z0-9._\-\s]{1,12}\|)\s*[:|\-•]*\s*"""
    )

    private val leadingCountryOrProviderTagRegex = Regex(
        """^\s*(?:US|UK|CA|AU|DE|FR|ES|IT|NL|PT|BR|MX|IN|VIP|RAW|FHD|UHD|4K|HD|SD|HEVC|H265|H\.265|LIVE|TV|CH|PRIME|PRO|PPV|BACK|BACKUP)\s*(?:\||:|//|-|>|•)\s*""",
        RegexOption.IGNORE_CASE
    )

    private val bracketedQualityRegex = Regex(
        """\s*[\[(]\s*(?:4K|UHD|2160P|FHD|1080P|HD|720P|SD|480P|HDR10\+?|HDR|DV|DOLBY\s*VISION|HEVC|H\.?265|H\.?264|AVC|AV1|60\s*FPS|50\s*FPS|5\.1|ATMOS|RAW|VIP|BACKUP|MULTI-?SUB)\s*[\])]\s*""",
        RegexOption.IGNORE_CASE
    )

    private val trailingOrInlineQualityRegex = Regex(
        """(?:^|\s|\||/|•|-)(?:4K|UHD|2160P|FHD|1080P|HD|720P|SD|480P|HDR10\+?|HDR|DV|HEVC|H\.?265|H\.?264|AV1|60\s*FPS|50\s*FPS|5\.1|ATMOS|VIP|RAW)(?=$|\s|\||/|•|-)""",
        RegexOption.IGNORE_CASE
    )

    private val multiWhitespaceRegex = Regex("""\s{2,}""")
    private val strayEdgeSeparatorsRegex = Regex("""^[\s|\-:•/]+|[\s|\-:•/]+$""")

    fun clean(rawName: String, enabled: Boolean = true): CleanedChannelTitle {
        val trimmed = rawName.trim()
        val badges = extractBadges(trimmed)
        if (!enabled || trimmed.isEmpty()) {
            return CleanedChannelTitle(displayName = trimmed, badges = badges)
        }

        var working = trimmed

        // Strip repeated leading tags such as "US| VIP: [4K] ESPN ..."
        repeat(5) {
            val next = working
                .replace(leadingBracketPrefixRegex, "")
                .replace(leadingCountryOrProviderTagRegex, "")
                .trim()
            if (next == working) return@repeat
            working = next
        }

        // Remove bracketed and inline technical tags
        working = working
            .replace(bracketedQualityRegex, " ")
            .replace(trailingOrInlineQualityRegex, " ")
            .replace(strayEdgeSeparatorsRegex, "")
            .replace(multiWhitespaceRegex, " ")
            .trim()

        val finalTitle = if (working.isBlank()) trimmed else working
        return CleanedChannelTitle(
            displayName = finalTitle,
            badges = badges
        )
    }

    fun extractBadges(rawName: String): List<QualityBadge> {
        if (rawName.isBlank()) return emptyList()
        val upper = rawName.uppercase()
        val result = mutableListOf<QualityBadge>()

        when {
            containsToken(upper, "4K") || containsToken(upper, "UHD") || containsToken(upper, "2160P") ->
                result += QualityBadge.UHD_4K
            containsToken(upper, "FHD") || containsToken(upper, "1080P") ->
                result += QualityBadge.FHD
            containsToken(upper, "HD") || containsToken(upper, "720P") ->
                result += QualityBadge.HD
            containsToken(upper, "SD") || containsToken(upper, "480P") ->
                result += QualityBadge.SD
        }

        if (containsToken(upper, "HDR") || containsToken(upper, "HDR10") || containsToken(upper, "HDR10+") || containsToken(upper, "DV")) {
            result += QualityBadge.HDR
        }
        when {
            Regex("""\b60\s*FPS\b""").containsMatchIn(upper) -> result += QualityBadge.FPS_60
            Regex("""\b50\s*FPS\b""").containsMatchIn(upper) -> result += QualityBadge.FPS_50
        }
        if (upper.contains("5.1")) {
            result += QualityBadge.AUDIO_5_1
        }
        if (containsToken(upper, "ATMOS")) {
            result += QualityBadge.ATMOS
        }
        if (containsToken(upper, "HEVC") || containsToken(upper, "H265") || upper.contains("H.265")) {
            result += QualityBadge.HEVC
        }
        if (containsToken(upper, "AV1")) {
            result += QualityBadge.AV1
        }
        return result.distinct()
    }

    private fun containsToken(upperInput: String, token: String): Boolean {
        val escaped = Regex.escape(token)
        return Regex("""(^|[^A-Z0-9])$escaped($|[^A-Z0-9])""").containsMatchIn(upperInput)
    }
}

import { Channel, EpgProgram, QualityBadge } from './types';
import { cleanChannelName } from './channelNameCleaner';
import { findCurrentAndNext } from './epgIndexer';

export type NbaMatchKind = 'nba' | 'broadcast' | 'sports';

export interface RankedNbaChannel {
  channel: Channel;
  displayName: string;
  badges: QualityBadge[];
  currentProgram: EpgProgram | null;
  matchKind: NbaMatchKind;
  badgeLabel: string;
  score: number;
}

const DIRECT_NBA_RE = /\b(nba|nba\s*tv|nba\s*pass|league\s*pass|basketball)\b/i;
const NBA_TEAM_RE =
  /\b(lakers|celtics|warriors|knicks|heat|bulls|nuggets|mavericks|mavs|bucks|76ers|sixers|suns|clippers|thunder|spurs|nets|rockets|grizzlies|timberwolves|wolves|cavaliers|cavs|pacers|magic|hawks|raptors|pistons|kings|pelicans|blazers|jazz|hornets|wizards)\b/i;
const PURE_SPORTS_NETWORK_RE =
  /\b(espn\s*2?|tnt\s*sports|tsn\s*[1-5]?|sportsnet|msg\s*(?:network|sports|2)?|yes\s*network|spectrum\s*sportsnet|fanduel\s*sports|bally\s*sports|nbc\s*sports|altitude\s*sports|nesn|marquee\s*sports|monumental\s*sports)\b/i;
const GENERAL_NBA_NETWORK_RE = /\b(tnt|abc)\b/i;
const SPORTS_GROUP_RE = /\b(sport|sports|nba|basketball|espn|ppv|live\s*event|league\s*pass)\b/i;
const MATCHUP_HINT_RE = /\b(vs\.?|@|live|game|sports?)\b/i;

export function selectTopNbaLiveChannels(
  channels: Channel[],
  hiddenIds: Set<string>,
  favoriteIds: Set<string>,
  programsByEpgId: Map<string, EpgProgram[]>,
  nowMs: number,
  autoClean: boolean,
  limit = 12
): RankedNbaChannel[] {
  const scored: RankedNbaChannel[] = [];

  for (let i = 0; i < channels.length; i++) {
    const ch = channels[i];
    if (hiddenIds.has(ch.id) || ch.isHidden) continue;

    const raw = ch.rawName || '';
    const group = ch.groupTitle || '';
    const combined = `${raw} ${group}`;
    const epgList = programsByEpgId.get(ch.epgChannelId) || [];
    const [currentProgram] = findCurrentAndNext(epgList, nowMs);
    const progText = currentProgram ? `${currentProgram.title} ${currentProgram.description}` : '';

    let score = 0;
    let matchKind: NbaMatchKind | null = null;
    let badgeLabel = 'NBA LIVE';
    const isSportsGroup = SPORTS_GROUP_RE.test(group);

    if (DIRECT_NBA_RE.test(combined)) {
      score += 110;
      matchKind = 'nba';
      if (/league\s*pass|nba\s*\d+/i.test(combined)) {
        score += 12;
        badgeLabel = 'LEAGUE PASS';
      } else if (/nba\s*tv/i.test(combined)) {
        score += 18;
        badgeLabel = 'NBA TV';
      } else {
        badgeLabel = 'NBA LIVE';
      }
    } else if (NBA_TEAM_RE.test(raw) && (isSportsGroup || MATCHUP_HINT_RE.test(raw))) {
      score += 88;
      matchKind = 'nba';
      badgeLabel = 'NBA TEAM';
    } else if (DIRECT_NBA_RE.test(progText)) {
      score += 82;
      matchKind = 'nba';
      badgeLabel = 'ON AIR NOW';
    } else if (PURE_SPORTS_NETWORK_RE.test(raw)) {
      score += 62;
      matchKind = 'broadcast';
      badgeLabel = 'NBA NETWORK';
    } else if (GENERAL_NBA_NETWORK_RE.test(raw) && isSportsGroup) {
      score += 58;
      matchKind = 'broadcast';
      badgeLabel = 'NBA NETWORK';
    } else if (isSportsGroup) {
      score += 24;
      matchKind = 'sports';
      badgeLabel = 'LIVE SPORTS';
    }

    if (!matchKind) continue;

    // Quality & user preference boosts
    if (/\b(4k|uhd|2160p)\b/i.test(raw)) score += 14;
    else if (/\b(fhd|1080p)\b/i.test(raw)) score += 9;
    else if (/\b(hd|720p)\b/i.test(raw)) score += 4;

    if (/\b60\s*fps\b/i.test(raw)) score += 6;
    if (/\b(vip|raw)\b/i.test(raw)) score += 3;
    if (favoriteIds.has(ch.id) || ch.isFavorite) score += 10;

    // Slight preference for US/English feeds when ties occur
    if (/^\s*(us|usa|en)[\s|:_-]/i.test(raw)) score += 5;

    const cleaned = cleanChannelName(raw, autoClean);
    scored.push({
      channel: ch,
      displayName: cleaned.displayName,
      badges: cleaned.badges,
      currentProgram,
      matchKind,
      badgeLabel,
      score
    });
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.channel.number - b.channel.number;
  });

  // Prefer direct NBA + NBA broadcast networks; backfill with general sports only if needed
  const nbaAndNetworks = scored.filter((item) => item.matchKind !== 'sports');
  if (nbaAndNetworks.length >= Math.min(limit, 6)) {
    return nbaAndNetworks.slice(0, limit);
  }
  return scored.slice(0, limit);
}

import React, { useDeferredValue, useMemo } from 'react';
import { Film, Search } from 'lucide-react';
import { cleanChannelName } from '../core/channelNameCleaner';
import { Channel, RailItem, VodItem } from '../core/types';
import { CollapsibleLeftRail } from '../components/CollapsibleLeftRail';
import { ChannelLogo, QualityBadgeRow } from '../components/QualityBadges';

interface Props {
  query: string;
  channels: Channel[];
  hiddenIds: Set<string>;
  vodItems: VodItem[];
  autoClean: boolean;
  onQueryChange: (q: string) => void;
  onSelectRailItem: (item: RailItem) => void;
  onSelectChannel: (ch: Channel) => void;
  onSelectVod: (vod: VodItem) => void;
}

export const SearchScreen: React.FC<Props> = ({
  query,
  channels,
  hiddenIds,
  vodItems,
  autoClean,
  onQueryChange,
  onSelectRailItem,
  onSelectChannel,
  onSelectVod
}) => {
  const deferredQuery = useDeferredValue(query);
  const q = deferredQuery.trim().toLowerCase();

  const matchedChannels = useMemo(() => {
    const result: Channel[] = [];
    const limit = q ? 50 : 15;
    for (let i = 0; i < channels.length; i++) {
      const ch = channels[i];
      if (hiddenIds.has(ch.id) || ch.isHidden) continue;
      if (!q) {
        result.push(ch);
      } else {
        const cleaned = cleanChannelName(ch.rawName, autoClean).displayName.toLowerCase();
        if (
          cleaned.includes(q) ||
          ch.rawName.toLowerCase().includes(q) ||
          ch.groupTitle.toLowerCase().includes(q)
        ) {
          result.push(ch);
        }
      }
      if (result.length >= limit) break;
    }
    return result;
  }, [channels, hiddenIds, q, autoClean]);

  const matchedVod = useMemo(() => {
    const result: VodItem[] = [];
    const limit = q ? 25 : 8;
    for (let i = 0; i < vodItems.length; i++) {
      const v = vodItems[i];
      if (!q || v.title.toLowerCase().includes(q) || v.genre.toLowerCase().includes(q)) {
        result.push(v);
        if (result.length >= limit) break;
      }
    }
    return result;
  }, [vodItems, q]);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: 'radial-gradient(circle at 25% 15%, #172038, #0B0D12 70%)',
        padding: 18,
        display: 'flex',
        gap: 16
      }}
    >
      <CollapsibleLeftRail selectedItem="search" onSelectItem={onSelectRailItem} />

      <div
        className="lumina-panel"
        style={{ flex: 1, padding: 24, display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            background: 'rgba(11,13,18,0.65)',
            border: '2px solid rgba(59,130,246,0.65)',
            borderRadius: 14,
            padding: '12px 16px'
          }}
        >
          <Search size={20} color="#3B82F6" />
          <input
            autoFocus
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            placeholder="Search channels, categories, movies, or series…"
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: '#F8FAFC',
              fontSize: 16
            }}
          />
        </div>

        <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingRight: 6 }}>
          {matchedChannels.length > 0 && (
            <>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#94A3B8', padding: '4px 0' }}>
                Live Channels ({matchedChannels.length})
              </div>
              {matchedChannels.map((ch) => {
                const cleaned = cleanChannelName(ch.rawName, autoClean);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => onSelectChannel(ch)}
                    className="lumina-focusable"
                    style={{
                      width: '100%',
                      padding: '10px 14px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      textAlign: 'left'
                    }}
                  >
                    <ChannelLogo name={cleaned.displayName} logoUrl={ch.logoUrl} size={36} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: 15, fontWeight: 600 }}>
                        {ch.number} • {cleaned.displayName}
                      </div>
                      <div style={{ fontSize: 12, color: '#94A3B8' }}>{ch.groupTitle}</div>
                    </div>
                    <QualityBadgeRow badges={cleaned.badges} />
                  </button>
                );
              })}
            </>
          )}

          {matchedVod.length > 0 && (
            <>
              <div style={{ fontSize: 13, fontWeight: 600, color: '#94A3B8', padding: '10px 0 4px' }}>
                Movies & Series ({matchedVod.length})
              </div>
              {matchedVod.map((vod) => (
                <button
                  key={vod.id}
                  type="button"
                  onClick={() => onSelectVod(vod)}
                  className="lumina-focusable"
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    textAlign: 'left'
                  }}
                >
                  <Film size={20} color="#3B82F6" />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>{vod.title}</div>
                    <div style={{ fontSize: 12, color: '#94A3B8' }}>
                      {vod.type.toUpperCase()} • {vod.genre} • {vod.year} • ★ {vod.rating}
                    </div>
                  </div>
                </button>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import { Film, Heart, Home, QrCode, Search, Settings, Tv, MonitorPlay } from 'lucide-react';
import { RailItem } from '../core/types';
import fluxLogo from '../assets/logo.png';

interface Props {
  selectedItem: RailItem;
  onSelectItem: (item: RailItem) => void;
  onFocusChange?: (hasFocus: boolean) => void;
}

const RAIL_ITEMS: Array<{ id: RailItem; label: string; icon: React.FC<{ size?: number }> }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'search', label: 'Search', icon: Search },
  { id: 'favorites', label: 'Favorites', icon: Heart },
  { id: 'live_tv', label: 'Live TV', icon: Tv },
  { id: 'movies', label: 'Movies', icon: Film },
  { id: 'series', label: 'Series', icon: MonitorPlay },
  { id: 'qr_setup', label: 'QR Setup', icon: QrCode },
  { id: 'settings', label: 'Settings', icon: Settings }
];

export const CollapsibleLeftRail: React.FC<Props> = React.memo(
  ({ selectedItem, onSelectItem, onFocusChange }) => {
    const [expanded, setExpanded] = useState(false);

    const setOpen = (next: boolean) => {
      setExpanded((prev) => {
        if (prev !== next) onFocusChange?.(next);
        return next;
      });
    };

    return (
      /* Fixed 68px layout slot so hovering/expanding the rail NEVER reflows adjacent EPG columns */
      <div style={{ position: 'relative', width: 68, minWidth: 68, height: '100%', zIndex: 7 }}>
        <aside
          className={expanded ? 'lumina-elevated' : 'lumina-panel'}
          onMouseEnter={() => setOpen(true)}
          onMouseLeave={() => setOpen(false)}
          onFocus={() => setOpen(true)}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setOpen(false);
            }
          }}
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: expanded ? 204 : 68,
            padding: '14px 10px',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            transition: 'width 150ms ease',
            overflow: 'hidden'
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: expanded ? 'flex-start' : 'center',
              gap: 10,
              height: 38,
              padding: '0 6px',
              marginBottom: 6
            }}
          >
            <img
              src={fluxLogo}
              alt="FluxTV"
              style={{
                width: 32,
                height: 32,
                minWidth: 32,
                borderRadius: 8,
                objectFit: 'cover',
                border: '1px solid rgba(56, 189, 248, 0.35)'
              }}
            />
            {expanded && (
              <span style={{ fontWeight: 800, fontSize: 16, whiteSpace: 'nowrap', letterSpacing: '0.04em', background: 'linear-gradient(90deg, #38BDF8, #C084FC)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>FluxTV</span>
            )}
          </div>

          {RAIL_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const selected = item.id === selectedItem;
            return (
              <React.Fragment key={item.id}>
                {idx === 6 && <div style={{ flex: 1 }} />}
                <button
                  type="button"
                  data-rail-item={item.id}
                  onClick={() => onSelectItem(item.id)}
                  className={`lumina-focusable ${selected ? 'is-selected' : ''}`}
                  style={{
                    width: '100%',
                    height: 46,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: expanded ? 'flex-start' : 'center',
                    gap: 12,
                    padding: expanded ? '0 12px' : 0,
                    background: selected ? 'rgba(59,130,246,0.20)' : 'transparent',
                    borderColor: selected ? 'rgba(59,130,246,0.65)' : 'transparent',
                    borderRadius: 12
                  }}
                >
                  <span style={{ color: selected ? '#3B82F6' : '#F8FAFC', display: 'flex' }}>
                    <Icon size={20} />
                  </span>
                  {expanded && (
                    <span
                      style={{
                        fontSize: 14,
                        fontWeight: selected ? 600 : 500,
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {item.label}
                    </span>
                  )}
                </button>
              </React.Fragment>
            );
          })}
        </aside>
      </div>
    );
  }
);

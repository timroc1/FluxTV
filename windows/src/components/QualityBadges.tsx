import React from 'react';
import { QualityBadge } from '../core/types';

function badgeColor(badge: QualityBadge): string {
  switch (badge) {
    case '4K':
      return '#EAB308';
    case 'HDR':
    case 'ATMOS':
      return '#A855F7';
    case '60fps':
    case '50fps':
      return '#06B6D4';
    case '5.1':
      return '#22C55E';
    case 'HEVC':
    case 'AV1':
      return '#3B82F6';
    default:
      return '#94A3B8';
  }
}

export const QualityBadgeRow: React.FC<{ badges: QualityBadge[]; max?: number }> = React.memo(
  ({ badges, max = 4 }) => {
    if (!badges.length) return null;
    return (
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
        {badges.slice(0, max).map((b) => {
          const color = badgeColor(b);
          return (
            <span
              key={b}
              className="lumina-badge"
              style={{
                color,
                background: `${color}26`,
                borderColor: `${color}8C`
              }}
            >
              {b}
            </span>
          );
        })}
      </div>
    );
  }
);

const PALETTE = ['#2563EB', '#0891B2', '#7C3AED', '#DB2777', '#059669', '#D97706'];

function hashCode(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export const ChannelLogo: React.FC<{ name: string; logoUrl?: string; size?: number }> = React.memo(
  ({ name, logoUrl, size = 40 }) => {
    const initials =
      name
        .split(/[\s\-|]+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('') || 'TV';
    const base = PALETTE[hashCode(name) % PALETTE.length];

    return (
      <div
        style={{
          width: size,
          height: size,
          minWidth: size,
          borderRadius: 10,
          background: `linear-gradient(135deg, ${base}66, #1B2232)`,
          border: '1px solid rgba(255,255,255,0.14)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          overflow: 'hidden',
          fontWeight: 800,
          fontSize: Math.round(size * 0.34),
          color: '#F8FAFC'
        }}
      >
        <span>{initials}</span>
        {logoUrl ? (
          <img
            src={logoUrl}
            alt={name}
            loading="lazy"
            decoding="async"
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
            style={{
              position: 'absolute',
              inset: 3,
              width: 'calc(100% - 6px)',
              height: 'calc(100% - 6px)',
              objectFit: 'contain'
            }}
          />
        ) : null}
      </div>
    );
  }
);

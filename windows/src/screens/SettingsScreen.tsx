import React, { useEffect, useState } from 'react';
import { Eye, MousePointer, QrCode, RefreshCw, Sliders, Sparkles, Trash2, Volume2 } from 'lucide-react';
import { cleanChannelName } from '../core/channelNameCleaner';
import { menuAudio } from '../core/menuAudio';
import {
  getTvMouseSpeed,
  getTvNavMode,
  setTvMouseSpeed,
  setTvNavMode,
  subscribeTvRemoteSettings,
  TvMouseSpeed,
  TvNavMode
} from '../core/tizenRuntime';
import {
  BufferSizePreset,
  DecoderMode,
  MenuAudioVolume,
  PlaylistSource,
  RailItem,
  UserSettings,
  VisualPreset
} from '../core/types';
import { CollapsibleLeftRail } from '../components/CollapsibleLeftRail';
import { QualityBadgeRow } from '../components/QualityBadges';

interface Props {
  settings: UserSettings;
  playlists: PlaylistSource[];
  onSelectRailItem: (item: RailItem) => void;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onOpenQrSetup: () => void;
  onRefreshEpg: () => void;
  onLoadDemo: () => void;
  onUnhideAll: () => void;
  onDeletePlaylist: (playlistId: string) => void;
}

const PRESETS: Array<{ id: VisualPreset; label: string; desc: string }> = [
  { id: 'modern_glass', label: 'Modern Glass', desc: 'Translucent dark panels over live video with generous spacing' },
  { id: 'classic_guide', label: 'Classic Guide', desc: 'Opaque high-contrast dark surfaces for maximum readability' },
  { id: 'compact_grid', label: 'Compact Grid', desc: 'Tighter row height and denser EPG blocks to show more channels' }
];

const BUFFERS: Array<{ id: BufferSizePreset; label: string }> = [
  { id: 'low_latency', label: 'Low Latency (5s)' },
  { id: 'balanced', label: 'Balanced (15s)' },
  { id: 'high', label: 'High (30s)' },
  { id: 'ultra', label: 'Ultra (50s)' }
];

const MENU_VOLUMES: Array<{ id: MenuAudioVolume; label: string }> = [
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' }
];

export const SettingsScreen: React.FC<Props> = ({
  settings,
  playlists,
  onSelectRailItem,
  onUpdateSettings,
  onOpenQrSetup,
  onRefreshEpg,
  onLoadDemo,
  onUnhideAll,
  onDeletePlaylist
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [tvNavMode, setLocalTvNavMode] = useState<TvNavMode>(() => getTvNavMode());
  const [tvMouseSpeed, setLocalTvMouseSpeed] = useState<TvMouseSpeed>(() => getTvMouseSpeed());
  const isTvMode = !window.luminaBridge?.isElectron;

  useEffect(() => {
    return subscribeTvRemoteSettings(() => {
      setLocalTvNavMode(getTvNavMode());
      setLocalTvMouseSpeed(getTvMouseSpeed());
    });
  }, []);

  const sample = cleanChannelName('US| VIP: ESPN 4K UHD HEVC 60fps 5.1', settings.autoCleanChannelNames);

  const cycleEpgInterval = () => {
    const opts = [6, 12, 24, 48];
    const next = opts[(opts.indexOf(settings.epgRefreshIntervalHours) + 1) % opts.length];
    onUpdateSettings({ epgRefreshIntervalHours: next });
  };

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
      <CollapsibleLeftRail selectedItem="settings" onSelectItem={onSelectRailItem} />

      <div
        className="lumina-panel"
        style={{
          flex: 1,
          padding: 26,
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 22
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 28, fontWeight: 800 }}>Settings</h2>
          <p style={{ margin: '4px 0 0', color: '#94A3B8', fontSize: 14 }}>
            Customize visual presets, channel cleanup, playlists, and playback engine.
          </p>
        </div>

        {/* Samsung TV Remote Mode & Mouse Speed */}
        {isTvMode && (
          <div
            className="lumina-panel"
            style={{
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              border: '1px solid rgba(56,189,248,0.35)'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <MousePointer size={20} color="#38BDF8" />
              <div>
                <div style={{ fontSize: 17, fontWeight: 700 }}>Samsung TV Remote Control</div>
                <div style={{ fontSize: 12, color: '#94A3B8' }}>
                  Switch between Mouse Pointer and Directional D-Pad anytime (or press the Blue button on your remote).
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {(
                [
                  ['mouse', 'Mouse Pointer Mode', 'Glide a glowing cursor with arrows & click with OK'],
                  ['directional', 'Directional D-Pad Mode', 'Jump directly between buttons & channel cards']
                ] as Array<[TvNavMode, string, string]>
              ).map(([mode, label, desc]) => {
                const selected = tvNavMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setTvNavMode(mode)}
                    className={`lumina-focusable ${selected ? 'is-selected' : ''}`}
                    style={{ padding: 14, textAlign: 'left' }}
                  >
                    <div style={{ fontSize: 15, fontWeight: 700, color: selected ? '#38BDF8' : '#F8FAFC' }}>
                      {label}
                    </div>
                    <div style={{ fontSize: 12, color: '#94A3B8', marginTop: 4 }}>{desc}</div>
                  </button>
                );
              })}
            </div>

            {tvNavMode === 'mouse' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ fontSize: 14, fontWeight: 600, color: '#CBD5E1' }}>Mouse Pointer Speed</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                  {(
                    [
                      ['normal', 'Normal (Precise)'],
                      ['fast', 'Fast (Recommended)'],
                      ['turbo', 'Turbo (Ultra Fast)']
                    ] as Array<[TvMouseSpeed, string]>
                  ).map(([speed, label]) => {
                    const selected = tvMouseSpeed === speed;
                    return (
                      <button
                        key={speed}
                        type="button"
                        onClick={() => setTvMouseSpeed(speed)}
                        className={`lumina-focusable ${selected ? 'is-selected' : ''}`}
                        style={{ padding: '12px 14px', fontSize: 14, fontWeight: 700 }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Visual Presets */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 17, fontWeight: 600 }}>Visual Preset (Updates Live)</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
            {PRESETS.map((p) => {
              const selected = p.id === settings.visualPreset;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onUpdateSettings({ visualPreset: p.id })}
                  className={`lumina-focusable ${selected ? 'is-selected' : ''}`}
                  style={{ padding: 16, textAlign: 'left' }}
                >
                  <div style={{ fontSize: 16, fontWeight: 700, color: selected ? '#3B82F6' : '#F8FAFC' }}>
                    {p.label}
                  </div>
                  <div style={{ fontSize: 12, color: '#94A3B8', marginTop: 6, lineHeight: 1.4 }}>{p.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Auto-Clean Channel Names */}
        <button
          type="button"
          onClick={() => onUpdateSettings({ autoCleanChannelNames: !settings.autoCleanChannelNames })}
          className={`lumina-focusable ${settings.autoCleanChannelNames ? 'is-selected' : ''}`}
          style={{
            padding: 18,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            textAlign: 'left'
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ fontSize: 16, fontWeight: 600 }}>Auto-Clean Channel Names</div>
            <div style={{ fontSize: 13, color: '#94A3B8' }}>
              Strips messy prefixes (US|, VIP:, FHD) and renders quality badges.
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 13, color: '#3B82F6', fontWeight: 600 }}>Preview: {sample.displayName}</span>
              <QualityBadgeRow badges={sample.badges} />
            </div>
          </div>
          <TogglePill enabled={settings.autoCleanChannelNames} />
        </button>

        {/* Audio & Menu Sounds */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 17, fontWeight: 600 }}>Audio &amp; Menu Sounds</div>

          <div
            style={{
              borderRadius: 14,
              background: 'var(--card-bg)',
              border: '1px solid var(--border-color)',
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 14
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 600 }}>Menu Navigation Sounds</div>
                <div style={{ fontSize: 13, color: '#94A3B8', marginTop: 4 }}>
                  Play subtle UI feedback sounds when focusing, selecting, or going back in menus.
                </div>
              </div>
              <button
                type="button"
                onClick={() => onUpdateSettings({ menuAudioEnabled: !settings.menuAudioEnabled })}
                className={`lumina-focusable ${settings.menuAudioEnabled ? 'is-selected' : ''}`}
                style={{ padding: '6px 10px' }}
              >
                <TogglePill enabled={settings.menuAudioEnabled} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 13, color: '#94A3B8', marginRight: 4 }}>Menu Sound Level:</span>
                {MENU_VOLUMES.map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => {
                      menuAudio.setVolumeLevel(lvl.id);
                      onUpdateSettings({ menuAudioVolume: lvl.id });
                    }}
                    className={`lumina-focusable ${settings.menuAudioVolume === lvl.id ? 'is-selected' : ''}`}
                    style={{ padding: '7px 14px', fontSize: 13, fontWeight: 600 }}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => menuAudio.playTestSound()}
                className="lumina-focusable"
                style={{ padding: '8px 14px', display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 600 }}
              >
                <Volume2 size={15} color="#3B82F6" /> Test Sound
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onUpdateSettings({ previewAudioEnabled: !settings.previewAudioEnabled })}
            className={`lumina-focusable ${settings.previewAudioEnabled ? 'is-selected' : ''}`}
            style={{
              padding: 18,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              textAlign: 'left'
            }}
          >
            <div>
              <div style={{ fontSize: 16, fontWeight: 600 }}>Guide Preview Audio</div>
              <div style={{ fontSize: 13, color: '#94A3B8', marginTop: 4 }}>
                Play live channel audio in the EPG mini-preview window (always unmuted in full-screen).
              </div>
            </div>
            <TogglePill enabled={settings.previewAudioEnabled} />
          </button>
        </div>

        {/* Playlist Management */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ fontSize: 17, fontWeight: 600 }}>Playlist Management</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <button
              type="button"
              onClick={onOpenQrSetup}
              className="lumina-focusable"
              style={{ padding: '11px 16px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}
            >
              <QrCode size={17} /> Add via QR / Manual
            </button>
            <button
              type="button"
              onClick={onRefreshEpg}
              className="lumina-focusable"
              style={{ padding: '11px 16px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}
            >
              <RefreshCw size={17} /> Sync EPG & Channels
            </button>
            <button
              type="button"
              onClick={onLoadDemo}
              className="lumina-focusable"
              style={{ padding: '11px 16px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}
            >
              <Sparkles size={17} /> Load Demo
            </button>
            <button
              type="button"
              onClick={onUnhideAll}
              className="lumina-focusable"
              style={{ padding: '11px 16px', display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}
            >
              <Eye size={17} /> Restore Hidden
            </button>
          </div>

          {playlists.map((pl) => (
            <div
              key={pl.id}
              style={{
                borderRadius: 12,
                background: 'var(--card-bg)',
                border: '1px solid var(--border-color)',
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>
                  {pl.name} ({pl.type.toUpperCase()})
                </div>
                <div style={{ fontSize: 12, color: '#94A3B8' }}>
                  {pl.channelCount} channels • {pl.vodCount} VOD items
                </div>
              </div>
              <button
                type="button"
                onClick={() => onDeletePlaylist(pl.id)}
                className="lumina-focusable"
                style={{
                  padding: '8px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  color: '#EF4444',
                  fontSize: 12,
                  fontWeight: 600
                }}
              >
                <Trash2 size={15} /> Remove
              </button>
            </div>
          ))}
        </div>

        {/* Advanced Submenu */}
        <button
          type="button"
          onClick={() => setShowAdvanced((s) => !s)}
          className={`lumina-focusable ${showAdvanced ? 'is-selected' : ''}`}
          style={{
            padding: 18,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            textAlign: 'left'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Sliders size={21} color="#3B82F6" />
            <div>
              <div style={{ fontSize: 16, fontWeight: 600 }}>Advanced Playback & EPG</div>
              <div style={{ fontSize: 12, color: '#94A3B8' }}>
                Buffer size, decoder mode, frame-rate matching, and EPG refresh interval
              </div>
            </div>
          </div>
          <span style={{ color: '#3B82F6', fontSize: 13, fontWeight: 700 }}>
            {showAdvanced ? 'Hide ▲' : 'Open ▼'}
          </span>
        </button>

        {showAdvanced && (
          <div
            style={{
              borderRadius: 14,
              background: 'var(--card-bg)',
              border: '1px solid var(--border-color)',
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 16
            }}
          >
            <div>
              <div style={{ fontSize: 13, color: '#94A3B8', marginBottom: 8 }}>Playback Buffer Size</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {BUFFERS.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => onUpdateSettings({ bufferSize: b.id })}
                    className={`lumina-focusable ${settings.bufferSize === b.id ? 'is-selected' : ''}`}
                    style={{ padding: '10px 14px', fontSize: 13, fontWeight: 500 }}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 13, color: '#94A3B8', marginBottom: 8 }}>Video Decoder</div>
              <div style={{ display: 'flex', gap: 10 }}>
                {(
                  [
                    { id: 'hardware', label: 'Hardware (GPU Accelerated)' },
                    { id: 'software', label: 'Software Fallback' }
                  ] as Array<{ id: DecoderMode; label: string }>
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onUpdateSettings({ decoderMode: d.id })}
                    className={`lumina-focusable ${settings.decoderMode === d.id ? 'is-selected' : ''}`}
                    style={{ padding: '10px 14px', fontSize: 13, fontWeight: 500 }}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <button
                type="button"
                onClick={() => onUpdateSettings({ frameRateMatching: !settings.frameRateMatching })}
                className={`lumina-focusable ${settings.frameRateMatching ? 'is-selected' : ''}`}
                style={{
                  padding: 14,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: 14,
                  fontWeight: 500
                }}
              >
                <span>Auto Frame-Rate Matching</span>
                <TogglePill enabled={settings.frameRateMatching} />
              </button>

              <button
                type="button"
                onClick={cycleEpgInterval}
                className="lumina-focusable"
                style={{
                  padding: 14,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: 14,
                  fontWeight: 500
                }}
              >
                <span>EPG Refresh Interval</span>
                <span style={{ color: '#3B82F6', fontWeight: 700 }}>Every {settings.epgRefreshIntervalHours}h</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

const TogglePill: React.FC<{ enabled: boolean }> = ({ enabled }) => (
  <span
    style={{
      padding: '5px 14px',
      borderRadius: 999,
      fontSize: 12,
      fontWeight: 700,
      background: enabled ? 'rgba(59,130,246,0.28)' : 'rgba(255,255,255,0.08)',
      border: `1px solid ${enabled ? '#3B82F6' : 'rgba(255,255,255,0.2)'}`,
      color: enabled ? '#3B82F6' : '#94A3B8'
    }}
  >
    {enabled ? 'ON' : 'OFF'}
  </span>
);

import React, { useEffect, useState } from 'react';
import { Link2, Play, QrCode, Server, Sparkles } from 'lucide-react';
import { OnboardingSubmission, RailItem } from '../core/types';
import { CollapsibleLeftRail } from '../components/CollapsibleLeftRail';
import fluxLogo from '../assets/logo.png';

interface Props {
  showLeftRail: boolean;
  selectedRailItem: RailItem;
  onSelectRailItem: (item: RailItem) => void;
  isSyncing: boolean;
  statusMessage: string | null;
  errorMessage: string | null;
  onLoadDemo: () => void;
  onAddM3u: (name: string, m3uUrl: string, epgUrl: string) => void;
  onAddXtream: (name: string, serverUrl: string, username: string, password: string) => void;
  onRemoteSubmission: (sub: OnboardingSubmission) => void;
}

export const OnboardingScreen: React.FC<Props> = ({
  showLeftRail,
  selectedRailItem,
  onSelectRailItem,
  isSyncing,
  statusMessage,
  errorMessage,
  onLoadDemo,
  onAddM3u,
  onAddXtream,
  onRemoteSubmission
}) => {
  const [serverUrlText, setServerUrlText] = useState('http://127.0.0.1:8787');
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [tab, setTab] = useState<'m3u' | 'xtream'>('m3u');

  const isTvMode = !window.luminaBridge?.isElectron;
  const [name, setName] = useState(isTvMode ? 'Living Room TV' : 'Living Room PC');
  const [m3uUrl, setM3uUrl] = useState('');
  const [epgUrl, setEpgUrl] = useState('');
  const [xtreamServer, setXtreamServer] = useState('');
  const [xtreamUser, setXtreamUser] = useState('');
  const [xtreamPass, setXtreamPass] = useState('');

  useEffect(() => {
    const bridge = window.luminaBridge;
    if (!bridge || !bridge.isElectron) return;

    let unsub = () => {};
    bridge
      .startOnboardingServer()
      .then((info) => {
        setServerUrlText(info.url);
        setQrDataUrl(info.qrDataUrl);
      })
      .catch(() => {});

    unsub = bridge.onOnboardingSubmission((payload) => {
      onRemoteSubmission(payload);
    });

    return () => {
      unsub();
      bridge.stopOnboardingServer().catch(() => {});
    };
  }, [onRemoteSubmission]);

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        background: 'radial-gradient(circle at 25% 15%, #141E36, #0B0D12 70%)',
        padding: 24,
        display: 'flex',
        gap: 20
      }}
    >
      {showLeftRail && (
        <CollapsibleLeftRail selectedItem={selectedRailItem} onSelectItem={onSelectRailItem} />
      )}

      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 18, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
            <img
              src={fluxLogo}
              alt="FluxTV"
              style={{
                width: 52,
                height: 52,
                borderRadius: 12,
                objectFit: 'cover',
                border: '1px solid rgba(56, 189, 248, 0.35)'
              }}
            />
            <div>
              <h1 style={{ margin: 0, fontSize: 30, fontWeight: 800, letterSpacing: '0.03em', background: 'linear-gradient(90deg, #38BDF8, #C084FC)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>FluxTV</h1>
              <p style={{ margin: '4px 0 0', color: '#94A3B8', fontSize: 15 }}>
                {isTvMode
                  ? 'Samsung Smart TV Edition — Press OK on Demo Showcase or enter your M3U / Xtream playlist.'
                  : 'Zero-friction Windows IPTV setup. Pair with your phone or try the interactive demo.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            data-tv-autofocus="true"
            onClick={onLoadDemo}
            className="lumina-focusable lumina-primary-btn"
            style={{
              padding: '14px 22px',
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              fontSize: 16,
              fontWeight: 700
            }}
          >
            <Sparkles size={19} />
            Load Demo Playlist
          </button>
        </div>

        {(isSyncing || errorMessage || statusMessage) && (
          <div
            style={{
              padding: '10px 16px',
              borderRadius: 12,
              background: errorMessage ? 'rgba(239,68,68,0.18)' : 'rgba(59,130,246,0.18)',
              border: `1px solid ${errorMessage ? 'rgba(239,68,68,0.55)' : 'rgba(59,130,246,0.55)'}`,
              fontSize: 14,
              fontWeight: 500
            }}
          >
            {isSyncing ? 'Syncing channels and TV guide…' : errorMessage || statusMessage}
          </div>
        )}

        <div style={{ flex: 1, display: 'grid', gridTemplateColumns: '0.9fr 1.1fr', gap: 20, minHeight: 0 }}>
          {/* Card 1: Phone QR Setup (Windows) or TV Quick Start (Samsung TV) */}
          {isTvMode ? (
            <div
              className="lumina-panel"
              style={{ padding: 28, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 18 }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                  <Sparkles size={24} color="#38BDF8" />
                  <span style={{ fontSize: 22, fontWeight: 800 }}>1. Instant TV Quick Start</span>
                </div>
                <p style={{ margin: 0, color: '#CBD5E1', fontSize: 16, lineHeight: 1.55 }}>
                  Start watching immediately with the built-in <strong>FluxTV Demo Showcase</strong> featuring{' '}
                  <strong>Top NBA Live Channels</strong>, Live TV Guide, Movies, and Series.
                </p>
              </div>

              <button
                type="button"
                onClick={onLoadDemo}
                className="lumina-focusable lumina-primary-btn"
                style={{
                  padding: '18px 24px',
                  borderRadius: 14,
                  fontSize: 18,
                  fontWeight: 800,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 10,
                  background: 'linear-gradient(90deg, #F97316, #EA580C)',
                  borderColor: 'rgba(253,186,116,0.7)'
                }}
              >
                <Play size={20} fill="currentColor" /> Launch Demo &amp; Top NBA Live
              </button>

              <div
                style={{
                  borderRadius: 14,
                  background: 'rgba(11,13,18,0.65)',
                  border: '1px solid var(--border-color)',
                  padding: '16px 18px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8
                }}
              >
                <div style={{ fontSize: 14, fontWeight: 700, color: '#38BDF8' }}>Samsung Remote Mouse Mode</div>
                <div style={{ fontSize: 14, color: '#CBD5E1', lineHeight: 1.5 }}>
                  • <strong>D-Pad Arrows:</strong> Move the glowing mouse cursor (hold to glide faster)<br />
                  • <strong>OK / Enter:</strong> Click anything under the cursor tip<br />
                  • <strong>Back:</strong> Return to Home or TV Guide<br />
                  • <strong>Tip:</strong> Use the <strong>Samsung SmartThings</strong> phone app keyboard to paste long M3U or Xtream URLs easily.
                </div>
              </div>
            </div>
          ) : (
            <div
              className="lumina-panel"
              style={{ padding: 24, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <QrCode size={24} color="#3B82F6" />
                  <span style={{ fontSize: 20, fontWeight: 700 }}>1. Add via Phone (QR Code)</span>
                </div>
                <p style={{ margin: 0, color: '#94A3B8', fontSize: 14, lineHeight: 1.45 }}>
                  Scan with your phone camera on the same Wi-Fi to paste an M3U URL or Xtream Codes directly to your PC.
                </p>
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', padding: '12px 0' }}>
                <div
                  style={{
                    width: 204,
                    height: 204,
                    borderRadius: 16,
                    background: '#FFFFFF',
                    padding: 10,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  {qrDataUrl ? (
                    <img src={qrDataUrl} alt="Onboarding QR" style={{ width: '100%', height: '100%' }} />
                  ) : (
                    <span style={{ color: '#0B0D12', fontWeight: 700, fontSize: 13 }}>Starting QR Server…</span>
                  )}
                </div>
              </div>

              <div
                style={{
                  borderRadius: 12,
                  background: 'rgba(11,13,18,0.6)',
                  border: '1px solid var(--border-color)',
                  padding: '12px 16px'
                }}
              >
                <div style={{ color: '#94A3B8', fontSize: 12 }}>Or open in any browser on your LAN:</div>
                <div
                  style={{
                    color: '#3B82F6',
                    fontSize: 16,
                    fontWeight: 700,
                    fontFamily: 'Consolas, monospace',
                    marginTop: 2
                  }}
                >
                  {serverUrlText}
                </div>
              </div>
            </div>
          )}

          {/* Card 2: Manual Entry */}
          <div
            className="lumina-panel"
            style={{
              padding: 24,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              overflowY: 'auto'
            }}
          >
            <div style={{ fontSize: 20, fontWeight: 700 }}>2. Manual Entry</div>

            <div style={{ display: 'flex', gap: 10 }}>
              <button
                type="button"
                onClick={() => setTab('m3u')}
                className={`lumina-focusable ${tab === 'm3u' ? 'is-selected' : ''}`}
                style={{
                  padding: '10px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 14,
                  fontWeight: 600
                }}
              >
                <Link2 size={17} />
                M3U Playlist
              </button>
              <button
                type="button"
                onClick={() => setTab('xtream')}
                className={`lumina-focusable ${tab === 'xtream' ? 'is-selected' : ''}`}
                style={{
                  padding: '10px 16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 14,
                  fontWeight: 600
                }}
              >
                <Server size={17} />
                Xtream Codes
              </button>
            </div>

            <div>
              <div style={{ fontSize: 12, color: '#94A3B8', marginBottom: 5 }}>Playlist Name</div>
              <input className="lumina-input" value={name} onChange={(e) => setName(e.target.value)} />
            </div>

            {tab === 'm3u' ? (
              <>
                <div>
                  <div style={{ fontSize: 12, color: '#94A3B8', marginBottom: 5 }}>M3U / M3U8 URL</div>
                  <input
                    className="lumina-input"
                    placeholder="https://provider.example/playlist.m3u8"
                    value={m3uUrl}
                    onChange={(e) => setM3uUrl(e.target.value)}
                  />
                </div>
                <div>
                  <div style={{ fontSize: 12, color: '#94A3B8', marginBottom: 5 }}>XMLTV EPG URL (Optional)</div>
                  <input
                    className="lumina-input"
                    placeholder="https://provider.example/epg.xml.gz"
                    value={epgUrl}
                    onChange={(e) => setEpgUrl(e.target.value)}
                  />
                </div>
              </>
            ) : (
              <>
                <div>
                  <div style={{ fontSize: 12, color: '#94A3B8', marginBottom: 5 }}>Server URL</div>
                  <input
                    className="lumina-input"
                    placeholder="http://server.example:8080"
                    value={xtreamServer}
                    onChange={(e) => setXtreamServer(e.target.value)}
                  />
                </div>
                <div>
                  <div style={{ fontSize: 12, color: '#94A3B8', marginBottom: 5 }}>Username</div>
                  <input
                    className="lumina-input"
                    placeholder="username"
                    value={xtreamUser}
                    onChange={(e) => setXtreamUser(e.target.value)}
                  />
                </div>
                <div>
                  <div style={{ fontSize: 12, color: '#94A3B8', marginBottom: 5 }}>Password</div>
                  <input
                    className="lumina-input"
                    type="password"
                    placeholder="password"
                    value={xtreamPass}
                    onChange={(e) => setXtreamPass(e.target.value)}
                  />
                </div>
              </>
            )}

            <div style={{ marginTop: 'auto', paddingTop: 8 }}>
              <button
                type="button"
                onClick={() =>
                  tab === 'm3u'
                    ? onAddM3u(name, m3uUrl, epgUrl)
                    : onAddXtream(name, xtreamServer, xtreamUser, xtreamPass)
                }
                className="lumina-focusable lumina-primary-btn"
                style={{
                  width: '100%',
                  padding: '13px 18px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  fontSize: 15,
                  fontWeight: 600
                }}
              >
                <Play size={18} />
                {tab === 'm3u' ? 'Connect M3U Playlist' : 'Connect Xtream Codes'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

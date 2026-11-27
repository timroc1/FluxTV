import { DEFAULT_SETTINGS, LuminaCatalogData, LuminaPrefsData } from './types';

interface TizenGlobal {
  application?: {
    getCurrentApplication?: () => { exit?: () => void };
  };
  tvinputdevice?: {
    registerKeyBatch?: (keys: string[], onSuccess?: () => void, onError?: (err: unknown) => void) => void;
    registerKey?: (key: string) => void;
  };
}

declare global {
  interface Window {
    tizen?: TizenGlobal;
  }
}

const PREFS_STORAGE_KEY = 'fluxtv_tizen_prefs_v1';
const CATALOG_STORAGE_KEY = 'fluxtv_tizen_catalog_v1';

export function isTizenTv(): boolean {
  return typeof window !== 'undefined' && (Boolean(window.tizen) || /Tizen/i.test(navigator.userAgent || ''));
}

export function mapTizenKeyCode(keyCode: number): string | null {
  switch (keyCode) {
    case 10009: // Samsung TV Return / Back
      return 'Escape';
    case 10182: // Samsung TV Exit
      return 'TizenExit';
    case 427: // Channel Up
      return 'PageUp';
    case 428: // Channel Down
      return 'PageDown';
    case 415: // MediaPlay
    case 19: // MediaPause
    case 10252: // MediaPlayPause
      return 'MediaPlayPause';
    case 413: // MediaStop
      return 'MediaStop';
    default:
      return null;
  }
}

function safeReadJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

function safeWriteJson(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/**
 * Installs a localStorage + direct-fetch bridge when running on Samsung Tizen TV
 * (or standard browser) where Electron's preload bridge is not present.
 */
export function installTizenBridgeIfNeeded(): void {
  if (typeof window === 'undefined' || window.luminaBridge?.isElectron) return;

  window.luminaBridge = {
    isElectron: false,
    fetchRemoteText: async (url: string) => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`);
      return res.text();
    },
    loadStore: async () => {
      const prefs = safeReadJson<LuminaPrefsData>(PREFS_STORAGE_KEY);
      const catalog = safeReadJson<LuminaCatalogData>(CATALOG_STORAGE_KEY);
      if (!prefs && !catalog) return null;
      return {
        playlists: catalog?.playlists || [],
        channels: catalog?.channels || [],
        programs: catalog?.programs || [],
        vodItems: catalog?.vodItems || [],
        favoriteIds: prefs?.favoriteIds || [],
        hiddenIds: prefs?.hiddenIds || [],
        vodResumeMap: prefs?.vodResumeMap || {},
        recentChannelIds: prefs?.recentChannelIds || [],
        settings: prefs?.settings || DEFAULT_SETTINGS
      };
    },
    savePrefs: async (prefs: LuminaPrefsData) => safeWriteJson(PREFS_STORAGE_KEY, prefs),
    saveCatalog: async (catalog: LuminaCatalogData) => {
      // Trim programs if localStorage quota (~5MB on Tizen) is exceeded
      if (safeWriteJson(CATALOG_STORAGE_KEY, catalog)) return true;
      return safeWriteJson(CATALOG_STORAGE_KEY, {
        ...catalog,
        programs: (catalog.programs || []).slice(0, 500)
      });
    },
    saveStore: async (data) => {
      safeWriteJson(PREFS_STORAGE_KEY, {
        favoriteIds: data.favoriteIds || [],
        hiddenIds: data.hiddenIds || [],
        vodResumeMap: data.vodResumeMap || {},
        recentChannelIds: data.recentChannelIds || [],
        settings: data.settings || null
      });
      return safeWriteJson(CATALOG_STORAGE_KEY, {
        playlists: data.playlists || [],
        channels: data.channels || [],
        programs: (data.programs || []).slice(0, 500),
        vodItems: data.vodItems || []
      });
    },
    startOnboardingServer: async () => {
      throw new Error('On Samsung TV, enter your M3U or Xtream Codes playlist directly using your remote.');
    },
    stopOnboardingServer: async () => true,
    onOnboardingSubmission: () => () => {},
    toggleFullscreen: async () => false,
    exitApp: async () => {
      try {
        window.tizen?.application?.getCurrentApplication?.()?.exit?.();
      } catch {
        // Ignore outside Tizen runtime
      }
    },
    getMediaProxyUrl: async () => null,
    stopMediaProxy: async () => true
  };
}

function getFocusableElements(): HTMLElement[] {
  const nodes = document.querySelectorAll<HTMLElement>(
    'button:not([disabled]), [tabindex="0"], input:not([disabled]), select:not([disabled]), .lumina-focusable'
  );
  const visible: HTMLElement[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      visible.push(el);
    }
  }
  return visible;
}

function moveSpatialFocus(direction: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'): boolean {
  const candidates = getFocusableElements();
  if (!candidates.length) return false;

  const active = document.activeElement as HTMLElement | null;
  if (!active || !candidates.includes(active)) {
    candidates[0].focus();
    candidates[0].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return true;
  }

  const from = active.getBoundingClientRect();
  const fx = from.left + from.width / 2;
  const fy = from.top + from.height / 2;

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (let i = 0; i < candidates.length; i++) {
    const el = candidates[i];
    if (el === active) continue;
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    const dx = cx - fx;
    const dy = cy - fy;

    let primary = 0;
    let secondary = 0;
    if (direction === 'ArrowRight') {
      if (dx <= 6) continue;
      primary = dx;
      secondary = Math.abs(dy);
    } else if (direction === 'ArrowLeft') {
      if (dx >= -6) continue;
      primary = -dx;
      secondary = Math.abs(dy);
    } else if (direction === 'ArrowDown') {
      if (dy <= 6) continue;
      primary = dy;
      secondary = Math.abs(dx);
    } else {
      if (dy >= -6) continue;
      primary = -dy;
      secondary = Math.abs(dx);
    }

    const score = primary + secondary * 2.4;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  if (best) {
    best.focus();
    best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    return true;
  }
  return false;
}

/**
 * Registers Samsung Tizen TV remote keys and enables D-pad spatial navigation.
 */
export function initTizenRemoteNavigation(): void {
  if (typeof window === 'undefined') return;

  try {
    const tvKeys = [
      'MediaPlay',
      'MediaPause',
      'MediaPlayPause',
      'MediaStop',
      'ChannelUp',
      'ChannelDown',
      'ColorF0Red',
      'ColorF1Green',
      'ColorF2Yellow',
      'ColorF3Blue'
    ];
    if (window.tizen?.tvinputdevice?.registerKeyBatch) {
      window.tizen.tvinputdevice.registerKeyBatch(tvKeys);
    } else if (window.tizen?.tvinputdevice?.registerKey) {
      for (const k of tvKeys) window.tizen.tvinputdevice.registerKey(k);
    }
  } catch {
    // Ignore outside Tizen TV
  }

  window.addEventListener(
    'keydown',
    (e: KeyboardEvent) => {
      const mapped = mapTizenKeyCode(e.keyCode);
      if (mapped === 'TizenExit') {
        e.preventDefault();
        window.tizen?.application?.getCurrentApplication?.()?.exit?.();
        return;
      }
      if (mapped) {
        e.preventDefault();
        window.dispatchEvent(new KeyboardEvent('keydown', { key: mapped, bubbles: true }));
        return;
      }

      if (
        isTizenTv() &&
        (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA') return;
        if (moveSpatialFocus(e.key)) {
          e.preventDefault();
        }
      }
    },
    true
  );
}

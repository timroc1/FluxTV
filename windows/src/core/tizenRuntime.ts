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
  return (
    typeof window !== 'undefined' &&
    (Boolean(window.tizen) || /Tizen/i.test(navigator.userAgent || '') || !window.luminaBridge?.isElectron)
  );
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

export function mapDirectionFromEvent(
  key: string,
  keyCode: number
): 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight' | null {
  if (keyCode === 37 || key === 'ArrowLeft' || key === 'Left') return 'ArrowLeft';
  if (keyCode === 38 || key === 'ArrowUp' || key === 'Up') return 'ArrowUp';
  if (keyCode === 39 || key === 'ArrowRight' || key === 'Right') return 'ArrowRight';
  if (keyCode === 40 || key === 'ArrowDown' || key === 'Down') return 'ArrowDown';
  return null;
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
 * where Electron's preload bridge is not present.
 */
export function installTizenBridgeIfNeeded(): void {
  if (typeof window === 'undefined' || window.luminaBridge?.isElectron) return;

  document.documentElement.setAttribute('data-tv-mode', 'true');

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
      throw new Error('QR server is desktop-only; use remote entry on Samsung TV.');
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

let currentTvFocusEl: HTMLElement | null = null;

function setTvFocus(el: HTMLElement | null): void {
  if (currentTvFocusEl && currentTvFocusEl !== el) {
    currentTvFocusEl.classList.remove('is-focused');
  }
  currentTvFocusEl = el;
  if (!el) return;
  el.classList.add('is-focused');
  try {
    el.focus({ preventScroll: true });
  } catch {
    el.focus();
  }
  try {
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  } catch {
    el.scrollIntoView(false);
  }
}

function getFocusableElements(): HTMLElement[] {
  const nodes = document.querySelectorAll<HTMLElement>(
    'button:not([disabled]), [role="button"], [tabindex="0"], input:not([disabled]), select:not([disabled]), .lumina-focusable'
  );
  const seen = new Set<HTMLElement>();
  const visible: HTMLElement[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i];
    if (seen.has(el)) continue;
    const rect = el.getBoundingClientRect();
    if (rect.width > 4 && rect.height > 4) {
      seen.add(el);
      visible.push(el);
    }
  }
  return visible;
}

function ensureInitialTvFocus(): void {
  const active = document.activeElement as HTMLElement | null;
  if (active && active !== document.body && active !== document.documentElement && document.contains(active)) {
    const rect = active.getBoundingClientRect();
    if (rect.width > 4 && rect.height > 4) {
      active.classList.add('is-focused');
      currentTvFocusEl = active;
      return;
    }
  }
  const preferred = document.querySelector<HTMLElement>('[data-tv-autofocus="true"]');
  if (preferred) {
    const r = preferred.getBoundingClientRect();
    if (r.width > 4 && r.height > 4) {
      setTvFocus(preferred);
      return;
    }
  }
  const candidates = getFocusableElements();
  if (candidates.length > 0) {
    setTvFocus(candidates[0]);
  }
}

function moveSpatialFocus(direction: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'): boolean {
  const candidates = getFocusableElements();
  if (!candidates.length) return false;

  const active = (document.activeElement as HTMLElement | null) || currentTvFocusEl;
  if (!active || !candidates.includes(active)) {
    setTvFocus(candidates[0]);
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
      if (dx <= 8) continue;
      primary = dx;
      secondary = Math.abs(dy);
    } else if (direction === 'ArrowLeft') {
      if (dx >= -8) continue;
      primary = -dx;
      secondary = Math.abs(dy);
    } else if (direction === 'ArrowDown') {
      if (dy <= 8) continue;
      primary = dy;
      secondary = Math.abs(dx);
    } else {
      if (dy >= -8) continue;
      primary = -dy;
      secondary = Math.abs(dx);
    }

    const score = primary + secondary * 2.2;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }

  if (best) {
    setTvFocus(best);
    return true;
  }
  return false;
}

/**
 * Registers Samsung Tizen TV remote keys and enables full D-pad spatial navigation.
 */
export function initTizenRemoteNavigation(): void {
  if (typeof window === 'undefined' || window.luminaBridge?.isElectron) return;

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

  // Keep visible focus on an interactive element whenever screens change
  window.setTimeout(ensureInitialTvFocus, 350);
  const observer = new MutationObserver(() => {
    window.setTimeout(ensureInitialTvFocus, 80);
  });
  observer.observe(document.body, { childList: true, subtree: true });

  window.addEventListener(
    'focusin',
    (e) => {
      const target = e.target as HTMLElement | null;
      if (target && target !== document.body) {
        if (currentTvFocusEl && currentTvFocusEl !== target) {
          currentTvFocusEl.classList.remove('is-focused');
        }
        currentTvFocusEl = target;
        target.classList.add('is-focused');
      }
    },
    true
  );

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

      const dir = mapDirectionFromEvent(e.key, e.keyCode);
      if (dir) {
        const active = document.activeElement as HTMLElement | null;
        const isTextInput = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
        // Allow Left/Right inside text inputs to move cursor; Up/Down always navigates between fields/buttons!
        if (isTextInput && (dir === 'ArrowLeft' || dir === 'ArrowRight')) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        moveSpatialFocus(dir);
        return;
      }

      // Samsung Remote OK / Enter (keyCode 13)
      if (e.keyCode === 13 || e.key === 'Enter') {
        const active = (document.activeElement as HTMLElement | null) || currentTvFocusEl;
        if (!active || active === document.body) {
          ensureInitialTvFocus();
          return;
        }
        if (active.tagName !== 'INPUT' && active.tagName !== 'TEXTAREA') {
          e.preventDefault();
          active.click();
        }
      }
    },
    true
  );
}

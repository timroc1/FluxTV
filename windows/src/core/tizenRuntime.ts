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

export type TvNavMode = 'mouse' | 'directional';
export type TvMouseSpeed = 'normal' | 'fast' | 'turbo';

const PREFS_STORAGE_KEY = 'fluxtv_tizen_prefs_v1';
const CATALOG_STORAGE_KEY = 'fluxtv_tizen_catalog_v1';
const NAV_MODE_KEY = 'fluxtv_tv_nav_mode_v1';
const MOUSE_SPEED_KEY = 'fluxtv_tv_mouse_speed_v1';

let activeNavMode: TvNavMode = 'mouse';
let activeMouseSpeed: TvMouseSpeed = 'fast';
let applyModeSideEffects: (() => void) | null = null;
const navListeners = new Set<() => void>();

export function getTvNavMode(): TvNavMode {
  return activeNavMode;
}

export function setTvNavMode(mode: TvNavMode): void {
  activeNavMode = mode;
  try {
    window.localStorage.setItem(NAV_MODE_KEY, mode);
  } catch {
    // ignore
  }
  applyModeSideEffects?.();
  for (const l of navListeners) l();
}

export function getTvMouseSpeed(): TvMouseSpeed {
  return activeMouseSpeed;
}

export function setTvMouseSpeed(speed: TvMouseSpeed): void {
  activeMouseSpeed = speed;
  try {
    window.localStorage.setItem(MOUSE_SPEED_KEY, speed);
  } catch {
    // ignore
  }
  for (const l of navListeners) l();
}

export function subscribeTvRemoteSettings(listener: () => void): () => void {
  navListeners.add(listener);
  return () => navListeners.delete(listener);
}

export function mouseStepForSpeed(speed: TvMouseSpeed, streak: number): number {
  const clamped = Math.max(0, Math.min(14, streak));
  if (speed === 'turbo') return Math.round(42 + clamped * 4.2);
  if (speed === 'fast') return Math.round(28 + clamped * 3.0);
  return Math.round(18 + clamped * 2.0);
}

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

  try {
    const savedMode = window.localStorage.getItem(NAV_MODE_KEY);
    if (savedMode === 'mouse' || savedMode === 'directional') activeNavMode = savedMode;
    const savedSpeed = window.localStorage.getItem(MOUSE_SPEED_KEY);
    if (savedSpeed === 'normal' || savedSpeed === 'fast' || savedSpeed === 'turbo') {
      activeMouseSpeed = savedSpeed;
    }
  } catch {
    // ignore
  }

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
      throw new Error('QR server is desktop-only; use mobile pairing QR on Samsung TV.');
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

function findScrollableAncestor(el: HTMLElement | null): HTMLElement | null {
  let cur: HTMLElement | null = el;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const style = window.getComputedStyle(cur);
    const overflowY = style.overflowY;
    if ((overflowY === 'auto' || overflowY === 'scroll') && cur.scrollHeight > cur.clientHeight + 8) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return null;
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

/**
 * Dual-mode Samsung Tizen TV remote controller:
 * - Mouse Mode (default): glowing cursor with Normal / Fast / Turbo speed & edge auto-scroll
 * - Directional Mode: spatial D-Pad focus navigation across buttons/cards/inputs
 * - Switch anytime in Settings OR press the Blue button (406) on Samsung remote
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

  let cursorX = Math.round(window.innerWidth * 0.5);
  let cursorY = Math.round(window.innerHeight * 0.45);
  let hoveredEl: HTMLElement | null = null;
  let hoveredFocusable: HTMLElement | null = null;
  let currentDpadEl: HTMLElement | null = null;
  let lastDir: string | null = null;
  let lastMoveTime = 0;
  let streak = 0;
  let hideTimer: number | null = null;

  const cursor = document.createElement('div');
  cursor.id = 'flux-tv-cursor';
  cursor.innerHTML = `<svg width="32" height="32" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M4 3L23 13.5L14.5 16L11 24.5L4 3Z" fill="#FFFFFF" stroke="#38BDF8" stroke-width="2.2" stroke-linejoin="round"/>
  </svg>`;
  cursor.style.cssText = [
    'position:fixed',
    'left:0',
    'top:0',
    'width:32px',
    'height:32px',
    'pointer-events:none',
    'z-index:999999',
    'transform:translate3d(' + cursorX + 'px,' + cursorY + 'px,0)',
    'filter:drop-shadow(0 3px 8px rgba(0,0,0,0.75))',
    'transition:opacity 180ms ease'
  ].join(';');

  const mountCursor = () => {
    if (!document.getElementById('flux-tv-cursor') && document.body) {
      document.body.appendChild(cursor);
    }
  };
  if (document.body) mountCursor();
  else window.addEventListener('DOMContentLoaded', mountCursor);

  const setDpadFocus = (el: HTMLElement | null) => {
    if (currentDpadEl && currentDpadEl !== el) {
      currentDpadEl.classList.remove('is-focused');
    }
    currentDpadEl = el;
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
  };

  const ensureDpadFocus = () => {
    if (activeNavMode !== 'directional') return;
    const candidates = getFocusableElements();
    if (!candidates.length) return;
    if (currentDpadEl && document.contains(currentDpadEl) && candidates.includes(currentDpadEl)) return;
    const preferred = document.querySelector<HTMLElement>('[data-tv-autofocus="true"]');
    setDpadFocus(preferred && candidates.includes(preferred) ? preferred : candidates[0]);
  };

  const moveDpadFocus = (direction: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight') => {
    const candidates = getFocusableElements();
    if (!candidates.length) return;
    const active = (document.activeElement as HTMLElement | null) || currentDpadEl;
    if (!active || !candidates.includes(active)) {
      setDpadFocus(candidates[0]);
      return;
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
      const dx = r.left + r.width / 2 - fx;
      const dy = r.top + r.height / 2 - fy;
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
    if (best) setDpadFocus(best);
  };

  const wakeCursor = () => {
    if (activeNavMode !== 'mouse') {
      cursor.style.display = 'none';
      return;
    }
    mountCursor();
    cursor.style.display = 'block';
    cursor.style.opacity = '1';
    if (hideTimer !== null) window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(() => {
      cursor.style.opacity = '0.25';
    }, 6000);
  };

  applyModeSideEffects = () => {
    if (activeNavMode === 'mouse') {
      if (currentDpadEl) {
        currentDpadEl.classList.remove('is-focused');
        currentDpadEl = null;
      }
      wakeCursor();
    } else {
      cursor.style.display = 'none';
      if (hoveredFocusable) {
        hoveredFocusable.classList.remove('is-focused');
        hoveredFocusable = null;
      }
      ensureDpadFocus();
    }
  };

  const updateHoverAtCursor = () => {
    const el = document.elementFromPoint(cursorX, cursorY) as HTMLElement | null;
    if (el !== hoveredEl) {
      if (hoveredEl) {
        hoveredEl.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, clientX: cursorX, clientY: cursorY }));
        hoveredEl.dispatchEvent(new MouseEvent('mouseleave', { bubbles: false, clientX: cursorX, clientY: cursorY }));
      }
      hoveredEl = el;
      if (el) {
        el.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, clientX: cursorX, clientY: cursorY }));
        el.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false, clientX: cursorX, clientY: cursorY }));
      }
    }
    if (el) {
      el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: cursorX, clientY: cursorY }));
    }

    const focusable = el?.closest('button, [role="button"], .lumina-focusable, input, select') as HTMLElement | null;
    if (focusable !== hoveredFocusable) {
      if (hoveredFocusable) hoveredFocusable.classList.remove('is-focused');
      hoveredFocusable = focusable;
      if (hoveredFocusable) hoveredFocusable.classList.add('is-focused');
    }
  };

  const moveCursor = (dir: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight') => {
    const now = Date.now();
    if (dir === lastDir && now - lastMoveTime < 220) {
      streak = Math.min(streak + 1, 14);
    } else {
      streak = 0;
    }
    lastDir = dir;
    lastMoveTime = now;

    const step = mouseStepForSpeed(activeMouseSpeed, streak);

    if (dir === 'ArrowLeft') cursorX = Math.max(4, cursorX - step);
    if (dir === 'ArrowRight') cursorX = Math.min(window.innerWidth - 8, cursorX + step);
    if (dir === 'ArrowUp') cursorY = Math.max(4, cursorY - step);
    if (dir === 'ArrowDown') cursorY = Math.min(window.innerHeight - 8, cursorY + step);

    cursor.style.transform = `translate3d(${cursorX}px, ${cursorY}px, 0)`;
    wakeCursor();
    updateHoverAtCursor();

    const scroller = findScrollableAncestor(hoveredEl);
    if (scroller) {
      const rect = scroller.getBoundingClientRect();
      if (dir === 'ArrowDown' && cursorY > rect.bottom - 90) {
        scroller.scrollTop += Math.max(55, step * 2);
      } else if (dir === 'ArrowUp' && cursorY < rect.top + 90) {
        scroller.scrollTop -= Math.max(55, step * 2);
      }
    }
  };

  const clickAtCursor = () => {
    wakeCursor();
    const el = document.elementFromPoint(cursorX, cursorY) as HTMLElement | null;
    if (!el) return;

    cursor.style.transform = `translate3d(${cursorX}px, ${cursorY}px, 0) scale(0.84)`;
    window.setTimeout(() => {
      cursor.style.transform = `translate3d(${cursorX}px, ${cursorY}px, 0)`;
    }, 110);

    const inputEl = el.closest('input, textarea') as HTMLInputElement | null;
    if (inputEl) {
      inputEl.focus();
      inputEl.click();
      return;
    }

    const active = document.activeElement as HTMLElement | null;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
      active.blur();
    }

    const clickable = (el.closest('button, [role="button"], a, .lumina-focusable') as HTMLElement | null) || el;
    clickable.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, clientX: cursorX, clientY: cursorY }));
    clickable.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, clientX: cursorX, clientY: cursorY }));
    clickable.click();
  };

  window.addEventListener(
    'keydown',
    (e: KeyboardEvent) => {
      // Samsung Blue color button (406) toggles Mouse <-> Directional mode anytime
      if (e.keyCode === 406) {
        e.preventDefault();
        setTvNavMode(activeNavMode === 'mouse' ? 'directional' : 'mouse');
        return;
      }

      const mapped = mapTizenKeyCode(e.keyCode);
      if (mapped === 'TizenExit') {
        e.preventDefault();
        window.tizen?.application?.getCurrentApplication?.()?.exit?.();
        return;
      }
      if (mapped) {
        e.preventDefault();
        const active = document.activeElement as HTMLElement | null;
        if (mapped === 'Escape' && active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
          active.blur();
          return;
        }
        window.dispatchEvent(new KeyboardEvent('keydown', { key: mapped, bubbles: true }));
        return;
      }

      const dir = mapDirectionFromEvent(e.key, e.keyCode);
      if (dir) {
        const active = document.activeElement as HTMLElement | null;
        const isTextInput = active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA');
        if (activeNavMode === 'directional') {
          if (isTextInput && (dir === 'ArrowLeft' || dir === 'ArrowRight')) return;
          e.preventDefault();
          e.stopPropagation();
          moveDpadFocus(dir);
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        moveCursor(dir);
        return;
      }

      if (e.keyCode === 13 || e.key === 'Enter') {
        const active = document.activeElement as HTMLElement | null;
        if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) {
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (activeNavMode === 'directional') {
          const target = active && active !== document.body ? active : currentDpadEl;
          if (target) target.click();
          else ensureDpadFocus();
        } else {
          clickAtCursor();
        }
      }
    },
    true
  );

  applyModeSideEffects();
}

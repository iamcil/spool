import {
  LEGACY_AUTH_STORAGE_KEYS,
  MAX_ZOOM,
  MIN_ZOOM,
  THEME_STORAGE_KEY,
  ZOOM_STORAGE_KEY,
} from "./constants";

export type ThemeMode = "light" | "dark";

export function readStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Ignore storage write errors
  }
}

export function removeStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
}

export function clampZoom(value: number): number {
  return Math.round(Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value)) * 10) / 10;
}

export function getInitialZoom(): number {
  const raw = readStorage(ZOOM_STORAGE_KEY);
  if (raw) {
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      return clampZoom(parsed);
    }
  }
  return 1;
}

export function saveZoomLevel(zoomLevel: number): void {
  writeStorage(ZOOM_STORAGE_KEY, String(zoomLevel));
}

export function getInitialTheme(): ThemeMode {
  const stored = readStorage(THEME_STORAGE_KEY);
  if (stored === "light" || stored === "dark") {
    return stored;
  }
  if (
    typeof window !== "undefined" &&
    window.matchMedia?.("(prefers-color-scheme: dark)").matches
  ) {
    return "dark";
  }
  return "light";
}

export function applyTheme(theme: ThemeMode): void {
  if (typeof document !== "undefined") {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
      root.style.colorScheme = "dark";
    } else {
      root.classList.remove("dark");
      root.style.colorScheme = "light";
    }
  }
  writeStorage(THEME_STORAGE_KEY, theme);
}

export function clearLegacyClientAuthStorage(): void {
  for (const key of LEGACY_AUTH_STORAGE_KEYS) {
    removeStorage(key);
  }
}

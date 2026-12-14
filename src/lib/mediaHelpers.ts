import type { Media, MediaType, UserEntry } from "../types/media";

const TMDB_IMAGE_BASE = "https://image.tmdb.org/t/p";
const IMAGE_SIZE_BY_KIND = {
  poster: "w500",
  backdrop: "w1280",
  profile: "w185",
} as const;

export function getMediaKey(tmdbId: number, mediaType: MediaType): string {
  return `${mediaType}:${tmdbId}`;
}

export function resolveImageUrl(
  path?: string | null,
  kind: "poster" | "backdrop" | "profile" = "poster",
): string | null {
  if (typeof path !== "string") return null;
  const trimmed = path.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    return trimmed;
  }

  // Block unsafe schemes like javascript:, data:, vbscript:, etc.
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return null;
  }

  const normalized = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;

  // Preserve local prototype / static assets
  if (
    normalized.startsWith("/posters/") ||
    normalized.startsWith("/backdrops/") ||
    normalized.startsWith("/assets/")
  ) {
    return normalized;
  }

  // Resolve TMDB image paths (e.g. /kqjL17yufvn9OVLyXYpvtyrFfak.jpg)
  const size = IMAGE_SIZE_BY_KIND[kind];
  return `${TMDB_IMAGE_BASE}/${size}${normalized}`;
}

export function getMediaYear(item: Media): string {
  return item.release_date.slice(0, 4) || "—";
}

export function getMediaTypeLabel(mediaType: Media["media_type"]): string {
  return mediaType === "movie" ? "Movie" : "TV Show";
}

export function getTotalSeasons(item: Media): number {
  if (item.media_type !== "tv") return 1;
  if (
    Array.isArray(item.season_episode_counts) &&
    item.season_episode_counts.length > 0 &&
    item.number_of_seasons === undefined
  ) {
    return item.season_episode_counts.length;
  }
  return Math.max(1, item.number_of_seasons ?? 1);
}

export function getSeasonEpisodeCounts(item: Media): number[] {
  if (item.media_type !== "tv") return [1];

  const totalSeasons = getTotalSeasons(item);
  const explicit = Array.isArray(item.season_episode_counts)
    ? item.season_episode_counts
        .map((count) => Math.floor(Number(count)))
        .filter((count) => Number.isFinite(count) && count >= 1)
    : [];

  if (explicit.length >= totalSeasons) {
    return explicit.slice(0, totalSeasons);
  }

  const totalEpisodes = Math.max(totalSeasons, item.number_of_episodes ?? totalSeasons);
  if (explicit.length > 0) {
    const usedEpisodes = explicit.reduce((sum, count) => sum + count, 0);
    const remainingSeasons = totalSeasons - explicit.length;
    const remainingEpisodes = Math.max(remainingSeasons, totalEpisodes - usedEpisodes);
    const base = Math.floor(remainingEpisodes / remainingSeasons);
    const remainder = remainingEpisodes % remainingSeasons;
    const padded = [...explicit];
    for (let i = 0; i < remainingSeasons; i++) {
      padded.push(base + (i < remainder ? 1 : 0));
    }
    return padded;
  }

  const base = Math.floor(totalEpisodes / totalSeasons);
  const remainder = totalEpisodes % totalSeasons;
  return Array.from(
    { length: totalSeasons },
    (_, index) => base + (index < remainder ? 1 : 0),
  );
}

export function getTotalUnits(item: Media): number {
  if (item.media_type === "movie") return 1;
  if (
    Array.isArray(item.season_episode_counts) &&
    item.season_episode_counts.length > 0
  ) {
    return getSeasonEpisodeCounts(item).reduce((sum, count) => sum + count, 0);
  }
  return Math.max(1, item.number_of_episodes ?? 1);
}

export function getSeasonEpisodeRange(
  item: Media,
  seasonNumber: number,
): {
  season: number;
  totalSeasons: number;
  seasonCount: number;
  startEpisode: number;
  endEpisode: number;
} {
  const counts = getSeasonEpisodeCounts(item);
  const totalSeasons = counts.length;
  const season = Math.max(1, Math.min(Math.floor(seasonNumber), totalSeasons));
  let startEpisode = 1;
  for (let i = 0; i < season - 1; i++) {
    startEpisode += counts[i] ?? 1;
  }
  const seasonCount = counts[season - 1] ?? 1;
  const endEpisode =
    seasonCount > 0 ? startEpisode + seasonCount - 1 : startEpisode - 1;
  return {
    season,
    totalSeasons,
    seasonCount,
    startEpisode,
    endEpisode,
  };
}

export function parseNumericProgress(
  progress: string | number | undefined,
): number | null {
  if (typeof progress === "number") {
    if (!Number.isFinite(progress) || progress < 0) return null;
    return Math.floor(progress);
  }
  if (typeof progress === "string") {
    const trimmed = progress.trim();
    if (/^\d+$/.test(trimmed)) {
      return Number(trimmed);
    }
  }
  return null;
}

export function formatProgressSummary(item: Media, entry?: UserEntry): string {
  const total = getTotalUnits(item);
  const numeric = parseNumericProgress(entry?.progress);
  if (numeric !== null) {
    const clamped = Math.max(0, Math.min(numeric, total));
    return `${clamped} / ${total}`;
  }
  if (entry && String(entry.progress).trim() !== "") {
    return String(entry.progress);
  }
  return `0 / ${total}`;
}

export function formatShortDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatReleaseDate(dateStr: string): string {
  if (!dateStr || !dateStr.trim()) return "—";
  return formatShortDate(`${dateStr}T00:00:00`);
}

export function formatDateTime(iso: string, includeYear = true): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    ...(includeYear ? { year: "numeric" } : {}),
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

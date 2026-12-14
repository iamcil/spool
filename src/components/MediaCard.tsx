import { useEffect, useState } from "react";
import { Check, Film, Heart, Minus, Plus, Tv } from "lucide-react";
import {
  formatProgressSummary,
  getMediaTypeLabel,
  getMediaYear,
  getTotalUnits,
  parseNumericProgress,
  resolveImageUrl,
} from "../lib/mediaHelpers";
import type { Media, MediaType, UserEntry } from "../types/media";
import { IconButton } from "./ui";

interface MediaCardProps {
  item: Media;
  entry?: UserEntry;
  showTrackButton?: boolean;
  onOpenDetail?: (item: Media) => void;
  onToggleTrack?: (tmdbId: number, mediaType: MediaType) => void | Promise<void>;
  onIncrementProgress?: (
    tmdbId: number,
    mediaType: MediaType,
  ) => void | Promise<void>;
  onDecrementProgress?: (
    tmdbId: number,
    mediaType: MediaType,
  ) => void | Promise<void>;
}

export function MediaCard({
  item,
  entry,
  showTrackButton = false,
  onOpenDetail,
  onToggleTrack,
  onIncrementProgress,
  onDecrementProgress,
}: MediaCardProps) {
  const year = getMediaYear(item);
  const typeLabel = getMediaTypeLabel(item.media_type);
  const isTracked = Boolean(entry);
  const totalUnits = getTotalUnits(item);
  const numericWatched = parseNumericProgress(entry?.progress);
  const clampedWatched =
    numericWatched !== null
      ? Math.max(0, Math.min(numericWatched, totalUnits))
      : null;
  const isFinished = clampedWatched !== null && clampedWatched >= totalUnits;
  const showHoverProgress =
    isTracked && typeof onIncrementProgress === "function";

  const posterSrc = resolveImageUrl(item.poster_path, "poster");
  const [posterFailed, setPosterFailed] = useState(false);

  useEffect(() => {
    setPosterFailed(false);
  }, [posterSrc]);

  function handleOpen() {
    onOpenDetail?.(item);
  }

  return (
    <article className="flex flex-col">
      <div className="flex items-center justify-between gap-2 text-xs text-ink-subtle tabular-nums mb-1.5 px-0.5">
        <span>{year}</span>
        <span>{typeLabel}</span>
      </div>

      <div
        role={onOpenDetail ? "button" : undefined}
        tabIndex={onOpenDetail ? 0 : undefined}
        onClick={onOpenDetail ? handleOpen : undefined}
        onKeyDown={
          onOpenDetail
            ? (e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleOpen();
                }
              }
            : undefined
        }
        aria-label={onOpenDetail ? `Open ${item.title}` : undefined}
        className={`group relative w-full aspect-[2/3] rounded-[var(--radius-lg)] border border-line bg-subtle-soft transition-colors hover:border-line-strong overflow-hidden flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong ${
          onOpenDetail ? "cursor-pointer" : ""
        }`}
      >
        {posterSrc && !posterFailed ? (
          <img
            src={posterSrc}
            alt={`${item.title} poster`}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setPosterFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="flex flex-col items-center justify-center gap-2 px-3 text-center text-ink-dim select-none"
          >
            {item.media_type === "tv" ? (
              <Tv className="w-8 h-8" strokeWidth={1.35} />
            ) : (
              <Film className="w-8 h-8" strokeWidth={1.35} />
            )}
          </div>
        )}

        {showHoverProgress && (
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-x-2.5 bottom-2.5 rounded-[var(--radius-lg)] border border-line bg-surface-glass backdrop-blur-sm px-2.5 py-2 flex items-center justify-between gap-2 opacity-0 translate-y-1 pointer-events-none group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto group-focus-within:opacity-100 group-focus-within:translate-y-0 group-focus-within:pointer-events-auto transition-all duration-150"
          >
            <span className="font-mono tabular-nums text-xs font-medium text-ink truncate">
              {formatProgressSummary(item, entry)}
            </span>

            {clampedWatched !== null && (
              <div className="flex items-center gap-1 shrink-0">
                {onDecrementProgress && clampedWatched > 0 && (
                  <IconButton
                    variant="outline"
                    size="xs"
                    onClick={(e) => {
                      e.stopPropagation();
                      void onDecrementProgress(item.tmdb_id, item.media_type);
                    }}
                    aria-label={`Decrease watched count for ${item.title}`}
                  >
                    <Minus className="w-3 h-3" strokeWidth={1.75} />
                  </IconButton>
                )}

                <IconButton
                  variant="solid"
                  size="xs"
                  disabled={isFinished}
                  onClick={(e) => {
                    e.stopPropagation();
                    void onIncrementProgress(item.tmdb_id, item.media_type);
                  }}
                  aria-label={
                    item.media_type === "movie"
                      ? `Mark ${item.title} as watched`
                      : `Watch next episode of ${item.title}`
                  }
                >
                  <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                </IconButton>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-2 flex items-start justify-between gap-2 px-0.5">
        <button
          type="button"
          onClick={onOpenDetail ? handleOpen : undefined}
          className={`font-display text-sm font-medium tracking-tight text-ink leading-snug text-left ${
            onOpenDetail
              ? "hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong rounded-[var(--radius-xs)]"
              : ""
          }`}
        >
          {item.title}
        </button>

        {showTrackButton && onToggleTrack && (
          <IconButton
            variant={isTracked ? "solid" : "outline"}
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              void onToggleTrack(item.tmdb_id, item.media_type);
            }}
            aria-pressed={isTracked}
            aria-label={
              isTracked ? `Untrack ${item.title}` : `Track ${item.title}`
            }
          >
            {isTracked ? (
              <Check className="w-3.5 h-3.5" strokeWidth={2} />
            ) : (
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            )}
          </IconButton>
        )}
      </div>
    </article>
  );
}

interface FavoriteMediaCardProps {
  item: Media;
  entry?: UserEntry;
  onOpenDetail: (item: Media) => void;
}

export function FavoriteMediaCard({
  item,
  entry,
  onOpenDetail,
}: FavoriteMediaCardProps) {
  const posterSrc = resolveImageUrl(item.poster_path);
  const [posterFailed, setPosterFailed] = useState(false);

  useEffect(() => {
    setPosterFailed(false);
  }, [posterSrc]);

  return (
    <button
      type="button"
      onClick={() => onOpenDetail(item)}
      className="w-[144px] sm:w-[152px] shrink-0 flex flex-col text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong rounded-[var(--radius-lg)]"
    >
      <div className="relative w-full aspect-[2/3] rounded-[var(--radius-lg)] border border-line bg-subtle group-hover:border-line-strong transition-colors overflow-hidden p-2.5 flex items-start justify-end">
        {posterSrc && !posterFailed ? (
          <img
            src={posterSrc}
            alt={`${item.title} poster`}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setPosterFailed(true)}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center text-ink-dim"
          >
            {item.media_type === "tv" ? (
              <Tv className="w-7 h-7" strokeWidth={1.35} />
            ) : (
              <Film className="w-7 h-7" strokeWidth={1.35} />
            )}
          </div>
        )}

        <span className="relative z-10 h-6 w-6 rounded-[var(--radius-sm)] bg-neutral-900 dark:bg-hover text-white flex items-center justify-center">
          <Heart
            className="w-3.5 h-3.5 text-white"
            strokeWidth={1.75}
            fill="currentColor"
          />
        </span>
      </div>

      <div className="mt-2.5 min-w-0 w-full">
        <div className="font-display text-sm font-semibold text-ink-strong truncate group-hover:underline underline-offset-4">
          {item.title}
        </div>
        <div className="mt-0.5 text-xs text-ink-subtle truncate tabular-nums">
          {getMediaTypeLabel(item.media_type)} · {getMediaYear(item)}
        </div>
        {entry && (
          <div className="mt-0.5 font-mono tabular-nums text-2xs text-ink-faint truncate">
            {entry.status}
            {entry.user_rating !== null && entry.user_rating !== undefined
              ? ` · ${entry.user_rating}/10`
              : ""}
          </div>
        )}
      </div>
    </button>
  );
}

export function MediaCardSkeletonGrid({ count = 5 }: { count?: number }) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="space-y-2 animate-pulse">
          <div className="h-3 w-full rounded bg-hover-strong" />
          <div className="w-full aspect-[2/3] rounded-[var(--radius-lg)] border border-line bg-subtle" />
          <div className="h-4 w-2/3 rounded bg-hover-strong" />
        </div>
      ))}
    </div>
  );
}

import { useEffect, useState } from "react";
import { Film, Heart, Pencil, Tv } from "lucide-react";
import type { AuthUser } from "../lib/auth";
import {
  getMediaKey,
  getMediaYear,
  resolveImageUrl,
} from "../lib/mediaHelpers";
import {
  ENTRY_STATUS_OPTIONS,
  type Media,
  type MediaType,
  type UpsertEntryPayload,
  type UserEntry,
} from "../types/media";
import { EntryEditorModal } from "./EntryEditorModal";
import { FavoriteMediaCard } from "./MediaCard";
import { HorizontalSlider, IconButton } from "./ui";

interface ProfilePageProps {
  user: AuthUser;
  items: Media[];
  entriesByMediaKey: Record<string, UserEntry>;
  onOpenDetail: (item: Media) => void;
  onSaveEntry: (
    tmdbId: number,
    mediaType: MediaType,
    payload: UpsertEntryPayload,
  ) => Promise<void>;
  onDeleteEntry: (tmdbId: number, mediaType: MediaType) => Promise<void>;
}

function HoverPosterPreview({ item }: { item: Media }) {
  const posterSrc = resolveImageUrl(item.poster_path, "poster");
  const [posterFailed, setPosterFailed] = useState(false);

  useEffect(() => {
    setPosterFailed(false);
  }, [posterSrc]);

  return (
    <div
      aria-hidden="true"
      className="hidden sm:flex pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-4 z-20 w-[72px] md:w-[84px] aspect-[2/3] rounded-[var(--radius-md)] border border-line bg-subtle overflow-hidden shadow-xl items-center justify-center text-ink-dim opacity-0 scale-95 group-hover:opacity-100 group-hover:scale-100 group-focus-within:opacity-100 group-focus-within:scale-100 transition-all duration-150"
    >
      {posterSrc && !posterFailed ? (
        <img
          src={posterSrc}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setPosterFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : item.media_type === "tv" ? (
        <Tv className="w-6 h-6" strokeWidth={1.35} />
      ) : (
        <Film className="w-6 h-6" strokeWidth={1.35} />
      )}
    </div>
  );
}

export function ProfilePage({
  user,
  items,
  entriesByMediaKey,
  onOpenDetail,
  onSaveEntry,
  onDeleteEntry,
}: ProfilePageProps) {
  const [mediaFilter, setMediaFilter] = useState<MediaType>("tv");
  const [editingItem, setEditingItem] = useState<Media | null>(null);

  // All favorited shows & movies together regardless of the active TV/Movies filter
  const favoritedItems = items.filter((item) =>
    Boolean(
      entriesByMediaKey[getMediaKey(item.tmdb_id, item.media_type)]?.is_favorite,
    ),
  );

  const filteredByType = items.filter((item) => item.media_type === mediaFilter);
  const itemsInList = filteredByType.filter((item) =>
    Boolean(entriesByMediaKey[getMediaKey(item.tmdb_id, item.media_type)]),
  );

  const countForStatus = (status: (typeof ENTRY_STATUS_OPTIONS)[number]["value"]) =>
    filteredByType.filter(
      (item) =>
        entriesByMediaKey[getMediaKey(item.tmdb_id, item.media_type)]?.status ===
        status,
    ).length;

  const initial = user.username.slice(0, 1).toUpperCase();
  const editingEntry = editingItem
    ? entriesByMediaKey[getMediaKey(editingItem.tmdb_id, editingItem.media_type)]
    : undefined;

  return (
    <div className="max-w-5xl mx-auto w-full space-y-8 pb-8 px-0 sm:px-20 md:px-24">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink-strong">
        Profile
      </h1>

      <section
        aria-label="Account summary"
        className="rounded-[var(--radius-xl)] border border-line bg-surface p-[var(--space-card)]"
      >
        <div className="flex items-center gap-4 min-w-0">
          <div
            aria-hidden="true"
            className="h-12 w-12 rounded-[var(--radius-lg)] bg-accent text-accent-fg font-display text-lg font-semibold flex items-center justify-center shrink-0"
          >
            {initial}
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold tracking-tight text-ink-strong truncate">
              {user.username}
            </h2>
            <p className="text-xs text-ink-subtle">Member</p>
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-line-subtle grid grid-cols-2 sm:grid-cols-5 gap-4">
          {ENTRY_STATUS_OPTIONS.map((opt) => (
            <div key={opt.value}>
              <div className="text-xs text-ink-subtle">{opt.label}</div>
              <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-ink-strong">
                {countForStatus(opt.value)}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Favorites section above the entire entry list, showing all favorited shows & movies */}
      <section aria-label="Favorites" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold tracking-tight text-ink-strong">
            Favorites
          </h2>
          <span className="font-mono tabular-nums text-xs text-ink-subtle">
            {favoritedItems.length}
          </span>
        </div>

        {favoritedItems.length === 0 ? (
          <div className="rounded-[var(--radius-xl)] border border-line bg-faint px-4 py-4">
            <p className="text-xs text-ink-faint">Empty</p>
          </div>
        ) : (
          <div className="px-6 sm:px-0">
            <HorizontalSlider
              itemCount={favoritedItems.length}
              leftAriaLabel="Scroll favorites left"
              rightAriaLabel="Scroll favorites right"
              arrowTopClassName="top-[108px]"
            >
              {favoritedItems.map((item) => {
                const key = getMediaKey(item.tmdb_id, item.media_type);
                return (
                  <FavoriteMediaCard
                    key={`fav-${key}`}
                    item={item}
                    entry={entriesByMediaKey[key]}
                    onOpenDetail={onOpenDetail}
                  />
                );
              })}
            </HorizontalSlider>
          </div>
        )}
      </section>

      <div className="flex items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Filter profile lists by media type"
          className="inline-flex items-center gap-1 p-1 rounded-[var(--radius-lg)] bg-subtle border border-line-subtle"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mediaFilter === "tv"}
            onClick={() => setMediaFilter("tv")}
            className={`px-3 py-1.5 rounded-[var(--radius-md)] text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong ${
              mediaFilter === "tv"
                ? "bg-surface dark:bg-elevated text-ink-strong border border-line-subtle"
                : "text-ink-subtle hover:text-ink-strong border border-transparent"
            }`}
          >
            TV Shows
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mediaFilter === "movie"}
            onClick={() => setMediaFilter("movie")}
            className={`px-3 py-1.5 rounded-[var(--radius-md)] text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong ${
              mediaFilter === "movie"
                ? "bg-surface dark:bg-elevated text-ink-strong border border-line-subtle"
                : "text-ink-subtle hover:text-ink-strong border border-transparent"
            }`}
          >
            Movies
          </button>
        </div>

        <span className="font-mono tabular-nums text-xs text-ink-subtle whitespace-nowrap">
          {itemsInList.length} total
        </span>
      </div>

      {/* Entry list grouped by status */}
      <div className="space-y-6">
        {ENTRY_STATUS_OPTIONS.map((section) => {
          const sectionItems = filteredByType.filter(
            (item) =>
              entriesByMediaKey[getMediaKey(item.tmdb_id, item.media_type)]
                ?.status === section.value,
          );

          return (
            <section
              key={section.value}
              aria-label={section.label}
              className="space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-semibold tracking-tight text-ink-strong">
                  {section.label}
                </h2>
                <span className="font-mono tabular-nums text-xs text-ink-subtle">
                  {sectionItems.length}
                </span>
              </div>

              {sectionItems.length === 0 ? (
                <div className="rounded-[var(--radius-xl)] border border-line bg-faint px-4 py-4">
                  <p className="text-xs text-ink-faint">Empty</p>
                </div>
              ) : (
                <ul className="rounded-[var(--radius-xl)] border border-line bg-surface divide-y divide-line-subtle">
                  {sectionItems.map((item) => {
                    const key = getMediaKey(item.tmdb_id, item.media_type);
                    const entry = entriesByMediaKey[key];
                    return (
                      <li
                        key={key}
                        className="group relative px-4 py-3 flex flex-wrap items-center justify-between gap-3 hover:bg-hover/40 transition-colors first:rounded-t-[calc(var(--radius-xl)-1px)] last:rounded-b-[calc(var(--radius-xl)-1px)]"
                      >
                        <HoverPosterPreview item={item} />

                        <button
                          type="button"
                          onClick={() => onOpenDetail(item)}
                          className="min-w-0 flex-1 text-left group/link focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong rounded-[var(--radius-xs)]"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-sm font-medium text-ink-strong truncate group-hover/link:underline underline-offset-4">
                              {item.title}
                            </span>
                            {entry?.is_favorite && (
                              <span className="h-4.5 w-4.5 rounded-[var(--radius-xs)] bg-neutral-900 dark:bg-hover text-white inline-flex items-center justify-center shrink-0">
                                <Heart
                                  className="w-3 h-3 text-white"
                                  strokeWidth={1.75}
                                  fill="currentColor"
                                />
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-ink-subtle tabular-nums">
                            {item.genres.join(", ") || "—"} · {getMediaYear(item)}
                          </div>
                        </button>

                        <div className="flex items-center gap-2.5 shrink-0">
                          {entry?.user_rating !== null &&
                            entry?.user_rating !== undefined && (
                              <span className="font-mono tabular-nums text-xs text-ink-secondary">
                                {entry.user_rating}/10
                              </span>
                            )}

                          <IconButton
                            variant="outline"
                            size="lg"
                            onClick={() => setEditingItem(item)}
                            aria-label={`Edit entry for ${item.title}`}
                          >
                            <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                          </IconButton>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      <EntryEditorModal
        open={Boolean(editingItem)}
        item={editingItem}
        entry={editingEntry}
        onClose={() => setEditingItem(null)}
        onSaveEntry={onSaveEntry}
        onDeleteEntry={onDeleteEntry}
      />
    </div>
  );
}

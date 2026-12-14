import { useState } from "react";
import { Trash2 } from "lucide-react";
import { formatDateTime, getMediaKey } from "../lib/mediaHelpers";
import type { ActivityLogItem, Media, MediaType, UserEntry } from "../types/media";
import { MediaCard, MediaCardSkeletonGrid } from "./MediaCard";
import { AlertBanner, Button, IconButton } from "./ui";

interface HomePageProps {
  items: Media[];
  entriesByMediaKey: Record<string, UserEntry>;
  activities: ActivityLogItem[];
  activityLoggingEnabled: boolean;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenDetail: (item: Media) => void;
  onToggleTrack: (tmdbId: number, mediaType: MediaType) => Promise<void>;
  onIncrementProgress: (tmdbId: number, mediaType: MediaType) => Promise<void>;
  onDecrementProgress: (tmdbId: number, mediaType: MediaType) => Promise<void>;
  onDeleteActivity: (activityId: string) => Promise<void>;
  onNavigateBrowse: () => void;
}

export function HomePage({
  items,
  entriesByMediaKey,
  activities,
  activityLoggingEnabled,
  loading,
  error,
  onRetry,
  onOpenDetail,
  onToggleTrack,
  onIncrementProgress,
  onDecrementProgress,
  onDeleteActivity,
  onNavigateBrowse,
}: HomePageProps) {
  const [deletingActivityId, setDeletingActivityId] = useState<string | null>(
    null,
  );
  const [activityError, setActivityError] = useState<string | null>(null);
  const [entryError, setEntryError] = useState<string | null>(null);

  const watchingItems = items.filter(
    (item) =>
      entriesByMediaKey[getMediaKey(item.tmdb_id, item.media_type)]?.status ===
      "Watching",
  );

  async function handleToggleTrackItem(tmdbId: number, mediaType: MediaType) {
    setEntryError(null);
    try {
      await onToggleTrack(tmdbId, mediaType);
    } catch (err) {
      setEntryError(
        err instanceof Error ? err.message : "Failed to update tracking.",
      );
    }
  }

  async function handleIncrementProgressItem(
    tmdbId: number,
    mediaType: MediaType,
  ) {
    setEntryError(null);
    try {
      await onIncrementProgress(tmdbId, mediaType);
    } catch (err) {
      setEntryError(
        err instanceof Error ? err.message : "Failed to update progress.",
      );
    }
  }

  async function handleDecrementProgressItem(
    tmdbId: number,
    mediaType: MediaType,
  ) {
    setEntryError(null);
    try {
      await onDecrementProgress(tmdbId, mediaType);
    } catch (err) {
      setEntryError(
        err instanceof Error ? err.message : "Failed to update progress.",
      );
    }
  }

  async function handleDeleteActivityItem(activityId: string) {
    setDeletingActivityId(activityId);
    setActivityError(null);
    try {
      await onDeleteActivity(activityId);
    } catch (err) {
      setActivityError(
        err instanceof Error ? err.message : "Failed to delete activity item.",
      );
    } finally {
      setDeletingActivityId(null);
    }
  }

  return (
    <div className="max-w-6xl mx-auto w-full space-y-10 pb-8">
      <section aria-label="Home" className="space-y-6">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink-strong">
          Home
        </h1>

        {error && <AlertBanner message={error} onRetry={onRetry} />}
        {entryError && <AlertBanner message={entryError} tone="danger" />}

        {loading && watchingItems.length === 0 ? (
          <MediaCardSkeletonGrid count={5} />
        ) : !error && watchingItems.length === 0 ? (
          <div className="rounded-[var(--radius-xl)] border border-line bg-faint p-10 flex flex-col items-center justify-center gap-4 text-center">
            <p className="text-sm text-ink-muted">
              Nothing watching yet.
            </p>
            <Button variant="primary" size="md" onClick={onNavigateBrowse}>
              Browse
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
            {watchingItems.map((item) => {
              const key = getMediaKey(item.tmdb_id, item.media_type);
              return (
                <MediaCard
                  key={key}
                  item={item}
                  entry={entriesByMediaKey[key]}
                  showTrackButton
                  onOpenDetail={onOpenDetail}
                  onToggleTrack={handleToggleTrackItem}
                  onIncrementProgress={handleIncrementProgressItem}
                  onDecrementProgress={handleDecrementProgressItem}
                />
              );
            })}
          </div>
        )}
      </section>

      <section
        aria-label="Activity Feed"
        className="pt-8 border-t border-line-subtle space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold tracking-tight text-ink-strong">
            Activity Feed
          </h2>
          <span className="font-mono tabular-nums text-xs text-ink-subtle">
            {activities.length}
          </span>
        </div>

        {activityError && <AlertBanner message={activityError} tone="danger" />}

        {activities.length === 0 ? (
          <div className="rounded-[var(--radius-xl)] border border-line bg-faint px-5 py-6">
            <p className="text-xs text-ink-subtle">
              {activityLoggingEnabled
                ? "No activity recorded yet."
                : "Activity logging is disabled in Settings."}
            </p>
          </div>
        ) : (
          <ul className="rounded-[var(--radius-xl)] border border-line bg-surface divide-y divide-line-subtle overflow-hidden">
            {activities.map((activity) => {
              const relatedItem =
                activity.tmdb_id !== null
                  ? items.find(
                      (m) =>
                        m.tmdb_id === activity.tmdb_id &&
                        (!activity.media_type ||
                          m.media_type === activity.media_type),
                    )
                  : undefined;
              const isDeleting = deletingActivityId === activity.id;

              return (
                <li
                  key={activity.id}
                  className="px-4 py-3 flex items-center justify-between gap-4 hover:bg-hover/40 transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    {relatedItem ? (
                      <button
                        type="button"
                        onClick={() => onOpenDetail(relatedItem)}
                        className="text-left text-sm text-ink hover:underline underline-offset-4 truncate max-w-full block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong rounded-[var(--radius-xs)]"
                      >
                        {activity.summary}
                      </button>
                    ) : (
                      <div className="text-sm text-ink truncate">
                        {activity.summary}
                      </div>
                    )}
                    <div className="mt-0.5 font-mono tabular-nums text-2xs text-ink-faint">
                      {formatDateTime(activity.created_at, false)}
                    </div>
                  </div>

                  <IconButton
                    variant="outline"
                    size="md"
                    disabled={isDeleting}
                    onClick={() => void handleDeleteActivityItem(activity.id)}
                    aria-label="Delete activity item"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </IconButton>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

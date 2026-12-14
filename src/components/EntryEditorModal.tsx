import { useEffect, useState, type FormEvent } from "react";
import { Heart, Minus, Plus, Trash2 } from "lucide-react";
import { RATING_SCALE } from "../lib/constants";
import {
  formatDateTime,
  getMediaKey,
  getTotalSeasons,
  getTotalUnits,
  parseNumericProgress,
} from "../lib/mediaHelpers";
import {
  ENTRY_STATUS_OPTIONS,
  type DropdownOption,
  type EntryStatus,
  type Media,
  type MediaType,
  type UpsertEntryPayload,
  type UserEntry,
} from "../types/media";
import { SelectDropdown } from "./SelectDropdown";
import { AlertBanner, Button, IconButton, Modal } from "./ui";

interface EntryEditorModalProps {
  open: boolean;
  item: Media | null;
  entry?: UserEntry;
  defaultSeason?: number;
  onClose: () => void;
  onSaveEntry: (
    tmdbId: number,
    mediaType: MediaType,
    payload: UpsertEntryPayload,
  ) => Promise<void>;
  onDeleteEntry: (tmdbId: number, mediaType: MediaType) => Promise<void>;
}

export function EntryEditorModal({
  open,
  item,
  entry,
  defaultSeason = 1,
  onClose,
  onSaveEntry,
  onDeleteEntry,
}: EntryEditorModalProps) {
  const totalSeasons = item ? getTotalSeasons(item) : 1;
  const totalUnits = item ? getTotalUnits(item) : 1;
  const itemKey = item ? getMediaKey(item.tmdb_id, item.media_type) : "";

  const seasonOptions: DropdownOption<string>[] = Array.from(
    { length: totalSeasons },
    (_, i) => ({
      value: String(i + 1),
      label: `Season ${i + 1}`,
    }),
  );

  const [status, setStatus] = useState<EntryStatus>(
    entry?.status ?? "Watching",
  );
  const [userRating, setUserRating] = useState<number | null>(
    entry?.user_rating ?? null,
  );
  const [progressInput, setProgressInput] = useState<string>(
    entry !== undefined ? String(entry.progress) : "0",
  );
  const [currentSeason, setCurrentSeason] = useState<number>(() =>
    Math.max(1, Math.min(entry?.current_season ?? defaultSeason, totalSeasons)),
  );
  const [rewatchCount, setRewatchCount] = useState<number>(
    entry?.rewatch_count ?? 0,
  );
  const [notes, setNotes] = useState<string>(entry?.notes ?? "");
  const [isFavorite, setIsFavorite] = useState<boolean>(
    entry?.is_favorite ?? false,
  );
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !item) return;
    const clampedSeason = Math.max(
      1,
      Math.min(entry?.current_season ?? defaultSeason, totalSeasons),
    );
    setStatus(entry?.status ?? "Watching");
    setUserRating(entry?.user_rating ?? null);
    setProgressInput(entry !== undefined ? String(entry.progress) : "0");
    setCurrentSeason(clampedSeason);
    setRewatchCount(entry?.rewatch_count ?? 0);
    setNotes(entry?.notes ?? "");
    setIsFavorite(entry?.is_favorite ?? false);
    setFormError(null);
  }, [
    open,
    item,
    itemKey,
    totalSeasons,
    defaultSeason,
    entry?.id,
    entry?.status,
    entry?.user_rating,
    entry?.progress,
    entry?.current_season,
    entry?.rewatch_count,
    entry?.notes,
    entry?.is_favorite,
    entry?.updated_at,
  ]);

  if (!item) return null;

  const isTracked = Boolean(entry);
  const modalNumericProgress = parseNumericProgress(progressInput);
  const modalClampedNumeric =
    modalNumericProgress !== null
      ? Math.max(0, Math.min(modalNumericProgress, totalUnits))
      : null;

  function handleStatusChange(nextStatus: EntryStatus) {
    setStatus(nextStatus);
    if (item && item.media_type === "tv" && nextStatus === "Completed") {
      setProgressInput(String(totalUnits));
      setCurrentSeason(totalSeasons);
    }
  }

  function handleProgressChange(nextValue: string) {
    setProgressInput(nextValue);
    if (item && item.media_type === "tv") {
      const parsed = parseNumericProgress(nextValue);
      if (parsed !== null && parsed >= totalUnits) {
        setStatus("Completed");
      }
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!item) return;
    setSaving(true);
    setFormError(null);

    const trimmedProgress = progressInput.trim() || "0";
    let normalizedProgress: string | number = /^\d+$/.test(trimmedProgress)
      ? Number(trimmedProgress)
      : trimmedProgress;

    const shouldAutoComplete =
      item.media_type === "tv" &&
      typeof normalizedProgress === "number" &&
      normalizedProgress >= totalUnits;

    const effectiveStatus = shouldAutoComplete ? "Completed" : status;
    let effectiveSeason = item.media_type === "tv" ? currentSeason : 1;

    if (item.media_type === "tv" && effectiveStatus === "Completed") {
      normalizedProgress = totalUnits;
      effectiveSeason = totalSeasons;
    }

    try {
      await onSaveEntry(item.tmdb_id, item.media_type, {
        status: effectiveStatus,
        user_rating: userRating,
        progress: normalizedProgress,
        current_season: effectiveSeason,
        rewatch_count: rewatchCount,
        notes,
        is_favorite: isFavorite,
      });
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save entry.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove() {
    if (!item) return;
    setDeleting(true);
    setFormError(null);
    try {
      await onDeleteEntry(item.tmdb_id, item.media_type);
      onClose();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to remove entry.",
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Your Entry"
      subtitle={`${item.title}${
        entry ? ` · Updated ${formatDateTime(entry.updated_at)}` : ""
      }`}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-ink-muted">
              Status
            </label>
            <SelectDropdown
              ariaLabel="Entry status"
              align="left"
              value={status}
              options={ENTRY_STATUS_OPTIONS}
              onChange={handleStatusChange}
            />
          </div>

          {item.media_type === "tv" && (
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-ink-muted">
                Current Season
              </label>
              <SelectDropdown
                ariaLabel="Current season"
                align="left"
                value={String(currentSeason)}
                options={seasonOptions}
                onChange={(val) => setCurrentSeason(Number(val))}
              />
            </div>
          )}

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="modal-entry-progress"
                className="block text-xs font-medium text-ink-muted"
              >
                Progress
              </label>
              <span className="font-mono tabular-nums text-2xs text-ink-faint">
                / {totalUnits} {item.media_type === "movie" ? "watch" : "ep"}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <input
                id="modal-entry-progress"
                type="text"
                value={progressInput}
                onChange={(e) => handleProgressChange(e.target.value)}
                placeholder="0 or S01E01"
                className="flex-1 min-w-0 h-9 px-3 rounded-[var(--radius-lg)] font-mono tabular-nums text-xs bg-subtle border border-line text-ink placeholder:text-ink-faint focus:outline-none focus:border-line-focus transition-colors"
              />

              {modalClampedNumeric !== null && (
                <div className="flex items-center gap-1 shrink-0">
                  <IconButton
                    variant="outline"
                    size="lg"
                    disabled={modalClampedNumeric <= 0}
                    onClick={() =>
                      handleProgressChange(
                        String(Math.max(0, modalClampedNumeric - 1)),
                      )
                    }
                    aria-label="Decrease progress"
                  >
                    <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </IconButton>
                  <IconButton
                    variant="outline"
                    size="lg"
                    disabled={modalClampedNumeric >= totalUnits}
                    onClick={() =>
                      handleProgressChange(
                        String(Math.min(totalUnits, modalClampedNumeric + 1)),
                      )
                    }
                    aria-label="Increase progress"
                  >
                    <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </IconButton>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="modal-entry-rewatches"
              className="block text-xs font-medium text-ink-muted"
            >
              Rewatches
            </label>
            <div className="flex items-center gap-2">
              <IconButton
                variant="outline"
                size="lg"
                disabled={rewatchCount <= 0}
                onClick={() => setRewatchCount((prev) => Math.max(0, prev - 1))}
                aria-label="Decrease rewatch count"
              >
                <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
              </IconButton>

              <input
                id="modal-entry-rewatches"
                type="number"
                min={0}
                max={999}
                value={rewatchCount}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  if (Number.isFinite(parsed)) {
                    setRewatchCount(
                      Math.max(0, Math.min(999, Math.floor(parsed))),
                    );
                  } else if (e.target.value === "") {
                    setRewatchCount(0);
                  }
                }}
                className="flex-1 min-w-0 h-9 px-3 rounded-[var(--radius-lg)] font-mono tabular-nums text-center text-xs bg-subtle border border-line text-ink focus:outline-none focus:border-line-focus transition-colors"
              />

              <IconButton
                variant="outline"
                size="lg"
                disabled={rewatchCount >= 999}
                onClick={() =>
                  setRewatchCount((prev) => Math.min(999, prev + 1))
                }
                aria-label="Increase rewatch count"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
              </IconButton>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-ink-muted">Rating</span>
            <div className="flex items-center gap-2">
              <span className="font-mono tabular-nums text-xs text-ink-subtle">
                {userRating !== null ? `${userRating} / 10` : "Unrated"}
              </span>
              {userRating !== null && (
                <button
                  type="button"
                  onClick={() => setUserRating(null)}
                  className="text-2xs font-medium text-ink-subtle hover:text-ink-strong underline underline-offset-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong rounded-[var(--radius-xs)]"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          <div
            role="radiogroup"
            aria-label="User rating from 1 to 10"
            className="grid grid-cols-5 sm:grid-cols-10 gap-1.5"
          >
            {RATING_SCALE.map((score) => {
              const selected = userRating === score;
              return (
                <button
                  key={score}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setUserRating(selected ? null : score)}
                  className={`h-9 rounded-[var(--radius-md)] font-mono tabular-nums text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong ${
                    selected
                      ? "bg-accent text-accent-fg"
                      : "border border-line text-ink-muted hover:bg-hover"
                  }`}
                >
                  {score}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="modal-entry-notes"
            className="block text-xs font-medium text-ink-muted"
          >
            Notes
          </label>
          <textarea
            id="modal-entry-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Write personal notes..."
            className="w-full px-3 py-2.5 rounded-[var(--radius-lg)] text-sm bg-subtle border border-line text-ink placeholder:text-ink-faint focus:outline-none focus:border-line-focus transition-colors resize-y"
          />
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-line-subtle">
          <button
            type="button"
            onClick={() => setIsFavorite((prev) => !prev)}
            className="inline-flex items-center gap-2 text-xs font-medium text-ink-secondary hover:text-ink-strong transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong rounded-[var(--radius-md)] pr-1.5 py-0.5"
          >
            <span
              className={`h-6 w-6 rounded-[var(--radius-md)] flex items-center justify-center transition-colors ${
                isFavorite
                  ? "bg-neutral-900 dark:bg-hover text-white"
                  : "text-ink-faint"
              }`}
            >
              <Heart
                className="w-3.5 h-3.5"
                strokeWidth={1.75}
                fill={isFavorite ? "currentColor" : "none"}
              />
            </span>
            <span>{isFavorite ? "Favorited" : "Mark as favorite"}</span>
          </button>
        </div>

        {formError && <AlertBanner message={formError} tone="danger" />}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={saving || deleting}
          >
            {saving
              ? "Saving..."
              : isTracked
                ? "Save Entry"
                : "Save to List"}
          </Button>

          {isTracked && (
            <Button
              variant="outline"
              size="sm"
              disabled={saving || deleting}
              onClick={handleRemove}
            >
              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{deleting ? "Removing..." : "Remove"}</span>
            </Button>
          )}
        </div>
      </form>
    </Modal>
  );
}

import { useMemo, useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { TYPE_FILTER_OPTIONS } from "../lib/constants";
import {
  getMediaKey,
  getMediaTypeLabel,
  getMediaYear,
  getSeasonEpisodeCounts,
  getTotalUnits,
} from "../lib/mediaHelpers";
import type {
  CastMember,
  Media,
  MediaType,
  TypeFilter,
  UpdateMediaPayload,
} from "../types/media";
import { SelectDropdown } from "./SelectDropdown";
import {
  AlertBanner,
  Button,
  IconButton,
  Modal,
  SearchInput,
  StatusBadge,
} from "./ui";

interface AdminEntriesPageProps {
  items: Media[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onUpdateMedia: (
    tmdbId: number,
    mediaType: MediaType,
    payload: UpdateMediaPayload,
  ) => Promise<void>;
}

export function AdminEntriesPage({
  items,
  loading,
  error,
  onRetry,
  onUpdateMedia,
}: AdminEntriesPageProps) {
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [editingItem, setEditingItem] = useState<Media | null>(null);

  const [title, setTitle] = useState("");
  const [mediaType, setMediaType] = useState<MediaType>("movie");
  const [releaseDate, setReleaseDate] = useState("");
  const [genresText, setGenresText] = useState("");
  const [voteAverage, setVoteAverage] = useState("7.5");
  const [runtime, setRuntime] = useState("");
  const [seasons, setSeasons] = useState("1");
  const [seasonEpisodeCounts, setSeasonEpisodeCounts] = useState<string[]>([
    "1",
  ]);
  const [posterPath, setPosterPath] = useState("");
  const [backdropPath, setBackdropPath] = useState("");
  const [overview, setOverview] = useState("");
  const [castList, setCastList] = useState<CastMember[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function openEditor(item: Media) {
    setEditingItem(item);
    setTitle(item.title);
    setMediaType(item.media_type);
    setReleaseDate(item.release_date);
    setGenresText(item.genres.join(", "));
    setVoteAverage(String(item.vote_average));
    setRuntime(item.runtime !== undefined ? String(item.runtime) : "");
    const initialSeasons =
      item.number_of_seasons !== undefined ? item.number_of_seasons : 1;
    setSeasons(String(initialSeasons));
    const counts =
      item.media_type === "tv"
        ? getSeasonEpisodeCounts(item).map(String)
        : ["1"];
    setSeasonEpisodeCounts(counts);
    setPosterPath(item.poster_path);
    setBackdropPath(item.backdrop_path);
    setOverview(item.overview);
    setCastList(item.cast.map((member) => ({ ...member })));
    setFormError(null);
  }

  function handleSeasonsChange(nextRaw: string) {
    setSeasons(nextRaw);
    const parsed = Math.floor(Number(nextRaw));
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 200) return;
    setSeasonEpisodeCounts((prev) => {
      if (parsed === prev.length) return prev;
      if (parsed < prev.length) return prev.slice(0, parsed);
      const fallback = prev[prev.length - 1] || "8";
      return [
        ...prev,
        ...Array.from({ length: parsed - prev.length }, () => fallback),
      ];
    });
  }

  function handleSeasonEpisodeCountChange(index: number, value: string) {
    setSeasonEpisodeCounts((prev) =>
      prev.map((count, idx) => (idx === index ? value : count)),
    );
  }

  function handleCastChange(
    index: number,
    field: "name" | "character" | "profile_path",
    value: string,
  ) {
    setCastList((prev) =>
      prev.map((member, idx) =>
        idx === index ? { ...member, [field]: value } : member,
      ),
    );
  }

  function handleAddCastRow() {
    if (castList.length >= 30) return;
    setCastList((prev) => [
      ...prev,
      { name: "", character: "", profile_path: "" },
    ]);
  }

  function handleRemoveCastRow(index: number) {
    setCastList((prev) => prev.filter((_, idx) => idx !== index));
  }

  async function handleSubmitEdit(e: FormEvent) {
    e.preventDefault();
    if (!editingItem) return;
    setSaving(true);
    setFormError(null);

    const parsedGenres = genresText
      .split(",")
      .map((g) => g.trim())
      .filter(Boolean);
    const parsedVote = Number(voteAverage);
    const cleanedCast = castList
      .map((m) => ({
        name: m.name.trim(),
        character: m.character.trim(),
        ...(m.role ? { role: m.role } : {}),
        ...(m.profile_path?.trim()
          ? { profile_path: m.profile_path.trim() }
          : {}),
      }))
      .filter((m) => m.name && m.character);

    const parsedSeasonsCount = Number(seasons);
    const numericSeasonCounts =
      mediaType === "tv" ? seasonEpisodeCounts.map((c) => Number(c)) : [];
    const totalEpisodes = numericSeasonCounts.reduce(
      (sum, c) => sum + (Number.isFinite(c) ? Math.floor(c) : 0),
      0,
    );

    try {
      await onUpdateMedia(editingItem.tmdb_id, editingItem.media_type, {
        media_type: editingItem.media_type,
        title: title.trim(),
        overview: overview.trim(),
        poster_path: posterPath.trim(),
        backdrop_path: backdropPath.trim(),
        release_date: releaseDate.trim(),
        genres: parsedGenres,
        vote_average: Number.isFinite(parsedVote) ? parsedVote : 0,
        runtime:
          mediaType === "movie" && runtime.trim() !== ""
            ? Number(runtime)
            : null,
        number_of_seasons: mediaType === "tv" ? parsedSeasonsCount : null,
        number_of_episodes: mediaType === "tv" ? totalEpisodes : null,
        season_episode_counts: mediaType === "tv" ? numericSeasonCounts : null,
        cast: cleanedCast,
      });
      setEditingItem(null);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to update entry.",
      );
    } finally {
      setSaving(false);
    }
  }

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (typeFilter !== "all" && item.media_type !== typeFilter) return false;
      if (q) {
        const haystack =
          `${item.tmdb_id} ${item.title} ${item.genres.join(" ")} ${item.release_date}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [items, query, typeFilter]);

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink-strong">
          Entry Management
        </h1>

        <span className="font-mono tabular-nums text-xs text-ink-subtle whitespace-nowrap">
          {filteredItems.length} of {items.length}
        </span>
      </div>

      <div className="pb-4 border-b border-line flex flex-col sm:flex-row sm:items-center gap-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search entries by title, genre, or TMDB ID..."
          ariaLabel="Search entries"
          className="flex-1 min-w-0"
        />

        <SelectDropdown
          ariaLabel="Filter entries by type"
          value={typeFilter}
          options={TYPE_FILTER_OPTIONS}
          onChange={setTypeFilter}
        />
      </div>

      {error && <AlertBanner message={error} onRetry={onRetry} />}

      {loading && items.length === 0 ? (
        <div className="space-y-2">
          {Array.from({ length: 6 }, (_, index) => (
            <div
              key={index}
              className="h-14 rounded-[var(--radius-lg)] border border-line bg-subtle dark:bg-surface animate-pulse"
            />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-[var(--radius-xl)] border border-line bg-faint p-10 text-center">
          <p className="text-sm text-ink-muted">
            No matching entries.
          </p>
        </div>
      ) : (
        <ul className="rounded-[var(--radius-xl)] border border-line bg-surface divide-y divide-line-subtle overflow-hidden">
          {filteredItems.map((item) => (
            <li
              key={getMediaKey(item.tmdb_id, item.media_type)}
              className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-hover/40 transition-colors"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-sm font-medium text-ink-strong truncate">
                    {item.title}
                  </span>
                  <StatusBadge
                    label={`${item.media_type.toUpperCase()} #${item.tmdb_id}`}
                  />
                </div>
                <div className="text-xs text-ink-subtle tabular-nums">
                  {getMediaTypeLabel(item.media_type)} · {getMediaYear(item)} ·{" "}
                  {item.genres.join(", ") || "—"} · {item.vote_average.toFixed(1)}{" "}
                  / 10
                  {item.media_type === "movie" && item.runtime !== undefined
                    ? ` · ${item.runtime} min`
                    : ""}
                  {item.media_type === "tv"
                    ? ` · ${item.number_of_seasons ?? 1}s / ${getTotalUnits(item)} ep`
                    : ""}
                </div>
              </div>

              <Button
                variant="outline"
                size="xs"
                onClick={() => openEditor(item)}
                className="shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Edit</span>
              </Button>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={Boolean(editingItem)}
        onClose={() => setEditingItem(null)}
        title="Edit Entry"
        subtitle={
          editingItem ? (
            <span className="font-mono tabular-nums">
              tmdb_id: {editingItem.tmdb_id}
            </span>
          ) : undefined
        }
        size="lg"
      >
        <form onSubmit={handleSubmitEdit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-media-title"
                className="block text-xs font-medium text-ink-muted"
              >
                Title
              </label>
              <input
                id="admin-media-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full h-9 px-3 rounded-[var(--radius-lg)] text-sm bg-subtle border border-line text-ink focus:outline-none focus:border-line-focus transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-ink-muted">
                Type
              </span>
              <div className="w-full h-9 px-3 rounded-[var(--radius-lg)] text-xs bg-faint border border-line-subtle text-ink-muted flex items-center">
                {getMediaTypeLabel(mediaType)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-media-release"
                className="block text-xs font-medium text-ink-muted"
              >
                Release Date (YYYY-MM-DD)
              </label>
              <input
                id="admin-media-release"
                type="text"
                value={releaseDate}
                onChange={(e) => setReleaseDate(e.target.value)}
                placeholder="2025-03-14"
                className="w-full h-9 px-3 rounded-[var(--radius-lg)] font-mono tabular-nums text-xs bg-subtle border border-line text-ink focus:outline-none focus:border-line-focus transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-media-rating"
                className="block text-xs font-medium text-ink-muted"
              >
                Rating (0–10)
              </label>
              <input
                id="admin-media-rating"
                type="number"
                step="0.1"
                min="0"
                max="10"
                required
                value={voteAverage}
                onChange={(e) => setVoteAverage(e.target.value)}
                className="w-full h-9 px-3 rounded-[var(--radius-lg)] font-mono tabular-nums text-xs bg-subtle border border-line text-ink focus:outline-none focus:border-line-focus transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-media-genres"
                className="block text-xs font-medium text-ink-muted"
              >
                Genres (comma-separated)
              </label>
              <input
                id="admin-media-genres"
                type="text"
                value={genresText}
                onChange={(e) => setGenresText(e.target.value)}
                placeholder="Sci-Fi, Thriller"
                className="w-full h-9 px-3 rounded-[var(--radius-lg)] text-xs bg-subtle border border-line text-ink focus:outline-none focus:border-line-focus transition-colors"
              />
            </div>

            {mediaType === "movie" ? (
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-media-runtime"
                  className="block text-xs font-medium text-ink-muted"
                >
                  Runtime (minutes)
                </label>
                <input
                  id="admin-media-runtime"
                  type="number"
                  min="1"
                  max="1000"
                  value={runtime}
                  onChange={(e) => setRuntime(e.target.value)}
                  className="w-full h-9 px-3 rounded-[var(--radius-lg)] font-mono tabular-nums text-xs bg-subtle border border-line text-ink focus:outline-none focus:border-line-focus transition-colors"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label
                  htmlFor="admin-media-seasons"
                  className="block text-xs font-medium text-ink-muted"
                >
                  Seasons ({seasonEpisodeCounts.reduce((sum, c) => sum + (Number(c) || 0), 0)} total ep)
                </label>
                <input
                  id="admin-media-seasons"
                  type="number"
                  min="1"
                  max="200"
                  required
                  value={seasons}
                  onChange={(e) => handleSeasonsChange(e.target.value)}
                  className="w-full h-9 px-3 rounded-[var(--radius-lg)] font-mono tabular-nums text-xs bg-subtle border border-line text-ink focus:outline-none focus:border-line-focus transition-colors"
                />
              </div>
            )}
          </div>

          {mediaType === "tv" && (
            <div className="space-y-2">
              <span className="block text-xs font-medium text-ink-muted">
                Episodes per Season
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                {seasonEpisodeCounts.map((count, index) => (
                  <div key={index} className="space-y-1">
                    <label
                      htmlFor={`admin-media-season-${index + 1}`}
                      className="block font-mono text-2xs text-ink-faint"
                    >
                      Season {index + 1}
                    </label>
                    <input
                      id={`admin-media-season-${index + 1}`}
                      type="number"
                      min="1"
                      max="2000"
                      required
                      value={count}
                      onChange={(e) =>
                        handleSeasonEpisodeCountChange(index, e.target.value)
                      }
                      className="w-full h-8 px-2.5 rounded-[var(--radius-md)] font-mono tabular-nums text-xs bg-subtle border border-line text-ink focus:outline-none focus:border-line-focus transition-colors"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-media-poster"
                className="block text-xs font-medium text-ink-muted"
              >
                Poster Path
              </label>
              <input
                id="admin-media-poster"
                type="text"
                value={posterPath}
                onChange={(e) => setPosterPath(e.target.value)}
                className="w-full h-9 px-3 rounded-[var(--radius-lg)] font-mono text-xs bg-subtle border border-line text-ink focus:outline-none focus:border-line-focus transition-colors"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="admin-media-backdrop"
                className="block text-xs font-medium text-ink-muted"
              >
                Backdrop Path
              </label>
              <input
                id="admin-media-backdrop"
                type="text"
                value={backdropPath}
                onChange={(e) => setBackdropPath(e.target.value)}
                className="w-full h-9 px-3 rounded-[var(--radius-lg)] font-mono text-xs bg-subtle border border-line text-ink focus:outline-none focus:border-line-focus transition-colors"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-media-overview"
              className="block text-xs font-medium text-ink-muted"
            >
              Overview
            </label>
            <textarea
              id="admin-media-overview"
              rows={3}
              value={overview}
              onChange={(e) => setOverview(e.target.value)}
              className="w-full px-3 py-2.5 rounded-[var(--radius-lg)] text-sm bg-subtle border border-line text-ink focus:outline-none focus:border-line-focus transition-colors resize-y"
            />
          </div>

          <div className="space-y-2 pt-2 border-t border-line-subtle">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-ink-muted">
                Cast
              </span>
              <Button
                variant="outline"
                size="xs"
                onClick={handleAddCastRow}
                disabled={castList.length >= 30}
              >
                <Plus className="w-3 h-3" strokeWidth={1.75} />
                <span>Add Cast</span>
              </Button>
            </div>

            {castList.length > 0 && (
              <div className="space-y-2">
                {castList.map((member, index) => (
                  <div key={index} className="grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-2">
                    <input
                      type="text"
                      value={member.name}
                      onChange={(e) =>
                        handleCastChange(index, "name", e.target.value)
                      }
                      placeholder="Actor name"
                      aria-label={`Actor ${index + 1}`}
                      className="min-w-0 h-8 px-2.5 rounded-[var(--radius-md)] text-xs bg-subtle border border-line text-ink placeholder:text-ink-faint focus:outline-none focus:border-line-focus transition-colors"
                    />
                    <input
                      type="text"
                      value={member.character}
                      onChange={(e) =>
                        handleCastChange(index, "character", e.target.value)
                      }
                      placeholder="Character name"
                      aria-label={`Character ${index + 1}`}
                      className="min-w-0 h-8 px-2.5 rounded-[var(--radius-md)] text-xs bg-subtle border border-line text-ink placeholder:text-ink-faint focus:outline-none focus:border-line-focus transition-colors"
                    />
                    <input
                      type="text"
                      value={member.profile_path ?? ""}
                      onChange={(e) =>
                        handleCastChange(index, "profile_path", e.target.value)
                      }
                      placeholder="Profile image URL/path"
                      aria-label={`Profile image ${index + 1}`}
                      className="min-w-0 h-8 px-2.5 rounded-[var(--radius-md)] font-mono text-xs bg-subtle border border-line text-ink placeholder:text-ink-faint focus:outline-none focus:border-line-focus transition-colors"
                    />
                    <IconButton
                      variant="outline"
                      size="md"
                      onClick={() => handleRemoveCastRow(index)}
                      aria-label={`Remove cast row ${index + 1}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </IconButton>
                  </div>
                ))}
              </div>
            )}
          </div>

          {formError && <AlertBanner message={formError} tone="danger" />}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-line-subtle">
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => setEditingItem(null)}
              className="px-3.5"
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" size="md" disabled={saving}>
              {saving ? "Saving..." : "Save Changes"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

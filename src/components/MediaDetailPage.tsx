import { useEffect, useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Film,
  Heart,
  Plus,
  Tv,
  User,
} from "lucide-react";
import { RATING_SCALE, SEGMENT_WIDTH_CLASSES } from "../lib/constants";
import {
  formatReleaseDate,
  getMediaKey,
  getMediaTypeLabel,
  getMediaYear,
  getSeasonEpisodeRange,
  getTotalSeasons,
  getTotalUnits,
  parseNumericProgress,
  resolveImageUrl,
} from "../lib/mediaHelpers";
import type {
  DropdownOption,
  Media,
  MediaType,
  UpsertEntryPayload,
  UserEntry,
} from "../types/media";
import { EntryEditorModal } from "./EntryEditorModal";
import { SelectDropdown } from "./SelectDropdown";
import { AlertBanner, HorizontalSlider } from "./ui";

interface MediaDetailPageProps {
  item: Media;
  entry?: UserEntry;
  readOnly?: boolean;
  loadingDetails?: boolean;
  detailError?: string | null;
  onBack: () => void;
  onSaveEntry: (
    tmdbId: number,
    mediaType: MediaType,
    payload: UpsertEntryPayload,
  ) => Promise<void>;
  onDeleteEntry: (tmdbId: number, mediaType: MediaType) => Promise<void>;
  onSetProgress: (
    tmdbId: number,
    mediaType: MediaType,
    progress: string | number,
    currentSeason?: number,
  ) => Promise<void>;
  onToggleFavorite: (tmdbId: number, mediaType: MediaType) => Promise<void>;
}

function SegmentedRatingBar({
  value,
  label,
}: {
  value: number;
  label: string;
}) {
  const clamped = Math.max(0, Math.min(10, value));
  return (
    <div
      role="img"
      aria-label={label}
      className="mt-2 w-36 sm:w-44 h-2.5 grid grid-cols-10 gap-0.5"
    >
      {RATING_SCALE.map((segment) => {
        const fillRatio = Math.max(0, Math.min(1, clamped - (segment - 1)));
        const step = Math.round(fillRatio * 10);
        const widthClass = SEGMENT_WIDTH_CLASSES[step] ?? "w-0";
        return (
          <div
            key={segment}
            className="h-full bg-line rounded-[2px] overflow-hidden"
          >
            {step > 0 && <div className={`h-full bg-accent ${widthClass}`} />}
          </div>
        );
      })}
    </div>
  );
}

function CastMemberCard({
  member,
}: {
  member: Media["cast"][number];
}) {
  const profileSrc = resolveImageUrl(member.profile_path, "profile");
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [profileSrc]);

  return (
    <div className="w-[156px] sm:w-[172px] shrink-0 flex flex-col">
      <div className="w-full aspect-[3/4] rounded-[var(--radius-lg)] border border-line bg-subtle overflow-hidden flex items-center justify-center text-ink-dim">
        {profileSrc && !imageFailed ? (
          <img
            src={profileSrc}
            alt={member.name}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <User className="w-10 h-10" strokeWidth={1.35} aria-hidden="true" />
        )}
      </div>
      <div className="mt-2.5 min-w-0">
        <div className="font-display text-sm font-semibold text-ink-strong truncate">
          {member.character}
        </div>
        <div className="mt-0.5 text-xs text-ink-subtle truncate">
          {member.name}
        </div>
      </div>
    </div>
  );
}

export function MediaDetailPage({
  item,
  entry,
  readOnly = false,
  loadingDetails = false,
  detailError = null,
  onBack,
  onSaveEntry,
  onDeleteEntry,
  onSetProgress,
  onToggleFavorite,
}: MediaDetailPageProps) {
  const [entryModalOpen, setEntryModalOpen] = useState(false);
  const [metadataOpen, setMetadataOpen] = useState(false);
  const itemKey = getMediaKey(item.tmdb_id, item.media_type);

  const totalSeasons = getTotalSeasons(item);
  const seasonOptions: DropdownOption<string>[] = Array.from(
    { length: totalSeasons },
    (_, i) => ({
      value: String(i + 1),
      label: `Season ${i + 1}`,
    }),
  );

  const [selectedSeason, setSelectedSeason] = useState<number>(() =>
    Math.max(1, Math.min(entry?.current_season ?? 1, totalSeasons)),
  );

  const [togglingFavorite, setTogglingFavorite] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const posterSrc = resolveImageUrl(item.poster_path, "poster");
  const backdropSrc = resolveImageUrl(item.backdrop_path, "backdrop");
  const [posterFailed, setPosterFailed] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);

  useEffect(() => {
    setPosterFailed(false);
  }, [posterSrc]);

  useEffect(() => {
    setBackdropFailed(false);
  }, [backdropSrc]);

  useEffect(() => {
    const clampedSeason = Math.max(
      1,
      Math.min(entry?.current_season ?? 1, totalSeasons),
    );
    setSelectedSeason(clampedSeason);
    setFormError(null);
  }, [itemKey, totalSeasons, entry?.current_season]);

  useEffect(() => {
    setEntryModalOpen(false);
    setMetadataOpen(false);
  }, [itemKey]);

  const year = getMediaYear(item);
  const typeLabel = getMediaTypeLabel(item.media_type);
  const isTracked = Boolean(entry);
  const isEntryFavorite = Boolean(entry?.is_favorite);
  const totalUnits = getTotalUnits(item);
  const numericProgress = parseNumericProgress(entry?.progress);
  const clampedNumeric =
    numericProgress !== null
      ? Math.max(0, Math.min(numericProgress, totalUnits))
      : null;

  const seasonRange = getSeasonEpisodeRange(item, selectedSeason);
  const watchedInSelectedSeason =
    clampedNumeric !== null
      ? Math.max(
          0,
          Math.min(
            seasonRange.seasonCount,
            clampedNumeric - (seasonRange.startEpisode - 1),
          ),
        )
      : 0;

  async function handleQuickFavorite() {
    setTogglingFavorite(true);
    setFormError(null);
    try {
      await onToggleFavorite(item.tmdb_id, item.media_type);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to update favorite.",
      );
    } finally {
      setTogglingFavorite(false);
    }
  }

  async function handleEpisodeToggle(globalEp: number) {
    const nextCount = globalEp === clampedNumeric ? globalEp - 1 : globalEp;
    const clamped = Math.max(0, Math.min(totalUnits, nextCount));
    setFormError(null);
    try {
      await onSetProgress(
        item.tmdb_id,
        item.media_type,
        clamped,
        selectedSeason,
      );
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to update progress.",
      );
    }
  }

  const rawMetadataFields: Array<{ label: string; value: string }> = [
    { label: "tmdb_id", value: String(item.tmdb_id) },
    { label: "media_type", value: item.media_type },
    { label: "release_date", value: item.release_date },
    { label: "vote_average", value: String(item.vote_average) },
    { label: "genres", value: item.genres.join(", ") || "—" },
    ...(item.runtime !== undefined
      ? [{ label: "runtime", value: String(item.runtime) }]
      : []),
    ...(item.number_of_seasons !== undefined
      ? [{ label: "number_of_seasons", value: String(item.number_of_seasons) }]
      : []),
    ...(item.number_of_episodes !== undefined
      ? [
          {
            label: "number_of_episodes",
            value: String(item.number_of_episodes),
          },
        ]
      : []),
    ...(item.season_episode_counts && item.season_episode_counts.length > 0
      ? [
          {
            label: "season_episode_counts",
            value: item.season_episode_counts.join(", "),
          },
        ]
      : []),
    { label: "poster_path", value: item.poster_path },
    { label: "backdrop_path", value: item.backdrop_path },
    ...(entry
      ? [
          { label: "entry.id", value: entry.id },
          { label: "entry.user_id", value: entry.user_id },
          { label: "entry.updated_at", value: entry.updated_at },
        ]
      : []),
  ];

  return (
    <div className="w-full pb-16">
      {/* Full-width monochrome banner spanning edge-to-edge across the top */}
      <div className="relative w-full h-60 sm:h-72 md:h-80 lg:h-[360px] border-b border-line bg-subtle-soft dark:bg-surface px-6 sm:px-14 py-6 flex items-start justify-between overflow-hidden">
        {backdropSrc && !backdropFailed && (
          <>
            <img
              src={backdropSrc}
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              onError={() => setBackdropFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-[50%_22%]"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-t from-canvas via-canvas/35 to-transparent"
            />
          </>
        )}

        <button
          type="button"
          onClick={onBack}
          className="relative z-10 inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--radius-lg)] border border-line bg-banner-pill backdrop-blur-sm text-sm font-medium text-ink-secondary hover:bg-surface dark:hover:bg-hover transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
          <span>Back</span>
        </button>
      </div>

      {/* Scaled-up (~1.5x) centered content column */}
      <div className="max-w-6xl mx-auto px-6 sm:px-14 -mt-24 sm:-mt-28 relative z-10 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-[270px_1fr] gap-8 sm:gap-10 items-start">
          {/* Poster cover + white Add/tracking button + favorite heart button */}
          <div className="w-[240px] sm:w-[270px] space-y-3.5 shrink-0">
            <div className="w-full aspect-[2/3] rounded-[var(--radius-xl)] border border-line bg-subtle overflow-hidden flex items-center justify-center text-ink-dim">
              {posterSrc && !posterFailed ? (
                <img
                  src={posterSrc}
                  alt={`${item.title} poster`}
                  referrerPolicy="no-referrer"
                  onError={() => setPosterFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : item.media_type === "tv" ? (
                <Tv className="w-12 h-12" strokeWidth={1.25} aria-hidden="true" />
              ) : (
                <Film className="w-12 h-12" strokeWidth={1.25} aria-hidden="true" />
              )}
            </div>

            {!readOnly && (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setEntryModalOpen(true)}
                  className="flex-1 h-12 inline-flex items-center justify-center gap-2 px-5 rounded-[var(--radius-lg)] text-sm font-semibold bg-white hover:bg-neutral-100 text-neutral-950 border border-line dark:border-line-strong transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
                >
                  {isTracked ? (
                    <Check className="w-4 h-4 shrink-0" strokeWidth={2.25} />
                  ) : (
                    <Plus className="w-4 h-4 shrink-0" strokeWidth={2} />
                  )}
                  <span>{entry ? entry.status : "Add"}</span>
                </button>

                <button
                  type="button"
                  disabled={togglingFavorite}
                  onClick={handleQuickFavorite}
                  aria-pressed={isEntryFavorite}
                  aria-label={
                    isEntryFavorite
                      ? `Remove ${item.title} from favorites`
                      : `Favorite ${item.title}`
                  }
                  className={`h-12 w-12 rounded-[var(--radius-lg)] border flex items-center justify-center shrink-0 transition-colors disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong ${
                    isEntryFavorite
                      ? "border-neutral-900 dark:border-line-strong bg-neutral-900 dark:bg-muted text-white"
                      : "border-line bg-surface dark:bg-subtle text-ink-faint hover:text-ink-strong"
                  }`}
                >
                  <Heart
                    className="w-5 h-5"
                    strokeWidth={1.75}
                    fill={isEntryFavorite ? "currentColor" : "none"}
                  />
                </button>
              </div>
            )}
          </div>

          {/* Integrated natural media details */}
          <div className="md:pt-32 space-y-6 min-w-0">
            <div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-ink-subtle tabular-nums">
                <span>{year}</span>
                <span aria-hidden="true">·</span>
                <span>{typeLabel}</span>
                {item.genres.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{item.genres.join(" · ")}</span>
                  </>
                )}
              </div>

              <h1 className="mt-2.5 font-display text-4xl sm:text-5xl font-semibold tracking-tight text-ink-strong">
                {item.title}
              </h1>

              <p className="mt-4 text-base sm:text-lg leading-relaxed text-ink-secondary max-w-3xl">
                {item.overview || "No overview available."}
              </p>
            </div>

            <div className="pt-5 border-t border-line-subtle flex flex-wrap gap-x-10 gap-y-4">
              <div>
                <div className="text-xs text-ink-faint">
                  Release Date
                </div>
                <div className="mt-1 text-base font-medium text-ink tabular-nums">
                  {formatReleaseDate(item.release_date)}
                </div>
              </div>

              <div>
                <div className="text-xs text-ink-faint">
                  Rating
                </div>
                <div className="mt-1 font-mono tabular-nums text-base font-medium text-ink">
                  {item.vote_average.toFixed(1)} / 10
                </div>
                <SegmentedRatingBar
                  value={item.vote_average}
                  label={`Rating ${item.vote_average.toFixed(1)} out of 10`}
                />
              </div>

              {item.runtime !== undefined && (
                <div>
                  <div className="text-xs text-ink-faint">
                    Runtime
                  </div>
                  <div className="mt-1 font-mono tabular-nums text-base font-medium text-ink">
                    {item.runtime} min
                  </div>
                </div>
              )}

              {item.number_of_seasons !== undefined && (
                <div>
                  <div className="text-xs text-ink-faint">
                    Seasons
                  </div>
                  <div className="mt-1 font-mono tabular-nums text-base font-medium text-ink">
                    {item.number_of_seasons}
                  </div>
                </div>
              )}

              {item.number_of_episodes !== undefined && (
                <div>
                  <div className="text-xs text-ink-faint">
                    Episodes
                  </div>
                  <div className="mt-1 font-mono tabular-nums text-base font-medium text-ink">
                    {item.number_of_episodes}
                  </div>
                </div>
              )}

              {entry && item.media_type === "tv" && (
                <div>
                  <div className="text-xs text-ink-faint">
                    Current Season
                  </div>
                  <div className="mt-1 font-mono tabular-nums text-base font-medium text-ink">
                    Season {entry.current_season}
                  </div>
                </div>
              )}

              {entry && entry.rewatch_count > 0 && (
                <div>
                  <div className="text-xs text-ink-faint">
                    Rewatches
                  </div>
                  <div className="mt-1 font-mono tabular-nums text-base font-medium text-ink">
                    {entry.rewatch_count}
                  </div>
                </div>
              )}

              {entry?.user_rating !== null &&
                entry?.user_rating !== undefined && (
                  <div>
                    <div className="text-xs text-ink-faint">
                      Your Rating
                    </div>
                    <div className="mt-1 font-mono tabular-nums text-base font-medium text-ink">
                      {entry.user_rating} / 10
                    </div>
                    <SegmentedRatingBar
                      value={entry.user_rating}
                      label={`Your rating ${entry.user_rating} out of 10`}
                    />
                  </div>
                )}
            </div>

            {entry?.notes && (
              <div className="pt-4 border-t border-line-subtle">
                <div className="text-xs text-ink-faint">Notes</div>
                <p className="mt-1.5 text-base text-ink-secondary whitespace-pre-wrap">
                  {entry.notes}
                </p>
              </div>
            )}
          </div>
        </div>

        {detailError && <AlertBanner message={detailError} tone="danger" />}
        {formError && !entryModalOpen && (
          <AlertBanner message={formError} tone="danger" />
        )}

        {/* Episodes Grid with Season Selector for TV Shows */}
        {item.media_type === "tv" && (
          <section
            aria-label="Episodes"
            className="pt-8 border-t border-line-subtle space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="font-display text-lg font-semibold text-ink-strong">
                  Episodes
                </h2>

                <SelectDropdown
                  ariaLabel="Select season"
                  align="left"
                  value={String(selectedSeason)}
                  options={seasonOptions}
                  onChange={(val) => setSelectedSeason(Number(val))}
                />
              </div>

              <span className="font-mono tabular-nums text-sm text-ink-subtle">
                {watchedInSelectedSeason} / {seasonRange.seasonCount}
                {totalSeasons > 1
                  ? ` · ${clampedNumeric !== null ? clampedNumeric : 0} / ${totalUnits} total`
                  : ""}
              </span>
            </div>

            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2.5">
              {Array.from(
                { length: seasonRange.seasonCount },
                (_, index) => {
                  const localEp = index + 1;
                  const globalEp = seasonRange.startEpisode + index;
                  const watched =
                    !readOnly &&
                    clampedNumeric !== null &&
                    globalEp <= clampedNumeric;
                  return (
                    <button
                      key={globalEp}
                      type="button"
                      disabled={readOnly}
                      onClick={
                        readOnly
                          ? undefined
                          : () => void handleEpisodeToggle(globalEp)
                      }
                      aria-label={`Season ${selectedSeason} Episode ${localEp}`}
                      className={`h-11 rounded-[var(--radius-md)] font-mono tabular-nums text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong ${
                        readOnly ? "cursor-default opacity-80" : ""
                      } ${
                        watched
                          ? "bg-accent text-accent-fg"
                          : "border border-line text-ink-muted hover:bg-hover"
                      }`}
                    >
                      {localEp}
                    </button>
                  );
                },
              )}
            </div>
          </section>
        )}

        {/* Character / Actor Cast List Section */}
        {loadingDetails && item.cast.length === 0 ? (
          <section
            aria-label="Cast"
            className="pt-8 border-t border-line-subtle space-y-4"
          >
            <h2 className="font-display text-lg font-semibold text-ink-strong">
              Cast
            </h2>
            <p className="text-xs text-ink-subtle">Loading full details and cast...</p>
          </section>
        ) : item.cast.length > 0 && (
          <section
            aria-label="Cast"
            className="pt-8 border-t border-line-subtle space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-ink-strong">
                Cast
              </h2>
              <span className="font-mono tabular-nums text-sm text-ink-subtle">
                {item.cast.length}
              </span>
            </div>

            <HorizontalSlider
              itemCount={item.cast.length}
              resetKey={itemKey}
              leftAriaLabel="Scroll cast left"
              rightAriaLabel="Scroll cast right"
            >
              {item.cast.map((member, index) => (
                <CastMemberCard
                  key={`${member.name}-${member.character}-${index}`}
                  member={member}
                />
              ))}
            </HorizontalSlider>
          </section>
        )}

        {/* Quiet, understated collapsible Metadata disclosure at the bottom */}
        <section
          aria-label="Metadata"
          className="pt-6 border-t border-line-subtle"
        >
          <button
            type="button"
            aria-expanded={metadataOpen}
            onClick={() => setMetadataOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-2xs font-mono text-ink-faint hover:text-ink-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong rounded-[var(--radius-xs)]"
          >
            <span>Metadata</span>
            <ChevronDown
              className={`w-3 h-3 transition-transform duration-150 ${
                metadataOpen ? "rotate-180" : ""
              }`}
              strokeWidth={1.75}
            />
          </button>

          {metadataOpen && (
            <dl className="mt-3 rounded-[var(--radius-lg)] border border-line-subtle bg-faint p-4 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-x-6 gap-y-3">
              {rawMetadataFields.map((field) => (
                <div key={field.label} className="min-w-0">
                  <dt className="font-mono text-2xs text-ink-faint truncate">
                    {field.label}
                  </dt>
                  <dd className="mt-0.5 font-mono tabular-nums text-xs text-ink-secondary break-all">
                    {field.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      </div>

      {/* Pop-up modal containing the Your Entry menu */}
      <EntryEditorModal
        open={!readOnly && entryModalOpen}
        item={item}
        entry={entry}
        defaultSeason={selectedSeason}
        onClose={() => setEntryModalOpen(false)}
        onSaveEntry={onSaveEntry}
        onDeleteEntry={onDeleteEntry}
      />
    </div>
  );
}

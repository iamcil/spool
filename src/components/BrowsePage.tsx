import { useEffect, useMemo, useState } from "react";
import { browseTmdbMedia, searchTmdbMedia } from "../lib/api";
import {
  BROWSE_CATEGORY_OPTIONS,
  BROWSE_SORT_OPTIONS,
  TYPE_FILTER_OPTIONS,
} from "../lib/constants";
import { getMediaKey } from "../lib/mediaHelpers";
import type {
  BrowseCategory,
  DropdownOption,
  Media,
  SortOrder,
  TypeFilter,
} from "../types/media";
import { MediaCard, MediaCardSkeletonGrid } from "./MediaCard";
import { SelectDropdown } from "./SelectDropdown";
import { AlertBanner, Button, SearchInput } from "./ui";

interface BrowsePageProps {
  items: Media[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onOpenDetail: (item: Media) => void;
  onItemsLoaded: (items: Media[]) => void;
}

export function BrowsePage({
  items,
  loading,
  error,
  onRetry,
  onOpenDetail,
  onItemsLoaded,
}: BrowsePageProps) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [category, setCategory] = useState<BrowseCategory>("trending");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [genreFilter, setGenreFilter] = useState<string>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("default");

  const [browseResults, setBrowseResults] = useState<Media[]>([]);
  const [availableGenres, setAvailableGenres] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalResults, setTotalResults] = useState(0);
  const [tmdbConfigured, setTmdbConfigured] = useState<boolean | null>(null);
  const [tmdbLoading, setTmdbLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [tmdbError, setTmdbError] = useState<string | null>(null);
  const [reloadTick, setReloadTick] = useState(0);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setDebouncedQuery("");
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmed);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    setTmdbLoading(true);
    setTmdbError(null);

    const run = async () => {
      try {
        const res = debouncedQuery
          ? await searchTmdbMedia({
              query: debouncedQuery,
              type: typeFilter,
              page: 1,
            })
          : await browseTmdbMedia({
              type: typeFilter,
              category,
              genre: genreFilter,
              sort: sortOrder,
              page: 1,
            });

        if (cancelled) return;
        setBrowseResults(res.media);
        setPage(res.page);
        setTotalPages(res.totalPages);
        setTotalResults(res.totalResults);
        setTmdbConfigured(res.tmdbConfigured);
        if (res.genres.length > 0) {
          setAvailableGenres(res.genres);
        }
        onItemsLoaded(res.media);
      } catch (err) {
        if (cancelled) return;
        setTmdbError(
          err instanceof Error ? err.message : "Failed to load catalog.",
        );
      } finally {
        if (!cancelled) {
          setTmdbLoading(false);
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [
    debouncedQuery,
    category,
    typeFilter,
    genreFilter,
    sortOrder,
    reloadTick,
    onItemsLoaded,
  ]);

  const genreOptions = useMemo<DropdownOption<string>[]>(() => {
    const unique = new Set<string>(availableGenres);
    for (const item of items) {
      for (const genre of item.genres) {
        const trimmed = genre.trim();
        if (trimmed) unique.add(trimmed);
      }
    }
    const sorted = Array.from(unique).sort((a, b) => a.localeCompare(b));
    return [
      { value: "all", label: "All Genres" },
      ...sorted.map((genre) => ({ value: genre, label: genre })),
    ];
  }, [availableGenres, items]);

  useEffect(() => {
    if (
      genreOptions.length > 1 &&
      genreFilter !== "all" &&
      !genreOptions.some((opt) => opt.value === genreFilter)
    ) {
      setGenreFilter("all");
    }
  }, [genreFilter, genreOptions]);

  const itemsByKey = useMemo(() => {
    const map = new Map<string, Media>();
    for (const item of items) {
      map.set(getMediaKey(item.tmdb_id, item.media_type), item);
    }
    return map;
  }, [items]);

  const displayedItems = useMemo(() => {
    const resolved = browseResults.map(
      (item) => itemsByKey.get(getMediaKey(item.tmdb_id, item.media_type)) ?? item,
    );

    if (!debouncedQuery) {
      return resolved;
    }

    const filtered = resolved.filter((item) => {
      if (typeFilter !== "all" && item.media_type !== typeFilter) return false;
      if (
        genreFilter !== "all" &&
        !item.genres.some(
          (g) => g.toLowerCase() === genreFilter.toLowerCase(),
        )
      ) {
        return false;
      }
      return true;
    });

    if (sortOrder === "default") return filtered;

    return [...filtered].sort((a, b) => {
      if (sortOrder === "title") {
        return a.title.localeCompare(b.title) || a.tmdb_id - b.tmdb_id;
      }
      if (sortOrder === "oldest") {
        return (
          a.release_date.localeCompare(b.release_date) ||
          a.title.localeCompare(b.title)
        );
      }
      return (
        b.release_date.localeCompare(a.release_date) ||
        a.title.localeCompare(b.title)
      );
    });
  }, [browseResults, itemsByKey, debouncedQuery, typeFilter, genreFilter, sortOrder]);

  const hasActiveFilters =
    query.trim() !== "" ||
    category !== "trending" ||
    typeFilter !== "all" ||
    genreFilter !== "all" ||
    sortOrder !== "default";

  function resetFilters() {
    setQuery("");
    setDebouncedQuery("");
    setCategory("trending");
    setTypeFilter("all");
    setGenreFilter("all");
    setSortOrder("default");
  }

  async function handleLoadMore() {
    if (loadingMore || page >= totalPages) return;
    setLoadingMore(true);
    setTmdbError(null);
    const nextPage = page + 1;
    try {
      const res = debouncedQuery
        ? await searchTmdbMedia({
            query: debouncedQuery,
            type: typeFilter,
            page: nextPage,
          })
        : await browseTmdbMedia({
            type: typeFilter,
            category,
            genre: genreFilter,
            sort: sortOrder,
            page: nextPage,
          });
      setBrowseResults((prev) => {
        const seen = new Set(
          prev.map((m) => getMediaKey(m.tmdb_id, m.media_type)),
        );
        const merged = [...prev];
        for (const item of res.media) {
          const key = getMediaKey(item.tmdb_id, item.media_type);
          if (!seen.has(key)) {
            seen.add(key);
            merged.push(item);
          }
        }
        return merged;
      });
      setPage(res.page);
      setTotalPages(res.totalPages);
      setTotalResults(res.totalResults);
      onItemsLoaded(res.media);
    } catch (err) {
      setTmdbError(
        err instanceof Error ? err.message : "Failed to load more results.",
      );
    } finally {
      setLoadingMore(false);
    }
  }

  function handleRetryBrowse() {
    onRetry();
    setReloadTick((prev) => prev + 1);
  }

  const activeError = tmdbError || error;
  const isInitialLoading =
    (tmdbLoading || (loading && items.length === 0)) &&
    browseResults.length === 0;

  return (
    <div className="max-w-6xl mx-auto w-full space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink-strong">
          Browse
        </h1>

        <div className="font-mono tabular-nums text-xs text-ink-subtle whitespace-nowrap">
          {displayedItems.length} of {totalResults}
        </div>
      </div>

      <div className="pb-4 border-b border-line flex flex-col md:flex-row md:items-center gap-3">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search movies and TV shows..."
          ariaLabel="Search movies and TV shows"
          className="flex-1 min-w-0"
        />

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!debouncedQuery && (
            <SelectDropdown
              ariaLabel="Browse feed"
              value={category}
              options={BROWSE_CATEGORY_OPTIONS}
              onChange={setCategory}
            />
          )}

          <SelectDropdown
            ariaLabel="Filter by type"
            value={typeFilter}
            options={TYPE_FILTER_OPTIONS}
            onChange={setTypeFilter}
          />

          <SelectDropdown
            ariaLabel="Filter by genre"
            value={genreFilter}
            options={genreOptions}
            onChange={setGenreFilter}
          />

          <SelectDropdown
            ariaLabel="Sort results"
            value={sortOrder}
            options={BROWSE_SORT_OPTIONS}
            onChange={setSortOrder}
          />

          {hasActiveFilters && (
            <Button variant="outline" size="sm" onClick={resetFilters}>
              Reset
            </Button>
          )}
        </div>
      </div>

      {tmdbConfigured === false && !activeError && (
        <AlertBanner message="TMDB API credentials are not configured in .env. Showing cached local catalog." />
      )}

      {activeError && (
        <AlertBanner message={activeError} onRetry={handleRetryBrowse} />
      )}

      {isInitialLoading ? (
        <MediaCardSkeletonGrid count={10} />
      ) : !activeError && displayedItems.length === 0 ? (
        <div className="rounded-[var(--radius-xl)] border border-line bg-faint p-10 text-center space-y-4">
          <p className="text-sm text-ink-muted">No results.</p>
          <Button variant="primary" size="md" onClick={resetFilters}>
            Reset
          </Button>
        </div>
      ) : (
        <div className="space-y-6">
          <div
            className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5 transition-opacity duration-150 ${
              tmdbLoading ? "opacity-60" : "opacity-100"
            }`}
          >
            {displayedItems.map((item) => (
              <MediaCard
                key={getMediaKey(item.tmdb_id, item.media_type)}
                item={item}
                onOpenDetail={onOpenDetail}
              />
            ))}
          </div>

          {page < totalPages && !debouncedQuery && (
            <div className="flex justify-center pt-2">
              <Button
                variant="outline"
                size="md"
                disabled={loadingMore || tmdbLoading}
                onClick={() => void handleLoadMore()}
              >
                {loadingMore ? "Loading..." : "Load More"}
              </Button>
            </div>
          )}

          {page < totalPages && debouncedQuery && (
            <div className="flex justify-center pt-2">
              <Button
                variant="outline"
                size="md"
                disabled={loadingMore || tmdbLoading}
                onClick={() => void handleLoadMore()}
              >
                {loadingMore ? "Loading..." : "Load More"}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

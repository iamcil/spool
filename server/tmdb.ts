import type { CastMember, MediaType } from "./constants.ts";

const TMDB_BASE_URL = "https://api.themoviedb.org/3";
const GENRE_CACHE_TTL_MS = 1000 * 60 * 60 * 6; // 6 hours

export interface NormalizedTmdbMedia {
  tmdb_id: number;
  media_type: MediaType;
  title: string;
  overview: string;
  poster_path: string;
  backdrop_path: string;
  release_date: string;
  genres: string[];
  vote_average: number;
  runtime: number | null;
  number_of_seasons: number | null;
  number_of_episodes: number | null;
  season_episode_counts: number[];
  cast: CastMember[];
}

export class TmdbError extends Error {
  status: number;
  constructor(message: string, status = 502) {
    super(message);
    this.name = "TmdbError";
    this.status = status;
  }
}

interface TmdbCredentials {
  readAccessToken: string;
  apiKey: string;
}

function getTmdbCredentials(): TmdbCredentials {
  return {
    readAccessToken: (process.env.TMDB_READ_ACCESS_TOKEN ?? "").trim(),
    apiKey: (process.env.TMDB_API_KEY ?? "").trim(),
  };
}

export function isTmdbConfigured(): boolean {
  const { readAccessToken, apiKey } = getTmdbCredentials();
  return Boolean(readAccessToken || apiKey);
}

async function tmdbFetch<T>(
  endpointPath: string,
  params: Record<string, string | number | boolean | undefined> = {},
): Promise<T> {
  const { readAccessToken, apiKey } = getTmdbCredentials();
  if (!readAccessToken && !apiKey) {
    throw new TmdbError(
      "TMDB credentials are not configured. Set TMDB_READ_ACCESS_TOKEN or TMDB_API_KEY in .env.",
      503,
    );
  }

  const normalizedPath = endpointPath.startsWith("/")
    ? endpointPath
    : `/${endpointPath}`;
  const url = new URL(`${TMDB_BASE_URL}${normalizedPath}`);

  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      url.searchParams.set(key, String(value));
    }
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
  };

  if (readAccessToken) {
    headers.Authorization = `Bearer ${readAccessToken}`;
  } else if (apiKey) {
    url.searchParams.set("api_key", apiKey);
  }

  const response = await fetch(url.toString(), { headers });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as {
      status_message?: string;
    };
    const msg =
      payload.status_message ||
      `TMDB request failed with status ${response.status}.`;
    throw new TmdbError(msg, response.status === 404 ? 404 : 502);
  }

  return (await response.json()) as T;
}

interface TmdbGenre {
  id: number;
  name: string;
}

interface GenreCache {
  fetchedAt: number;
  movieById: Map<number, string>;
  tvById: Map<number, string>;
  movieByName: Map<string, number>;
  tvByName: Map<string, number>;
  allNames: string[];
}

let genreCache: GenreCache | null = null;

async function getGenreCache(): Promise<GenreCache> {
  if (genreCache && Date.now() - genreCache.fetchedAt < GENRE_CACHE_TTL_MS) {
    return genreCache;
  }

  const [movieRes, tvRes] = await Promise.all([
    tmdbFetch<{ genres?: TmdbGenre[] }>("/genre/movie/list", {
      language: "en-US",
    }),
    tmdbFetch<{ genres?: TmdbGenre[] }>("/genre/tv/list", {
      language: "en-US",
    }),
  ]);

  const movieById = new Map<number, string>();
  const tvById = new Map<number, string>();
  const movieByName = new Map<string, number>();
  const tvByName = new Map<string, number>();
  const nameSet = new Set<string>();

  for (const g of movieRes.genres ?? []) {
    if (typeof g?.id === "number" && typeof g?.name === "string") {
      movieById.set(g.id, g.name);
      movieByName.set(g.name.toLowerCase(), g.id);
      nameSet.add(g.name);
    }
  }
  for (const g of tvRes.genres ?? []) {
    if (typeof g?.id === "number" && typeof g?.name === "string") {
      tvById.set(g.id, g.name);
      tvByName.set(g.name.toLowerCase(), g.id);
      nameSet.add(g.name);
    }
  }

  genreCache = {
    fetchedAt: Date.now(),
    movieById,
    tvById,
    movieByName,
    tvByName,
    allNames: Array.from(nameSet).sort((a, b) => a.localeCompare(b)),
  };
  return genreCache;
}

export async function fetchTmdbGenresList(): Promise<string[]> {
  const cache = await getGenreCache();
  return cache.allNames;
}

interface TmdbRawSummary {
  id: number;
  media_type?: string;
  title?: string;
  original_title?: string;
  name?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  first_air_date?: string;
  genre_ids?: number[];
  vote_average?: number;
}

interface TmdbPagedResponse {
  page?: number;
  total_pages?: number;
  total_results?: number;
  results?: TmdbRawSummary[];
}

function normalizeSummaryItem(
  raw: TmdbRawSummary,
  fallbackType: MediaType,
  genres: GenreCache,
): NormalizedTmdbMedia | null {
  if (!Number.isInteger(raw?.id) || raw.id <= 0) return null;
  const resolvedType: MediaType | null =
    raw.media_type === "movie" || raw.media_type === "tv"
      ? raw.media_type
      : raw.media_type
        ? null
        : fallbackType;
  if (!resolvedType) return null;

  const title =
    resolvedType === "movie"
      ? (raw.title || raw.original_title || "Untitled").trim()
      : (raw.name || raw.original_name || "Untitled").trim();

  const releaseDate =
    resolvedType === "movie"
      ? (raw.release_date || "").trim()
      : (raw.first_air_date || "").trim();

  const genreMap =
    resolvedType === "movie" ? genres.movieById : genres.tvById;
  const genreNames: string[] = [];
  const seen = new Set<string>();
  for (const id of raw.genre_ids ?? []) {
    const name = genreMap.get(id);
    if (name && !seen.has(name)) {
      seen.add(name);
      genreNames.push(name);
    }
  }

  const voteAverage =
    typeof raw.vote_average === "number" && Number.isFinite(raw.vote_average)
      ? Math.round(Math.max(0, Math.min(10, raw.vote_average)) * 10) / 10
      : 0;

  return {
    tmdb_id: raw.id,
    media_type: resolvedType,
    title: title || "Untitled",
    overview: (raw.overview || "").trim(),
    poster_path: (raw.poster_path || "").trim(),
    backdrop_path: (raw.backdrop_path || "").trim(),
    release_date: releaseDate,
    genres: genreNames,
    vote_average: voteAverage,
    runtime: null,
    number_of_seasons: null,
    number_of_episodes: null,
    season_episode_counts: [],
    cast: [],
  };
}

export interface TmdbBrowseResult {
  items: NormalizedTmdbMedia[];
  page: number;
  totalPages: number;
  totalResults: number;
  genres: string[];
}

export async function browseTmdbMedia(opts: {
  type: "all" | MediaType;
  category: "trending" | "popular";
  genre?: string;
  sort?: "default" | "newest" | "oldest" | "title";
  page?: number;
}): Promise<TmdbBrowseResult> {
  const page = Math.max(1, Math.min(500, Math.floor(opts.page ?? 1)));
  const genres = await getGenreCache();
  const requestedGenre = (opts.genre ?? "").trim();
  const hasGenreFilter = Boolean(requestedGenre && requestedGenre !== "all");
  const sort = opts.sort ?? "default";

  const needsDiscover = hasGenreFilter || sort !== "default";

  const discoverSortFor = (mediaType: MediaType): string => {
    if (sort === "newest") {
      return mediaType === "movie"
        ? "primary_release_date.desc"
        : "first_air_date.desc";
    }
    if (sort === "oldest") {
      return mediaType === "movie"
        ? "primary_release_date.asc"
        : "first_air_date.asc";
    }
    if (sort === "title") {
      return mediaType === "movie" ? "title.asc" : "name.asc";
    }
    return "popularity.desc";
  };

  if (opts.type === "all") {
    if (!needsDiscover && opts.category === "trending") {
      const data = await tmdbFetch<TmdbPagedResponse>("/trending/all/week", {
        page,
        language: "en-US",
      });
      const items = (data.results ?? [])
        .map((r) => normalizeSummaryItem(r, "movie", genres))
        .filter((item): item is NormalizedTmdbMedia => item !== null);
      return {
        items,
        page: data.page ?? page,
        totalPages: Math.min(500, data.total_pages ?? 1),
        totalResults: data.total_results ?? items.length,
        genres: genres.allNames,
      };
    }

    const movieGenreId = hasGenreFilter
      ? genres.movieByName.get(requestedGenre.toLowerCase())
      : undefined;
    const tvGenreId = hasGenreFilter
      ? genres.tvByName.get(requestedGenre.toLowerCase())
      : undefined;

    const fetchMovies = !hasGenreFilter || movieGenreId !== undefined;
    const fetchTv = !hasGenreFilter || tvGenreId !== undefined;

    const [movieData, tvData] = await Promise.all([
      fetchMovies
        ? needsDiscover
          ? tmdbFetch<TmdbPagedResponse>("/discover/movie", {
              page,
              language: "en-US",
              include_adult: false,
              sort_by: discoverSortFor("movie"),
              ...(movieGenreId !== undefined ? { with_genres: movieGenreId } : {}),
              ...(sort === "newest" ? { "vote_count.gte": 25 } : {}),
            })
          : tmdbFetch<TmdbPagedResponse>("/movie/popular", {
              page,
              language: "en-US",
            })
        : Promise.resolve<TmdbPagedResponse>({ results: [], total_pages: 0, total_results: 0 }),
      fetchTv
        ? needsDiscover
          ? tmdbFetch<TmdbPagedResponse>("/discover/tv", {
              page,
              language: "en-US",
              include_adult: false,
              sort_by: discoverSortFor("tv"),
              ...(tvGenreId !== undefined ? { with_genres: tvGenreId } : {}),
              ...(sort === "newest" ? { "vote_count.gte": 25 } : {}),
            })
          : tmdbFetch<TmdbPagedResponse>("/tv/popular", {
              page,
              language: "en-US",
            })
        : Promise.resolve<TmdbPagedResponse>({ results: [], total_pages: 0, total_results: 0 }),
    ]);

    const movies = (movieData.results ?? [])
      .map((r) => normalizeSummaryItem(r, "movie", genres))
      .filter((item): item is NormalizedTmdbMedia => item !== null);
    const shows = (tvData.results ?? [])
      .map((r) => normalizeSummaryItem(r, "tv", genres))
      .filter((item): item is NormalizedTmdbMedia => item !== null);

    const combined: NormalizedTmdbMedia[] = [];
    const maxLen = Math.max(movies.length, shows.length);
    for (let i = 0; i < maxLen; i++) {
      if (movies[i]) combined.push(movies[i]);
      if (shows[i]) combined.push(shows[i]);
    }

    return {
      items: combined,
      page,
      totalPages: Math.min(
        500,
        Math.max(movieData.total_pages ?? 1, tvData.total_pages ?? 1),
      ),
      totalResults:
        (movieData.total_results ?? movies.length) +
        (tvData.total_results ?? shows.length),
      genres: genres.allNames,
    };
  }

  const mediaType = opts.type;
  const genreId = hasGenreFilter
    ? (mediaType === "movie" ? genres.movieByName : genres.tvByName).get(
        requestedGenre.toLowerCase(),
      )
    : undefined;

  if (hasGenreFilter && genreId === undefined) {
    return {
      items: [],
      page: 1,
      totalPages: 1,
      totalResults: 0,
      genres: genres.allNames,
    };
  }

  let data: TmdbPagedResponse;
  if (needsDiscover) {
    data = await tmdbFetch<TmdbPagedResponse>(`/discover/${mediaType}`, {
      page,
      language: "en-US",
      include_adult: false,
      sort_by: discoverSortFor(mediaType),
      ...(genreId !== undefined ? { with_genres: genreId } : {}),
      ...(sort === "newest" ? { "vote_count.gte": 25 } : {}),
    });
  } else if (opts.category === "trending") {
    data = await tmdbFetch<TmdbPagedResponse>(`/trending/${mediaType}/week`, {
      page,
      language: "en-US",
    });
  } else {
    data = await tmdbFetch<TmdbPagedResponse>(`/${mediaType}/popular`, {
      page,
      language: "en-US",
    });
  }

  const items = (data.results ?? [])
    .map((r) => normalizeSummaryItem(r, mediaType, genres))
    .filter((item): item is NormalizedTmdbMedia => item !== null);

  return {
    items,
    page: data.page ?? page,
    totalPages: Math.min(500, data.total_pages ?? 1),
    totalResults: data.total_results ?? items.length,
    genres: genres.allNames,
  };
}

export async function searchTmdbMedia(opts: {
  query: string;
  type: "all" | MediaType;
  page?: number;
}): Promise<TmdbBrowseResult> {
  const query = opts.query.trim();
  const page = Math.max(1, Math.min(500, Math.floor(opts.page ?? 1)));
  const genres = await getGenreCache();

  if (!query) {
    return browseTmdbMedia({
      type: opts.type,
      category: "trending",
      page,
    });
  }

  const endpoint =
    opts.type === "all"
      ? "/search/multi"
      : opts.type === "movie"
        ? "/search/movie"
        : "/search/tv";

  const data = await tmdbFetch<TmdbPagedResponse>(endpoint, {
    query,
    page,
    include_adult: false,
    language: "en-US",
  });

  const fallbackType: MediaType = opts.type === "tv" ? "tv" : "movie";
  const items = (data.results ?? [])
    .map((r) => normalizeSummaryItem(r, fallbackType, genres))
    .filter((item): item is NormalizedTmdbMedia => item !== null);

  return {
    items,
    page: data.page ?? page,
    totalPages: Math.min(500, data.total_pages ?? 1),
    totalResults: data.total_results ?? items.length,
    genres: genres.allNames,
  };
}

interface TmdbMovieDetailsResponse {
  id: number;
  title?: string;
  original_title?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  release_date?: string;
  genres?: TmdbGenre[];
  vote_average?: number;
  runtime?: number | null;
  credits?: {
    cast?: Array<{
      name?: string;
      character?: string;
      profile_path?: string | null;
      order?: number;
    }>;
  };
}

interface TmdbTvDetailsResponse {
  id: number;
  name?: string;
  original_name?: string;
  overview?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  first_air_date?: string;
  genres?: TmdbGenre[];
  vote_average?: number;
  number_of_seasons?: number | null;
  number_of_episodes?: number | null;
  seasons?: Array<{
    season_number?: number;
    episode_count?: number;
  }>;
  aggregate_credits?: {
    cast?: Array<{
      name?: string;
      character?: string;
      profile_path?: string | null;
      order?: number;
      roles?: Array<{
        character?: string;
        episode_count?: number;
      }>;
    }>;
  };
}

export async function fetchTmdbMediaDetails(
  tmdbId: number,
  mediaType: MediaType,
): Promise<NormalizedTmdbMedia> {
  if (mediaType === "movie") {
    const data = await tmdbFetch<TmdbMovieDetailsResponse>(
      `/movie/${tmdbId}`,
      {
        append_to_response: "credits",
        language: "en-US",
      },
    );

    const cast: CastMember[] = (data.credits?.cast ?? [])
      .slice()
      .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
      .slice(0, 30)
      .map((member) => ({
        name: (member.name || "").trim(),
        character: (member.character || "Cast").trim(),
        ...(member.profile_path?.trim()
          ? { profile_path: member.profile_path.trim() }
          : {}),
      }))
      .filter((member) => member.name.length > 0);

    const genres = (data.genres ?? [])
      .map((g) => g.name?.trim())
      .filter((name): name is string => Boolean(name));

    const voteAverage =
      typeof data.vote_average === "number" && Number.isFinite(data.vote_average)
        ? Math.round(Math.max(0, Math.min(10, data.vote_average)) * 10) / 10
        : 0;

    const runtime =
      typeof data.runtime === "number" &&
      Number.isInteger(data.runtime) &&
      data.runtime > 0
        ? data.runtime
        : null;

    return {
      tmdb_id: data.id || tmdbId,
      media_type: "movie",
      title: (data.title || data.original_title || "Untitled").trim(),
      overview: (data.overview || "").trim(),
      poster_path: (data.poster_path || "").trim(),
      backdrop_path: (data.backdrop_path || "").trim(),
      release_date: (data.release_date || "").trim(),
      genres,
      vote_average: voteAverage,
      runtime,
      number_of_seasons: null,
      number_of_episodes: null,
      season_episode_counts: [],
      cast,
    };
  }

  const data = await tmdbFetch<TmdbTvDetailsResponse>(`/tv/${tmdbId}`, {
    append_to_response: "aggregate_credits",
    language: "en-US",
  });

  const regularSeasons = (data.seasons ?? [])
    .filter(
      (s) =>
        typeof s.season_number === "number" &&
        s.season_number > 0 &&
        typeof s.episode_count === "number" &&
        s.episode_count > 0,
    )
    .sort((a, b) => (a.season_number ?? 0) - (b.season_number ?? 0));

  const fallbackSeasons =
    regularSeasons.length > 0
      ? regularSeasons
      : (data.seasons ?? [])
          .filter(
            (s) => typeof s.episode_count === "number" && s.episode_count > 0,
          )
          .sort((a, b) => (a.season_number ?? 0) - (b.season_number ?? 0));

  const seasonEpisodeCounts = fallbackSeasons.map((s) =>
    Math.max(1, Math.floor(s.episode_count ?? 1)),
  );

  const numberOfSeasons =
    seasonEpisodeCounts.length > 0
      ? seasonEpisodeCounts.length
      : typeof data.number_of_seasons === "number" && data.number_of_seasons > 0
        ? Math.floor(data.number_of_seasons)
        : 1;

  const numberOfEpisodes =
    seasonEpisodeCounts.length > 0
      ? seasonEpisodeCounts.reduce((sum, count) => sum + count, 0)
      : typeof data.number_of_episodes === "number" &&
          data.number_of_episodes > 0
        ? Math.floor(data.number_of_episodes)
        : numberOfSeasons;

  const cast: CastMember[] = (data.aggregate_credits?.cast ?? [])
    .slice()
    .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
    .slice(0, 30)
    .map((member) => {
      const rolesCharacter = (member.roles ?? [])
        .map((r) => r.character?.trim())
        .filter((c): c is string => Boolean(c))
        .slice(0, 2)
        .join(" / ");
      return {
        name: (member.name || "").trim(),
        character: (rolesCharacter || member.character || "Cast").trim(),
        ...(member.profile_path?.trim()
          ? { profile_path: member.profile_path.trim() }
          : {}),
      };
    })
    .filter((member) => member.name.length > 0);

  const genres = (data.genres ?? [])
    .map((g) => g.name?.trim())
    .filter((name): name is string => Boolean(name));

  const voteAverage =
    typeof data.vote_average === "number" && Number.isFinite(data.vote_average)
      ? Math.round(Math.max(0, Math.min(10, data.vote_average)) * 10) / 10
      : 0;

  return {
    tmdb_id: data.id || tmdbId,
    media_type: "tv",
    title: (data.name || data.original_name || "Untitled").trim(),
    overview: (data.overview || "").trim(),
    poster_path: (data.poster_path || "").trim(),
    backdrop_path: (data.backdrop_path || "").trim(),
    release_date: (data.first_air_date || "").trim(),
    genres,
    vote_average: voteAverage,
    runtime: null,
    number_of_seasons: numberOfSeasons,
    number_of_episodes: numberOfEpisodes,
    season_episode_counts: seasonEpisodeCounts,
    cast,
  };
}

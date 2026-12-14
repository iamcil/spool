export const PORT = 3000;
export const HOST = "0.0.0.0";
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7; // 7 days
export const USERNAME_REGEX = /^[a-zA-Z0-9._-]{3,32}$/;

export const ADMIN_USERNAME = "admin";
export const DEFAULT_ADMIN_ID = "00000000-0000-0000-0000-000000000001";
export const DEFAULT_ADMIN_HASH =
  "79209f13dda45b2cb325e23429591de0:c5b76a9f814ddacecd48382d1a5fbe9b67adfbf313620c5cb6ec8988757bc1cd8ff6c0c4da7fca5884d8e6a6a25a71ec01d3effe8466724df235cbd8e60a2bd6";

export const VALID_ENTRY_STATUSES = new Set([
  "Watching",
  "Completed",
  "Paused",
  "Plan to Watch",
  "Dropped",
]);

export type UserRole = "user" | "admin";
export type MediaType = "movie" | "tv";
export type EntryStatus =
  | "Watching"
  | "Completed"
  | "Paused"
  | "Plan to Watch"
  | "Dropped";

export interface CastMember {
  name: string;
  character: string;
  role?: string;
  profile_path?: string;
}

export interface SeedMediaRow {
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
  season_episode_counts?: number[] | null;
}

export interface DbUserRow {
  id: string;
  username: string;
  password_hash: string;
  role: UserRole;
  activity_logging_enabled: number;
  created_at: string;
}

export interface DbSessionRow {
  token_hash: string;
  user_id: string;
  username: string;
  role: UserRole;
  created_at: string;
  expires_at: string;
}

export interface DbMediaRow {
  tmdb_id: number;
  media_type: MediaType;
  title: string;
  overview: string;
  poster_path: string;
  backdrop_path: string;
  release_date: string;
  genres: string;
  vote_average: number;
  runtime: number | null;
  number_of_seasons: number | null;
  number_of_episodes: number | null;
  season_episode_counts: string;
  cast_members: string;
  details_fetched: number;
  admin_edited: number;
  updated_at: string;
}

export interface DbUserEntryRow {
  id: string;
  user_id: string;
  tmdb_id: number;
  media_type: MediaType;
  status: EntryStatus;
  user_rating: number | null;
  progress: string;
  current_season: number;
  rewatch_count: number;
  notes: string;
  is_favorite: number;
  updated_at: string;
}

export interface DbActivityRow {
  id: string;
  user_id: string;
  tmdb_id: number | null;
  media_title: string;
  media_type: MediaType | null;
  action: string;
  summary: string;
  created_at: string;
}

export interface AdminUserStatsRow {
  id: string;
  username: string;
  role: UserRole;
  created_at: string;
  entry_count: number;
}

export const SEED_MEDIA: SeedMediaRow[] = [
  { tmdb_id: 1001, media_type: "movie", title: "Movie Name", overview: "Prototype movie overview placeholder.", poster_path: "/posters/1001.jpg", backdrop_path: "/backdrops/1001.jpg", release_date: "2025-03-14", genres: ["Sci-Fi", "Thriller"], vote_average: 8.2, runtime: 128, number_of_seasons: null, number_of_episodes: null },
  { tmdb_id: 1002, media_type: "movie", title: "Movie Name", overview: "Prototype movie overview placeholder.", poster_path: "/posters/1002.jpg", backdrop_path: "/backdrops/1002.jpg", release_date: "2024-11-08", genres: ["Thriller", "Mystery"], vote_average: 7.8, runtime: 114, number_of_seasons: null, number_of_episodes: null },
  { tmdb_id: 1003, media_type: "movie", title: "Movie Name", overview: "Prototype movie overview placeholder.", poster_path: "/posters/1003.jpg", backdrop_path: "/backdrops/1003.jpg", release_date: "2023-09-22", genres: ["Drama"], vote_average: 8.0, runtime: 132, number_of_seasons: null, number_of_episodes: null },
  { tmdb_id: 1004, media_type: "movie", title: "Movie Name", overview: "Prototype movie overview placeholder.", poster_path: "/posters/1004.jpg", backdrop_path: "/backdrops/1004.jpg", release_date: "2025-01-19", genres: ["Crime", "Thriller"], vote_average: 7.5, runtime: 109, number_of_seasons: null, number_of_episodes: null },
  { tmdb_id: 1005, media_type: "movie", title: "Movie Name", overview: "Prototype movie overview placeholder.", poster_path: "/posters/1005.jpg", backdrop_path: "/backdrops/1005.jpg", release_date: "2022-04-03", genres: ["Mystery", "Drama"], vote_average: 7.4, runtime: 118, number_of_seasons: null, number_of_episodes: null },
  { tmdb_id: 1006, media_type: "movie", title: "Movie Name", overview: "Prototype movie overview placeholder.", poster_path: "/posters/1006.jpg", backdrop_path: "/backdrops/1006.jpg", release_date: "2025-06-27", genres: ["Sci-Fi"], vote_average: 8.5, runtime: 123, number_of_seasons: null, number_of_episodes: null },
  { tmdb_id: 1007, media_type: "movie", title: "Movie Name", overview: "Prototype movie overview placeholder.", poster_path: "/posters/1007.jpg", backdrop_path: "/backdrops/1007.jpg", release_date: "2024-05-11", genres: ["Drama"], vote_average: 7.9, runtime: 140, number_of_seasons: null, number_of_episodes: null },
  { tmdb_id: 1008, media_type: "movie", title: "Movie Name", overview: "Prototype movie overview placeholder.", poster_path: "/posters/1008.jpg", backdrop_path: "/backdrops/1008.jpg", release_date: "2023-07-15", genres: ["Comedy"], vote_average: 7.1, runtime: 98, number_of_seasons: null, number_of_episodes: null },
  { tmdb_id: 1009, media_type: "movie", title: "Movie Name", overview: "Prototype movie overview placeholder.", poster_path: "/posters/1009.jpg", backdrop_path: "/backdrops/1009.jpg", release_date: "2021-10-02", genres: ["Documentary"], vote_average: 8.1, runtime: 102, number_of_seasons: null, number_of_episodes: null },
  { tmdb_id: 1010, media_type: "movie", title: "Movie Name", overview: "Prototype movie overview placeholder.", poster_path: "/posters/1010.jpg", backdrop_path: "/backdrops/1010.jpg", release_date: "2024-02-18", genres: ["Thriller"], vote_average: 7.6, runtime: 111, number_of_seasons: null, number_of_episodes: null },
  { tmdb_id: 1011, media_type: "movie", title: "Movie Name", overview: "Prototype movie overview placeholder.", poster_path: "/posters/1011.jpg", backdrop_path: "/backdrops/1011.jpg", release_date: "2025-08-09", genres: ["Animation", "Sci-Fi"], vote_average: 8.4, runtime: 106, number_of_seasons: null, number_of_episodes: null },
  { tmdb_id: 1012, media_type: "movie", title: "Movie Name", overview: "Prototype movie overview placeholder.", poster_path: "/posters/1012.jpg", backdrop_path: "/backdrops/1012.jpg", release_date: "2023-12-01", genres: ["Mystery"], vote_average: 7.3, runtime: 125, number_of_seasons: null, number_of_episodes: null },
  { tmdb_id: 1013, media_type: "movie", title: "Movie Name", overview: "Prototype movie overview placeholder.", poster_path: "/posters/1013.jpg", backdrop_path: "/backdrops/1013.jpg", release_date: "2022-08-29", genres: ["Crime", "Drama"], vote_average: 7.7, runtime: 116, number_of_seasons: null, number_of_episodes: null },
  { tmdb_id: 1014, media_type: "movie", title: "Movie Name", overview: "Prototype movie overview placeholder.", poster_path: "/posters/1014.jpg", backdrop_path: "/backdrops/1014.jpg", release_date: "2024-09-12", genres: ["Sci-Fi", "Mystery"], vote_average: 8.3, runtime: 135, number_of_seasons: null, number_of_episodes: null },
  { tmdb_id: 2001, media_type: "tv", title: "Show Name", overview: "Prototype show overview placeholder.", poster_path: "/posters/2001.jpg", backdrop_path: "/backdrops/2001.jpg", release_date: "2024-01-20", genres: ["Sci-Fi", "Drama"], vote_average: 8.6, runtime: null, number_of_seasons: 2, number_of_episodes: 16, season_episode_counts: [6, 10] },
  { tmdb_id: 2002, media_type: "tv", title: "Show Name", overview: "Prototype show overview placeholder.", poster_path: "/posters/2002.jpg", backdrop_path: "/backdrops/2002.jpg", release_date: "2023-03-10", genres: ["Crime", "Thriller"], vote_average: 8.1, runtime: null, number_of_seasons: 3, number_of_episodes: 24, season_episode_counts: [8, 10, 6] },
  { tmdb_id: 2003, media_type: "tv", title: "Show Name", overview: "Prototype show overview placeholder.", poster_path: "/posters/2003.jpg", backdrop_path: "/backdrops/2003.jpg", release_date: "2025-02-14", genres: ["Mystery"], vote_average: 8.3, runtime: null, number_of_seasons: 1, number_of_episodes: 8, season_episode_counts: [8] },
  { tmdb_id: 2004, media_type: "tv", title: "Show Name", overview: "Prototype show overview placeholder.", poster_path: "/posters/2004.jpg", backdrop_path: "/backdrops/2004.jpg", release_date: "2022-05-06", genres: ["Comedy"], vote_average: 7.9, runtime: null, number_of_seasons: 4, number_of_episodes: 36, season_episode_counts: [6, 10, 10, 10] },
  { tmdb_id: 2005, media_type: "tv", title: "Show Name", overview: "Prototype show overview placeholder.", poster_path: "/posters/2005.jpg", backdrop_path: "/backdrops/2005.jpg", release_date: "2024-10-18", genres: ["Thriller", "Sci-Fi"], vote_average: 8.0, runtime: null, number_of_seasons: 2, number_of_episodes: 18, season_episode_counts: [8, 10] },
  { tmdb_id: 2006, media_type: "tv", title: "Show Name", overview: "Prototype show overview placeholder.", poster_path: "/posters/2006.jpg", backdrop_path: "/backdrops/2006.jpg", release_date: "2023-06-09", genres: ["Drama"], vote_average: 7.7, runtime: null, number_of_seasons: 2, number_of_episodes: 20, season_episode_counts: [10, 10] },
  { tmdb_id: 2007, media_type: "tv", title: "Show Name", overview: "Prototype show overview placeholder.", poster_path: "/posters/2007.jpg", backdrop_path: "/backdrops/2007.jpg", release_date: "2025-04-25", genres: ["Animation", "Mystery"], vote_average: 8.7, runtime: null, number_of_seasons: 1, number_of_episodes: 10, season_episode_counts: [10] },
  { tmdb_id: 2008, media_type: "tv", title: "Show Name", overview: "Prototype show overview placeholder.", poster_path: "/posters/2008.jpg", backdrop_path: "/backdrops/2008.jpg", release_date: "2021-11-12", genres: ["Documentary"], vote_average: 8.2, runtime: null, number_of_seasons: 2, number_of_episodes: 12, season_episode_counts: [5, 7] },
  { tmdb_id: 2009, media_type: "tv", title: "Show Name", overview: "Prototype show overview placeholder.", poster_path: "/posters/2009.jpg", backdrop_path: "/backdrops/2009.jpg", release_date: "2024-07-04", genres: ["Thriller"], vote_average: 7.5, runtime: null, number_of_seasons: 1, number_of_episodes: 10, season_episode_counts: [10] },
  { tmdb_id: 2010, media_type: "tv", title: "Show Name", overview: "Prototype show overview placeholder.", poster_path: "/posters/2010.jpg", backdrop_path: "/backdrops/2010.jpg", release_date: "2023-08-19", genres: ["Drama"], vote_average: 7.8, runtime: null, number_of_seasons: 3, number_of_episodes: 27, season_episode_counts: [8, 9, 10] },
  { tmdb_id: 2011, media_type: "tv", title: "Show Name", overview: "Prototype show overview placeholder.", poster_path: "/posters/2011.jpg", backdrop_path: "/backdrops/2011.jpg", release_date: "2025-05-30", genres: ["Sci-Fi"], vote_average: 8.4, runtime: null, number_of_seasons: 1, number_of_episodes: 8, season_episode_counts: [8] },
  { tmdb_id: 2012, media_type: "tv", title: "Show Name", overview: "Prototype show overview placeholder.", poster_path: "/posters/2012.jpg", backdrop_path: "/backdrops/2012.jpg", release_date: "2022-09-14", genres: ["Comedy", "Drama"], vote_average: 7.6, runtime: null, number_of_seasons: 2, number_of_episodes: 16, season_episode_counts: [8, 8] },
];

export function buildSeedCast(_tmdbId: number, mediaType: MediaType): CastMember[] {
  const count = mediaType === "tv" ? 8 : 6;
  const members: CastMember[] = [];
  for (let i = 0; i < count; i++) {
    members.push({
      name: "Actor Name",
      character: "Character Name",
    });
  }
  return members;
}

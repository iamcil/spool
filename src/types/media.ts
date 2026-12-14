export type MediaType = "movie" | "tv";

export type EntryStatus =
  | "Watching"
  | "Completed"
  | "Paused"
  | "Plan to Watch"
  | "Dropped";

export type AppSection =
  | "home"
  | "browse"
  | "profile"
  | "users"
  | "entries"
  | "shortcuts"
  | "settings";

export type TypeFilter = "all" | MediaType;
export type BrowseCategory = "trending" | "popular";
export type SortOrder = "default" | "newest" | "oldest" | "title";

export interface DropdownOption<T extends string> {
  value: T;
  label: string;
}

export interface CastMember {
  name: string;
  character: string;
  role?: string;
  profile_path?: string;
}

export interface Media {
  tmdb_id: number;
  media_type: MediaType;
  title: string;
  overview: string;
  poster_path: string;
  backdrop_path: string;
  release_date: string;
  genres: string[];
  vote_average: number;
  runtime?: number;
  number_of_seasons?: number;
  number_of_episodes?: number;
  season_episode_counts?: number[];
  cast: CastMember[];
  details_fetched?: boolean;
}

export interface UserEntry {
  id: string;
  user_id: string;
  tmdb_id: number;
  media_type: MediaType;
  status: EntryStatus;
  user_rating: number | null;
  progress: string | number;
  current_season: number;
  rewatch_count: number;
  notes: string;
  is_favorite: boolean;
  updated_at: string;
}

export interface TmdbBrowseResponse {
  media: Media[];
  page: number;
  totalPages: number;
  totalResults: number;
  genres: string[];
  tmdbConfigured: boolean;
}

export interface ActivityLogItem {
  id: string;
  user_id: string;
  tmdb_id: number | null;
  media_title: string;
  media_type: MediaType | null;
  action: string;
  summary: string;
  created_at: string;
}

export interface UpsertEntryPayload {
  status: EntryStatus;
  user_rating: number | null;
  progress: string | number;
  current_season?: number;
  rewatch_count?: number;
  notes: string;
  is_favorite?: boolean;
}

export interface AdminStats {
  totalUsers: number;
  totalMediaEntries: number;
  totalMovies: number;
  totalTvShows: number;
}

export interface AdminUserRecord {
  id: string;
  username: string;
  role: "user" | "admin";
  created_at: string;
  entry_count: number;
}

export interface UpdateMediaPayload {
  media_type: MediaType;
  title: string;
  overview: string;
  poster_path: string;
  backdrop_path: string;
  release_date: string;
  genres: string[];
  vote_average: number;
  runtime?: number | null;
  number_of_seasons?: number | null;
  number_of_episodes?: number | null;
  season_episode_counts?: number[] | null;
  cast?: CastMember[];
}

export interface KeybindItem {
  keys: string[];
  description: string;
}

export interface KeybindGroup {
  title: string;
  items: ReadonlyArray<KeybindItem>;
}

export { ALL_GENRES, ENTRY_STATUS_OPTIONS } from "../lib/constants";

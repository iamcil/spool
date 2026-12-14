import { getAuthToken, type AuthUser } from "./auth";
import type {
  ActivityLogItem,
  AdminStats,
  AdminUserRecord,
  BrowseCategory,
  Media,
  MediaType,
  SortOrder,
  TmdbBrowseResponse,
  TypeFilter,
  UpdateMediaPayload,
  UpsertEntryPayload,
  UserEntry,
} from "../types/media";

export type {
  AdminStats,
  AdminUserRecord,
  UpdateMediaPayload,
  UpsertEntryPayload,
};

function authHeaders(withJson = false): Record<string, string> {
  const headers: Record<string, string> = {};
  if (withJson) {
    headers["Content-Type"] = "application/json";
  }
  const token = getAuthToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function fetchMediaCatalog(): Promise<Media[]> {
  const response = await fetch("/api/media");
  const data = (await response.json().catch(() => ({}))) as {
    media?: Media[];
    error?: string;
  };
  if (!response.ok || !Array.isArray(data.media)) {
    throw new Error(data.error ?? "Failed to load media catalog.");
  }
  return data.media;
}

export async function browseTmdbMedia(params: {
  type: TypeFilter;
  category: BrowseCategory;
  genre: string;
  sort: SortOrder;
  page?: number;
}): Promise<TmdbBrowseResponse> {
  const qs = new URLSearchParams({
    type: params.type,
    category: params.category,
    genre: params.genre || "all",
    sort: params.sort,
    page: String(params.page ?? 1),
  });
  const response = await fetch(`/api/tmdb/browse?${qs.toString()}`);
  const data = (await response.json().catch(() => ({}))) as Partial<
    TmdbBrowseResponse & { error?: string }
  >;
  if (!response.ok || !Array.isArray(data.media)) {
    throw new Error(data.error ?? "Failed to browse TMDB catalog.");
  }
  return {
    media: data.media,
    page: data.page ?? 1,
    totalPages: data.totalPages ?? 1,
    totalResults: data.totalResults ?? data.media.length,
    genres: Array.isArray(data.genres) ? data.genres : [],
    tmdbConfigured: Boolean(data.tmdbConfigured),
  };
}

export async function searchTmdbMedia(params: {
  query: string;
  type: TypeFilter;
  page?: number;
}): Promise<TmdbBrowseResponse> {
  const qs = new URLSearchParams({
    q: params.query,
    type: params.type,
    page: String(params.page ?? 1),
  });
  const response = await fetch(`/api/tmdb/search?${qs.toString()}`);
  const data = (await response.json().catch(() => ({}))) as Partial<
    TmdbBrowseResponse & { error?: string }
  >;
  if (!response.ok || !Array.isArray(data.media)) {
    throw new Error(data.error ?? "Failed to search TMDB.");
  }
  return {
    media: data.media,
    page: data.page ?? 1,
    totalPages: data.totalPages ?? 1,
    totalResults: data.totalResults ?? data.media.length,
    genres: Array.isArray(data.genres) ? data.genres : [],
    tmdbConfigured: Boolean(data.tmdbConfigured),
  };
}

export async function fetchMediaDetail(
  tmdbId: number,
  mediaType: MediaType,
): Promise<Media> {
  const response = await fetch(`/api/media/${mediaType}/${tmdbId}`);
  const data = (await response.json().catch(() => ({}))) as {
    media?: Media;
    error?: string;
  };
  if (!response.ok || !data.media) {
    throw new Error(data.error ?? "Failed to load media details.");
  }
  return data.media;
}

export async function fetchUserEntries(): Promise<UserEntry[]> {
  const response = await fetch("/api/entries", {
    headers: authHeaders(false),
  });
  const data = (await response.json().catch(() => ({}))) as {
    entries?: UserEntry[];
    error?: string;
  };
  if (!response.ok || !Array.isArray(data.entries)) {
    throw new Error(data.error ?? "Failed to load user entries.");
  }
  return data.entries;
}

export async function upsertUserEntry(
  tmdbId: number,
  mediaType: MediaType,
  payload: UpsertEntryPayload,
): Promise<UserEntry> {
  const response = await fetch(`/api/entries/${mediaType}/${tmdbId}`, {
    method: "PUT",
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as {
    entry?: UserEntry;
    error?: string;
  };
  if (!response.ok || !data.entry) {
    throw new Error(data.error ?? "Failed to save entry.");
  }
  return data.entry;
}

export async function deleteUserEntry(
  tmdbId: number,
  mediaType: MediaType,
): Promise<void> {
  const response = await fetch(`/api/entries/${mediaType}/${tmdbId}`, {
    method: "DELETE",
    headers: authHeaders(false),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(data.error ?? "Failed to delete entry.");
  }
}

export async function fetchActivityLogs(): Promise<ActivityLogItem[]> {
  const response = await fetch("/api/activity", {
    headers: authHeaders(false),
  });
  const data = (await response.json().catch(() => ({}))) as {
    activities?: ActivityLogItem[];
    error?: string;
  };
  if (!response.ok || !Array.isArray(data.activities)) {
    throw new Error(data.error ?? "Failed to load activity feed.");
  }
  return data.activities;
}

export async function deleteActivityLog(activityId: string): Promise<void> {
  const response = await fetch(
    `/api/activity/${encodeURIComponent(activityId)}`,
    {
      method: "DELETE",
      headers: authHeaders(false),
    },
  );
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(data.error ?? "Failed to delete activity item.");
  }
}

export async function fetchAdminStats(): Promise<AdminStats> {
  const response = await fetch("/api/admin/stats", {
    headers: authHeaders(false),
  });
  const data = (await response.json().catch(() => ({}))) as {
    stats?: AdminStats;
    error?: string;
  };
  if (!response.ok || !data.stats) {
    throw new Error(data.error ?? "Failed to load admin overview stats.");
  }
  return data.stats;
}

export async function fetchAdminUsers(): Promise<AdminUserRecord[]> {
  const response = await fetch("/api/admin/users", {
    headers: authHeaders(false),
  });
  const data = (await response.json().catch(() => ({}))) as {
    users?: AdminUserRecord[];
    error?: string;
  };
  if (!response.ok || !Array.isArray(data.users)) {
    throw new Error(data.error ?? "Failed to load users.");
  }
  return data.users;
}

export async function deleteAdminUser(userId: string): Promise<void> {
  const response = await fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
    headers: authHeaders(false),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(data.error ?? "Failed to delete user.");
  }
}

export async function updateAdminMedia(
  tmdbId: number,
  mediaType: MediaType,
  payload: UpdateMediaPayload,
): Promise<Media> {
  const response = await fetch(`/api/admin/media/${mediaType}/${tmdbId}`, {
    method: "PUT",
    headers: authHeaders(true),
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as {
    media?: Media;
    error?: string;
  };
  if (!response.ok || !data.media) {
    throw new Error(data.error ?? "Failed to update media entry.");
  }
  return data.media;
}

export async function updateAccountUsername(
  username: string,
): Promise<AuthUser> {
  const response = await fetch("/api/account/username", {
    method: "PUT",
    headers: authHeaders(true),
    body: JSON.stringify({ username }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    user?: AuthUser;
    error?: string;
  };
  if (!response.ok || !data.user) {
    throw new Error(data.error ?? "Failed to update username.");
  }
  return data.user;
}

export async function updateAccountPassword(
  currentPassword: string,
  newPassword: string,
  confirmPassword: string,
): Promise<void> {
  const response = await fetch("/api/account/password", {
    method: "PUT",
    headers: authHeaders(true),
    body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(data.error ?? "Failed to update password.");
  }
}

export async function updateAccountPreferences(
  activityLoggingEnabled: boolean,
): Promise<AuthUser> {
  const response = await fetch("/api/account/preferences", {
    method: "PUT",
    headers: authHeaders(true),
    body: JSON.stringify({
      activity_logging_enabled: activityLoggingEnabled,
    }),
  });
  const data = (await response.json().catch(() => ({}))) as {
    user?: AuthUser;
    error?: string;
  };
  if (!response.ok || !data.user) {
    throw new Error(data.error ?? "Failed to update preferences.");
  }
  return data.user;
}

export async function deleteOwnAccount(password: string): Promise<void> {
  const response = await fetch("/api/account", {
    method: "DELETE",
    headers: authHeaders(true),
    body: JSON.stringify({ password }),
  });
  if (!response.ok) {
    const data = (await response.json().catch(() => ({}))) as {
      error?: string;
    };
    throw new Error(data.error ?? "Failed to delete account.");
  }
}

export async function exportUserData(): Promise<Record<string, unknown>> {
  const response = await fetch("/api/account/export", {
    headers: authHeaders(false),
  });
  const data = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  > & { error?: string };
  if (!response.ok) {
    throw new Error(data.error ?? "Failed to export user data.");
  }
  return data;
}

export async function exportAdminSystemData(): Promise<
  Record<string, unknown>
> {
  const response = await fetch("/api/admin/export", {
    headers: authHeaders(false),
  });
  const data = (await response.json().catch(() => ({}))) as Record<
    string,
    unknown
  > & { error?: string };
  if (!response.ok) {
    throw new Error(data.error ?? "Failed to export system data.");
  }
  return data;
}

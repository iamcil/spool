import crypto from "node:crypto";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { Request, Response } from "express";
import { extractBearerToken, sha256Hex } from "./auth.ts";
import {
  ADMIN_USERNAME,
  buildSeedCast,
  DEFAULT_ADMIN_HASH,
  DEFAULT_ADMIN_ID,
  SEED_MEDIA,
  SESSION_TTL_MS,
  type CastMember,
  type DbActivityRow,
  type DbMediaRow,
  type DbSessionRow,
  type DbUserEntryRow,
  type DbUserRow,
  type MediaType,
  type UserRole,
} from "./constants.ts";
import type { NormalizedTmdbMedia } from "./tmdb.ts";

const dbPath = path.resolve(process.cwd(), "spool.db");
export const db = new DatabaseSync(dbPath);

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'admin')) DEFAULT 'user',
    activity_logging_enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('user', 'admin')),
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS media (
    tmdb_id INTEGER NOT NULL,
    media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
    title TEXT NOT NULL,
    overview TEXT NOT NULL,
    poster_path TEXT NOT NULL,
    backdrop_path TEXT NOT NULL,
    release_date TEXT NOT NULL,
    genres TEXT NOT NULL,
    vote_average REAL NOT NULL,
    runtime INTEGER,
    number_of_seasons INTEGER,
    number_of_episodes INTEGER,
    season_episode_counts TEXT NOT NULL DEFAULT '[]',
    cast_members TEXT NOT NULL DEFAULT '[]',
    details_fetched INTEGER NOT NULL DEFAULT 0,
    admin_edited INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (tmdb_id, media_type)
  );

  CREATE TABLE IF NOT EXISTS user_entries (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    tmdb_id INTEGER NOT NULL,
    media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
    status TEXT NOT NULL CHECK (status IN ('Watching', 'Completed', 'Paused', 'Plan to Watch', 'Dropped')),
    user_rating INTEGER CHECK (user_rating IS NULL OR (user_rating >= 1 AND user_rating <= 10)),
    progress TEXT NOT NULL DEFAULT '0',
    current_season INTEGER NOT NULL DEFAULT 1,
    rewatch_count INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '',
    is_favorite INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    UNIQUE (user_id, tmdb_id, media_type),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (tmdb_id, media_type) REFERENCES media(tmdb_id, media_type) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS activity_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    tmdb_id INTEGER,
    media_title TEXT NOT NULL DEFAULT '',
    media_type TEXT CHECK (media_type IS NULL OR media_type IN ('movie', 'tv')),
    action TEXT NOT NULL,
    summary TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_activity_logs_user_created
    ON activity_logs (user_id, created_at DESC);
`);

function hasColumn(tableName: string, columnName: string): boolean {
  const columns = db.prepare(`PRAGMA table_info(${tableName})`).all() as Array<{
    name: string;
  }>;
  return columns.some((col) => col.name === columnName);
}

if (!hasColumn("users", "activity_logging_enabled")) {
  db.exec(
    "ALTER TABLE users ADD COLUMN activity_logging_enabled INTEGER NOT NULL DEFAULT 1",
  );
}
if (!hasColumn("media", "season_episode_counts")) {
  db.exec(
    "ALTER TABLE media ADD COLUMN season_episode_counts TEXT NOT NULL DEFAULT '[]'",
  );
}
if (!hasColumn("media", "cast_members")) {
  db.exec(
    "ALTER TABLE media ADD COLUMN cast_members TEXT NOT NULL DEFAULT '[]'",
  );
}
if (!hasColumn("media", "details_fetched")) {
  db.exec(
    "ALTER TABLE media ADD COLUMN details_fetched INTEGER NOT NULL DEFAULT 1",
  );
}
if (!hasColumn("media", "admin_edited")) {
  db.exec(
    "ALTER TABLE media ADD COLUMN admin_edited INTEGER NOT NULL DEFAULT 0",
  );
}
if (!hasColumn("media", "updated_at")) {
  db.exec(
    "ALTER TABLE media ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''",
  );
}
if (!hasColumn("user_entries", "is_favorite")) {
  db.exec(
    "ALTER TABLE user_entries ADD COLUMN is_favorite INTEGER NOT NULL DEFAULT 0",
  );
}
if (hasColumn("user_entries", "tags")) {
  try {
    db.exec("ALTER TABLE user_entries DROP COLUMN tags");
  } catch {
    // Ignore if legacy SQLite refuses DROP COLUMN
  }
}
if (!hasColumn("user_entries", "current_season")) {
  db.exec(
    "ALTER TABLE user_entries ADD COLUMN current_season INTEGER NOT NULL DEFAULT 1",
  );
}
if (!hasColumn("user_entries", "rewatch_count")) {
  db.exec(
    "ALTER TABLE user_entries ADD COLUMN rewatch_count INTEGER NOT NULL DEFAULT 0",
  );
}

const mediaSchemaRow = db
  .prepare(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'media' LIMIT 1",
  )
  .get() as { sql?: string } | undefined;

const userEntriesSchemaRow = db
  .prepare(
    "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'user_entries' LIMIT 1",
  )
  .get() as { sql?: string } | undefined;

const needsMediaCompositeMigration =
  Boolean(mediaSchemaRow?.sql) &&
  !mediaSchemaRow!.sql!.includes("PRIMARY KEY (tmdb_id, media_type)");

const hasEntryMediaTypeColumn = hasColumn("user_entries", "media_type");
const needsUserEntriesMigration =
  Boolean(userEntriesSchemaRow?.sql) &&
  (!userEntriesSchemaRow!.sql!.includes("'Paused'") ||
    !userEntriesSchemaRow!.sql!.includes(
      "UNIQUE (user_id, tmdb_id, media_type)",
    ) ||
    !hasEntryMediaTypeColumn);

if (needsMediaCompositeMigration || needsUserEntriesMigration) {
  db.exec("PRAGMA foreign_keys = OFF");
  db.exec("BEGIN");
  try {
    if (needsMediaCompositeMigration) {
      db.exec(`
        CREATE TABLE media_migrated (
          tmdb_id INTEGER NOT NULL,
          media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
          title TEXT NOT NULL,
          overview TEXT NOT NULL,
          poster_path TEXT NOT NULL,
          backdrop_path TEXT NOT NULL,
          release_date TEXT NOT NULL,
          genres TEXT NOT NULL,
          vote_average REAL NOT NULL,
          runtime INTEGER,
          number_of_seasons INTEGER,
          number_of_episodes INTEGER,
          season_episode_counts TEXT NOT NULL DEFAULT '[]',
          cast_members TEXT NOT NULL DEFAULT '[]',
          details_fetched INTEGER NOT NULL DEFAULT 0,
          admin_edited INTEGER NOT NULL DEFAULT 0,
          updated_at TEXT NOT NULL DEFAULT '',
          PRIMARY KEY (tmdb_id, media_type)
        );
        INSERT INTO media_migrated (
          tmdb_id, media_type, title, overview, poster_path, backdrop_path,
          release_date, genres, vote_average, runtime, number_of_seasons,
          number_of_episodes, season_episode_counts, cast_members,
          details_fetched, admin_edited, updated_at
        )
        SELECT
          tmdb_id, media_type, title, overview, poster_path, backdrop_path,
          release_date, genres, vote_average, runtime, number_of_seasons,
          number_of_episodes, COALESCE(season_episode_counts, '[]'),
          COALESCE(cast_members, '[]'), COALESCE(details_fetched, 1),
          COALESCE(admin_edited, 0), COALESCE(updated_at, '')
        FROM media;
      `);
    }

    const mediaTypeSelectExpr = hasEntryMediaTypeColumn
      ? "COALESCE(e.media_type, m.media_type, 'movie')"
      : "COALESCE(m.media_type, 'movie')";

    db.exec(`
      CREATE TABLE user_entries_migrated (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        tmdb_id INTEGER NOT NULL,
        media_type TEXT NOT NULL CHECK (media_type IN ('movie', 'tv')),
        status TEXT NOT NULL CHECK (status IN ('Watching', 'Completed', 'Paused', 'Plan to Watch', 'Dropped')),
        user_rating INTEGER CHECK (user_rating IS NULL OR (user_rating >= 1 AND user_rating <= 10)),
        progress TEXT NOT NULL DEFAULT '0',
        current_season INTEGER NOT NULL DEFAULT 1,
        rewatch_count INTEGER NOT NULL DEFAULT 0,
        notes TEXT NOT NULL DEFAULT '',
        is_favorite INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        UNIQUE (user_id, tmdb_id, media_type),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (tmdb_id, media_type) REFERENCES media(tmdb_id, media_type) ON DELETE CASCADE
      );
      INSERT INTO user_entries_migrated (
        id, user_id, tmdb_id, media_type, status, user_rating, progress,
        current_season, rewatch_count, notes, is_favorite, updated_at
      )
      SELECT
        e.id,
        e.user_id,
        e.tmdb_id,
        ${mediaTypeSelectExpr},
        e.status,
        e.user_rating,
        e.progress,
        e.current_season,
        e.rewatch_count,
        e.notes,
        e.is_favorite,
        e.updated_at
      FROM user_entries e
      LEFT JOIN media m ON m.tmdb_id = e.tmdb_id;
    `);

    db.exec("DROP TABLE user_entries");
    db.exec("ALTER TABLE user_entries_migrated RENAME TO user_entries");

    if (needsMediaCompositeMigration) {
      db.exec("DROP TABLE media");
      db.exec("ALTER TABLE media_migrated RENAME TO media");
    }

    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  } finally {
    db.exec("PRAGMA foreign_keys = ON");
  }
}

db.prepare(
  "INSERT OR IGNORE INTO users (id, username, password_hash, role, created_at) VALUES (?, ?, ?, 'admin', ?)",
).run(
  DEFAULT_ADMIN_ID,
  ADMIN_USERNAME,
  DEFAULT_ADMIN_HASH,
  new Date().toISOString(),
);

const insertSeedMediaStmt = db.prepare(`
  INSERT OR IGNORE INTO media (
    tmdb_id, media_type, title, overview, poster_path, backdrop_path,
    release_date, genres, vote_average, runtime, number_of_seasons,
    number_of_episodes, season_episode_counts, cast_members,
    details_fetched, admin_edited, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)
`);

const backfillSeedSeasonCountsStmt = db.prepare(`
  UPDATE media
  SET season_episode_counts = ?
  WHERE tmdb_id = ? AND media_type = ? AND (season_episode_counts IS NULL OR season_episode_counts = '[]' OR season_episode_counts = '')
`);

const backfillSeedCastStmt = db.prepare(`
  UPDATE media
  SET cast_members = ?
  WHERE tmdb_id = ? AND media_type = ? AND (
    cast_members IS NULL
    OR cast_members = '[]'
    OR cast_members = ''
    OR cast_members LIKE '%Clara Sato%'
    OR cast_members LIKE '%Julian Mercer%'
    OR cast_members LIKE '%Elena Vance%'
    OR cast_members LIKE '%Nadia Okafor%'
  )
`);

const seedNow = new Date().toISOString();
for (const item of SEED_MEDIA) {
  const castJson = JSON.stringify(buildSeedCast(item.tmdb_id, item.media_type));
  const seasonCountsJson = JSON.stringify(item.season_episode_counts ?? []);
  insertSeedMediaStmt.run(
    item.tmdb_id,
    item.media_type,
    item.title,
    item.overview,
    item.poster_path,
    item.backdrop_path,
    item.release_date,
    JSON.stringify(item.genres),
    item.vote_average,
    item.runtime,
    item.number_of_seasons,
    item.number_of_episodes,
    seasonCountsJson,
    castJson,
    seedNow,
  );
  if (item.season_episode_counts && item.season_episode_counts.length > 0) {
    backfillSeedSeasonCountsStmt.run(
      seasonCountsJson,
      item.tmdb_id,
      item.media_type,
    );
  }
  backfillSeedCastStmt.run(castJson, item.tmdb_id, item.media_type);
}

export const selectUserByUsernameStmt = db.prepare(
  "SELECT id, username, password_hash, role, activity_logging_enabled, created_at FROM users WHERE username = ? LIMIT 1",
);
export const selectUserByUsernameAndRoleStmt = db.prepare(
  "SELECT id, username, password_hash, role, activity_logging_enabled, created_at FROM users WHERE username = ? AND role = ? LIMIT 1",
);
export const insertUserStmt = db.prepare(
  "INSERT INTO users (id, username, password_hash, role, activity_logging_enabled, created_at) VALUES (?, ?, ?, ?, 1, ?)",
);
export const updateUsernameStmt = db.prepare(
  "UPDATE users SET username = ? WHERE id = ?",
);
export const updateSessionsUsernameStmt = db.prepare(
  "UPDATE sessions SET username = ? WHERE user_id = ?",
);
export const updatePasswordStmt = db.prepare(
  "UPDATE users SET password_hash = ? WHERE id = ?",
);
export const updateActivityLoggingStmt = db.prepare(
  "UPDATE users SET activity_logging_enabled = ? WHERE id = ?",
);
export const deleteEntriesByUserStmt = db.prepare(
  "DELETE FROM user_entries WHERE user_id = ?",
);
export const deleteActivitiesByUserStmt = db.prepare(
  "DELETE FROM activity_logs WHERE user_id = ?",
);
export const insertSessionStmt = db.prepare(
  "INSERT INTO sessions (token_hash, user_id, username, role, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)",
);
export const selectSessionStmt = db.prepare(
  "SELECT token_hash, user_id, username, role, created_at, expires_at FROM sessions WHERE token_hash = ? LIMIT 1",
);
export const deleteSessionStmt = db.prepare(
  "DELETE FROM sessions WHERE token_hash = ?",
);
export const deleteExpiredSessionsStmt = db.prepare(
  "DELETE FROM sessions WHERE expires_at <= ?",
);

const MEDIA_SELECT_COLUMNS =
  "tmdb_id, media_type, title, overview, poster_path, backdrop_path, release_date, genres, vote_average, runtime, number_of_seasons, number_of_episodes, season_episode_counts, cast_members, details_fetched, admin_edited, updated_at";

export const selectAllMediaStmt = db.prepare(
  `SELECT ${MEDIA_SELECT_COLUMNS} FROM media ORDER BY release_date DESC, tmdb_id ASC`,
);
export const selectMediaByKeyStmt = db.prepare(
  `SELECT ${MEDIA_SELECT_COLUMNS} FROM media WHERE tmdb_id = ? AND media_type = ? LIMIT 1`,
);
export const selectMediaByIdFallbackStmt = db.prepare(
  `SELECT ${MEDIA_SELECT_COLUMNS} FROM media WHERE tmdb_id = ? LIMIT 1`,
);
export const updateMediaStmt = db.prepare(`
  UPDATE media
  SET title = ?, overview = ?, poster_path = ?, backdrop_path = ?,
      release_date = ?, genres = ?, vote_average = ?, runtime = ?,
      number_of_seasons = ?, number_of_episodes = ?, season_episode_counts = ?,
      cast_members = ?, details_fetched = 1, admin_edited = 1, updated_at = ?
  WHERE tmdb_id = ? AND media_type = ?
`);

const upsertTmdbSummaryStmt = db.prepare(`
  INSERT INTO media (
    tmdb_id, media_type, title, overview, poster_path, backdrop_path,
    release_date, genres, vote_average, runtime, number_of_seasons,
    number_of_episodes, season_episode_counts, cast_members,
    details_fetched, admin_edited, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, '[]', '[]', 0, 0, ?)
  ON CONFLICT(tmdb_id, media_type) DO UPDATE SET
    title = excluded.title,
    overview = CASE WHEN excluded.overview != '' THEN excluded.overview ELSE media.overview END,
    poster_path = CASE WHEN excluded.poster_path != '' THEN excluded.poster_path ELSE media.poster_path END,
    backdrop_path = CASE WHEN excluded.backdrop_path != '' THEN excluded.backdrop_path ELSE media.backdrop_path END,
    release_date = CASE WHEN excluded.release_date != '' THEN excluded.release_date ELSE media.release_date END,
    genres = CASE WHEN excluded.genres != '[]' THEN excluded.genres ELSE media.genres END,
    vote_average = excluded.vote_average,
    updated_at = excluded.updated_at
  WHERE media.details_fetched = 0 AND media.admin_edited = 0
`);

const upsertTmdbDetailStmt = db.prepare(`
  INSERT INTO media (
    tmdb_id, media_type, title, overview, poster_path, backdrop_path,
    release_date, genres, vote_average, runtime, number_of_seasons,
    number_of_episodes, season_episode_counts, cast_members,
    details_fetched, admin_edited, updated_at
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?)
  ON CONFLICT(tmdb_id, media_type) DO UPDATE SET
    title = excluded.title,
    overview = CASE WHEN excluded.overview != '' THEN excluded.overview ELSE media.overview END,
    poster_path = CASE WHEN excluded.poster_path != '' THEN excluded.poster_path ELSE media.poster_path END,
    backdrop_path = CASE WHEN excluded.backdrop_path != '' THEN excluded.backdrop_path ELSE media.backdrop_path END,
    release_date = CASE WHEN excluded.release_date != '' THEN excluded.release_date ELSE media.release_date END,
    genres = excluded.genres,
    vote_average = excluded.vote_average,
    runtime = excluded.runtime,
    number_of_seasons = excluded.number_of_seasons,
    number_of_episodes = excluded.number_of_episodes,
    season_episode_counts = excluded.season_episode_counts,
    cast_members = excluded.cast_members,
    details_fetched = 1,
    updated_at = excluded.updated_at
  WHERE media.admin_edited = 0
`);

export const selectEntriesByUserStmt = db.prepare(
  "SELECT id, user_id, tmdb_id, media_type, status, user_rating, progress, current_season, rewatch_count, notes, is_favorite, updated_at FROM user_entries WHERE user_id = ? ORDER BY updated_at DESC",
);
export const selectEntryByUserAndMediaStmt = db.prepare(
  "SELECT id, user_id, tmdb_id, media_type, status, user_rating, progress, current_season, rewatch_count, notes, is_favorite, updated_at FROM user_entries WHERE user_id = ? AND tmdb_id = ? AND media_type = ? LIMIT 1",
);
export const upsertEntryStmt = db.prepare(`
  INSERT INTO user_entries (id, user_id, tmdb_id, media_type, status, user_rating, progress, current_season, rewatch_count, notes, is_favorite, updated_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(user_id, tmdb_id, media_type) DO UPDATE SET
    status = excluded.status,
    user_rating = excluded.user_rating,
    progress = excluded.progress,
    current_season = excluded.current_season,
    rewatch_count = excluded.rewatch_count,
    notes = excluded.notes,
    is_favorite = excluded.is_favorite,
    updated_at = excluded.updated_at
`);
export const deleteEntryStmt = db.prepare(
  "DELETE FROM user_entries WHERE user_id = ? AND tmdb_id = ? AND media_type = ?",
);
export const selectActivitiesByUserStmt = db.prepare(
  "SELECT id, user_id, tmdb_id, media_title, media_type, action, summary, created_at FROM activity_logs WHERE user_id = ? ORDER BY created_at DESC LIMIT 100",
);
export const selectAllActivitiesByUserStmt = db.prepare(
  "SELECT id, user_id, tmdb_id, media_title, media_type, action, summary, created_at FROM activity_logs WHERE user_id = ? ORDER BY created_at DESC",
);
export const insertActivityStmt = db.prepare(
  "INSERT INTO activity_logs (id, user_id, tmdb_id, media_title, media_type, action, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
);
export const deleteActivityByIdStmt = db.prepare(
  "DELETE FROM activity_logs WHERE id = ? AND user_id = ?",
);
export const selectAdminUsersStmt = db.prepare(`
  SELECT
    u.id,
    u.username,
    u.role,
    u.created_at,
    COUNT(e.id) AS entry_count
  FROM users u
  LEFT JOIN user_entries e ON e.user_id = u.id
  GROUP BY u.id
  ORDER BY CASE WHEN u.role = 'admin' THEN 0 ELSE 1 END ASC, u.created_at DESC
`);
export const selectAdminExportUsersStmt = db.prepare(`
  SELECT
    u.id,
    u.username,
    u.role,
    u.activity_logging_enabled,
    u.created_at,
    COUNT(e.id) AS entry_count
  FROM users u
  LEFT JOIN user_entries e ON e.user_id = u.id
  GROUP BY u.id
  ORDER BY CASE WHEN u.role = 'admin' THEN 0 ELSE 1 END ASC, u.created_at DESC
`);
export const selectUserByIdStmt = db.prepare(
  "SELECT id, username, password_hash, role, activity_logging_enabled, created_at FROM users WHERE id = ? LIMIT 1",
);
export const deleteSessionsByUserStmt = db.prepare(
  "DELETE FROM sessions WHERE user_id = ?",
);
export const deleteUserByIdStmt = db.prepare(
  "DELETE FROM users WHERE id = ?",
);
export const countStandardUsersStmt = db.prepare(
  "SELECT COUNT(*) AS count FROM users WHERE role = 'user'",
);
export const countMediaStatsStmt = db.prepare(`
  SELECT
    COUNT(*) AS total,
    SUM(CASE WHEN media_type = 'movie' THEN 1 ELSE 0 END) AS movies,
    SUM(CASE WHEN media_type = 'tv' THEN 1 ELSE 0 END) AS tv_shows
  FROM media
`);

export function runInTransaction(work: () => void): void {
  db.exec("BEGIN");
  try {
    work();
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

export function upsertTmdbSummaries(items: NormalizedTmdbMedia[]) {
  const now = new Date().toISOString();
  const serialized: Array<ReturnType<typeof serializeMedia>> = [];
  runInTransaction(() => {
    for (const item of items) {
      upsertTmdbSummaryStmt.run(
        item.tmdb_id,
        item.media_type,
        item.title,
        item.overview,
        item.poster_path,
        item.backdrop_path,
        item.release_date,
        JSON.stringify(item.genres),
        item.vote_average,
        now,
      );
      const row = selectMediaByKeyStmt.get(
        item.tmdb_id,
        item.media_type,
      ) as unknown as DbMediaRow | undefined;
      if (row) {
        serialized.push(serializeMedia(row));
      }
    }
  });
  return serialized;
}

export function upsertTmdbDetail(item: NormalizedTmdbMedia) {
  const now = new Date().toISOString();
  upsertTmdbDetailStmt.run(
    item.tmdb_id,
    item.media_type,
    item.title,
    item.overview,
    item.poster_path,
    item.backdrop_path,
    item.release_date,
    JSON.stringify(item.genres),
    item.vote_average,
    item.runtime,
    item.number_of_seasons,
    item.number_of_episodes,
    JSON.stringify(item.season_episode_counts),
    JSON.stringify(item.cast),
    now,
  );
  const row = selectMediaByKeyStmt.get(
    item.tmdb_id,
    item.media_type,
  ) as unknown as DbMediaRow;
  return serializeMedia(row);
}

export function serializeMedia(row: DbMediaRow) {
  let genres: string[] = [];
  try {
    const parsed = JSON.parse(row.genres);
    if (Array.isArray(parsed)) {
      genres = parsed.filter((g): g is string => typeof g === "string");
    }
  } catch {
    genres = [];
  }

  let seasonEpisodeCounts: number[] = [];
  try {
    const parsed = JSON.parse(row.season_episode_counts || "[]");
    if (Array.isArray(parsed)) {
      seasonEpisodeCounts = parsed
        .map((n) => Math.floor(Number(n)))
        .filter((n) => Number.isInteger(n) && n >= 1);
    }
  } catch {
    seasonEpisodeCounts = [];
  }

  let cast: CastMember[] = [];
  try {
    const parsed = JSON.parse(row.cast_members);
    if (Array.isArray(parsed)) {
      cast = parsed
        .filter(
          (c): c is CastMember =>
            Boolean(c) &&
            typeof c === "object" &&
            typeof c.name === "string" &&
            typeof c.character === "string",
        )
        .map((c) => ({
          name: c.name,
          character: c.character,
          ...(typeof c.role === "string" && c.role ? { role: c.role } : {}),
          ...(typeof c.profile_path === "string" && c.profile_path
            ? { profile_path: c.profile_path }
            : {}),
        }));
    }
  } catch {
    cast = [];
  }

  return {
    tmdb_id: row.tmdb_id,
    media_type: row.media_type,
    title: row.title,
    overview: row.overview,
    poster_path: row.poster_path,
    backdrop_path: row.backdrop_path,
    release_date: row.release_date,
    genres,
    vote_average: row.vote_average,
    ...(row.runtime !== null ? { runtime: row.runtime } : {}),
    ...(row.number_of_seasons !== null
      ? { number_of_seasons: row.number_of_seasons }
      : {}),
    ...(row.number_of_episodes !== null
      ? { number_of_episodes: row.number_of_episodes }
      : {}),
    ...(row.media_type === "tv" && seasonEpisodeCounts.length > 0
      ? { season_episode_counts: seasonEpisodeCounts }
      : {}),
    cast,
    details_fetched: Boolean(row.details_fetched),
  };
}

export function serializeEntry(row: DbUserEntryRow) {
  const numericProgress = /^\d+$/.test(row.progress)
    ? Number(row.progress)
    : row.progress;

  return {
    id: row.id,
    user_id: row.user_id,
    tmdb_id: row.tmdb_id,
    media_type: row.media_type,
    status: row.status,
    user_rating: row.user_rating,
    progress: numericProgress,
    current_season: Math.max(1, Number(row.current_season ?? 1)),
    rewatch_count: Math.max(0, Number(row.rewatch_count ?? 0)),
    notes: row.notes,
    is_favorite: Boolean(row.is_favorite),
    updated_at: row.updated_at,
  };
}

export function serializeActivity(row: DbActivityRow) {
  return {
    id: row.id,
    user_id: row.user_id,
    tmdb_id: row.tmdb_id,
    media_title: row.media_title,
    media_type: row.media_type,
    action: row.action,
    summary: row.summary,
    created_at: row.created_at,
  };
}

export function maybeRecordActivity(
  userId: string,
  opts: {
    tmdbId?: number | null;
    mediaTitle?: string;
    mediaType?: MediaType | null;
    action: string;
    summary: string;
  },
): void {
  const user = selectUserByIdStmt.get(userId) as DbUserRow | undefined;
  if (!user || user.role === "admin" || !user.activity_logging_enabled) {
    return;
  }
  insertActivityStmt.run(
    crypto.randomUUID(),
    userId,
    opts.tmdbId ?? null,
    opts.mediaTitle ?? "",
    opts.mediaType ?? null,
    opts.action,
    opts.summary.slice(0, 240),
    new Date().toISOString(),
  );
}

export function createSession(
  userId: string,
  username: string,
  role: UserRole,
): string {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);
  deleteExpiredSessionsStmt.run(now.toISOString());

  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256Hex(token);
  insertSessionStmt.run(
    tokenHash,
    userId,
    username,
    role,
    now.toISOString(),
    expiresAt.toISOString(),
  );
  return token;
}

export function getAuthenticatedSession(req: Request): DbSessionRow | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  const tokenHash = sha256Hex(token);
  const row = selectSessionStmt.get(tokenHash) as DbSessionRow | undefined;
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    deleteSessionStmt.run(tokenHash);
    return null;
  }
  return row;
}

export function requireAdminSession(
  req: Request,
  res: Response,
): DbSessionRow | null {
  const session = getAuthenticatedSession(req);
  if (!session) {
    res.status(401).json({ error: "Unauthorized" });
    return null;
  }
  if (session.role !== "admin") {
    res.status(403).json({ error: "Administrator access required." });
    return null;
  }
  return session;
}

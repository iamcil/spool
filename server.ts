import "./server/env.ts";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express, { type Request, type Response } from "express";
import {
  asString,
  extractBearerToken,
  getEnvAdminPassword,
  hashPassword,
  normalizeUsername,
  parseTmdbId,
  sha256Hex,
  timingSafeStringEqual,
  verifyPassword,
} from "./server/auth.ts";
import {
  ADMIN_USERNAME,
  DEFAULT_ADMIN_ID,
  HOST,
  PORT,
  USERNAME_REGEX,
  VALID_ENTRY_STATUSES,
  type AdminUserStatsRow,
  type CastMember,
  type DbActivityRow,
  type DbMediaRow,
  type DbUserEntryRow,
  type DbUserRow,
  type MediaType,
} from "./server/constants.ts";
import {
  countMediaStatsStmt,
  countStandardUsersStmt,
  createSession,
  deleteActivitiesByUserStmt,
  deleteActivityByIdStmt,
  deleteEntriesByUserStmt,
  deleteEntryStmt,
  deleteSessionStmt,
  deleteSessionsByUserStmt,
  deleteUserByIdStmt,
  getAuthenticatedSession,
  insertUserStmt,
  maybeRecordActivity,
  requireAdminSession,
  runInTransaction,
  selectActivitiesByUserStmt,
  selectAdminExportUsersStmt,
  selectAdminUsersStmt,
  selectAllActivitiesByUserStmt,
  selectAllMediaStmt,
  selectEntriesByUserStmt,
  selectEntryByUserAndMediaStmt,
  selectMediaByIdFallbackStmt,
  selectMediaByKeyStmt,
  selectUserByIdStmt,
  selectUserByUsernameAndRoleStmt,
  selectUserByUsernameStmt,
  serializeActivity,
  serializeEntry,
  serializeMedia,
  updateActivityLoggingStmt,
  updateMediaStmt,
  updatePasswordStmt,
  updateSessionsUsernameStmt,
  updateUsernameStmt,
  upsertEntryStmt,
  upsertTmdbDetail,
  upsertTmdbSummaries,
} from "./server/db.ts";
import {
  browseTmdbMedia,
  fetchTmdbGenresList,
  fetchTmdbMediaDetails,
  isTmdbConfigured,
  searchTmdbMedia,
  TmdbError,
} from "./server/tmdb.ts";

function parseMediaType(raw: unknown): MediaType | null {
  return raw === "movie" || raw === "tv" ? raw : null;
}

function getLocalGenres(): string[] {
  const rows = selectAllMediaStmt.all() as unknown as DbMediaRow[];
  const unique = new Set<string>();
  for (const row of rows) {
    for (const genre of serializeMedia(row).genres) {
      if (genre.trim()) unique.add(genre.trim());
    }
  }
  return Array.from(unique).sort((a, b) => a.localeCompare(b));
}

function filterLocalCatalog(opts: {
  type: "all" | MediaType;
  genre?: string;
  query?: string;
  sort?: "default" | "newest" | "oldest" | "title";
  page?: number;
}) {
  const rows = selectAllMediaStmt.all() as unknown as DbMediaRow[];
  const serialized = rows.map(serializeMedia);
  const genresSet = new Set<string>();
  for (const item of serialized) {
    for (const g of item.genres) {
      if (g.trim()) genresSet.add(g.trim());
    }
  }

  const normalizedQuery = (opts.query ?? "").trim().toLowerCase();
  const normalizedGenre = (opts.genre ?? "").trim();

  const filtered = serialized.filter((item) => {
    if (opts.type !== "all" && item.media_type !== opts.type) return false;
    if (
      normalizedGenre &&
      normalizedGenre !== "all" &&
      !item.genres.some((g) => g.toLowerCase() === normalizedGenre.toLowerCase())
    ) {
      return false;
    }
    if (normalizedQuery) {
      const haystack =
        `${item.title} ${item.genres.join(" ")} ${item.release_date} ${item.overview}`.toLowerCase();
      if (!haystack.includes(normalizedQuery)) return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (opts.sort === "title") {
      return a.title.localeCompare(b.title) || a.tmdb_id - b.tmdb_id;
    }
    if (opts.sort === "oldest") {
      return (
        a.release_date.localeCompare(b.release_date) ||
        a.title.localeCompare(b.title)
      );
    }
    if (opts.sort === "newest" || opts.sort === "default") {
      return (
        b.release_date.localeCompare(a.release_date) ||
        a.title.localeCompare(b.title)
      );
    }
    return 0;
  });

  const pageSize = 20;
  const totalResults = sorted.length;
  const totalPages = Math.max(1, Math.ceil(totalResults / pageSize));
  const page = Math.max(1, Math.min(totalPages, Math.floor(opts.page ?? 1)));
  const start = (page - 1) * pageSize;

  return {
    media: sorted.slice(start, start + pageSize),
    page,
    totalPages,
    totalResults,
    genres: Array.from(genresSet).sort((a, b) => a.localeCompare(b)),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "32kb" }));

  app.post("/api/auth/signup", (req: Request, res: Response) => {
    const username = normalizeUsername(req.body?.username);
    const password = asString(req.body?.password);
    const confirmPassword = asString(req.body?.confirmPassword);

    if (!username) {
      res.status(400).json({ error: "Please enter a username." });
      return;
    }
    if (!USERNAME_REGEX.test(username)) {
      res.status(400).json({
        error:
          "Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.",
      });
      return;
    }
    if (username === ADMIN_USERNAME) {
      res.status(400).json({ error: "This username is reserved." });
      return;
    }
    if (!password) {
      res.status(400).json({ error: "Please enter a password." });
      return;
    }
    if (password.length < 6) {
      res
        .status(400)
        .json({ error: "Password must be at least 6 characters long." });
      return;
    }
    if (!confirmPassword) {
      res.status(400).json({ error: "Please confirm your password." });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: "Passwords do not match." });
      return;
    }

    const existing = selectUserByUsernameStmt.get(username) as
      | DbUserRow
      | undefined;
    if (existing) {
      res.status(409).json({ error: "That username is already taken." });
      return;
    }

    const id = crypto.randomUUID();
    const createdAt = new Date().toISOString();
    insertUserStmt.run(id, username, hashPassword(password), "user", createdAt);

    const token = createSession(id, username, "user");
    res.status(201).json({
      token,
      user: {
        id,
        username,
        role: "user" as const,
        activity_logging_enabled: true,
      },
    });
  });

  app.post("/api/auth/login", (req: Request, res: Response) => {
    const username = normalizeUsername(req.body?.username);
    const password = asString(req.body?.password);

    if (!username) {
      res.status(400).json({ error: "Please enter your username." });
      return;
    }
    if (!password) {
      res.status(400).json({ error: "Please enter your password." });
      return;
    }

    const user = selectUserByUsernameAndRoleStmt.get(username, "user") as
      | DbUserRow
      | undefined;

    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: "Invalid username or password." });
      return;
    }

    const token = createSession(user.id, user.username, "user");
    res.json({
      token,
      user: {
        id: user.id,
        username: user.username,
        role: "user" as const,
        activity_logging_enabled: Boolean(user.activity_logging_enabled),
      },
    });
  });

  app.post("/api/auth/admin/login", (req: Request, res: Response) => {
    const username = normalizeUsername(req.body?.username) || ADMIN_USERNAME;
    const password = asString(req.body?.password);

    if (username !== ADMIN_USERNAME) {
      res.status(401).json({ error: "Invalid administrator credentials." });
      return;
    }
    if (!password) {
      res.status(400).json({ error: "Please enter the admin password." });
      return;
    }

    const envPassword = getEnvAdminPassword();
    if (envPassword) {
      if (!timingSafeStringEqual(password, envPassword)) {
        res.status(401).json({ error: "Invalid administrator credentials." });
        return;
      }

      const token = createSession(DEFAULT_ADMIN_ID, ADMIN_USERNAME, "admin");
      res.json({
        token,
        user: {
          id: DEFAULT_ADMIN_ID,
          username: ADMIN_USERNAME,
          role: "admin" as const,
        },
      });
      return;
    }

    const adminRow = selectUserByUsernameAndRoleStmt.get(
      ADMIN_USERNAME,
      "admin",
    ) as DbUserRow | undefined;

    if (!adminRow || !verifyPassword(password, adminRow.password_hash)) {
      res.status(401).json({ error: "Invalid administrator credentials." });
      return;
    }

    const token = createSession(adminRow.id, adminRow.username, "admin");
    res.json({
      token,
      user: {
        id: adminRow.id,
        username: adminRow.username,
        role: "admin" as const,
      },
    });
  });

  app.get("/api/auth/me", (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    const userRow = selectUserByIdStmt.get(session.user_id) as
      | DbUserRow
      | undefined;
    res.json({
      user: {
        id: session.user_id,
        username: session.username,
        role: session.role,
        activity_logging_enabled: userRow
          ? Boolean(userRow.activity_logging_enabled)
          : true,
      },
    });
  });

  app.post("/api/auth/logout", (req: Request, res: Response) => {
    const token = extractBearerToken(req);
    if (token) {
      deleteSessionStmt.run(sha256Hex(token));
    }
    res.json({ ok: true });
  });

  app.put("/api/account/username", (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (session.role === "admin") {
      res
        .status(403)
        .json({ error: "Administrator username cannot be changed." });
      return;
    }

    const username = normalizeUsername(req.body?.username);
    if (!username) {
      res.status(400).json({ error: "Please enter a username." });
      return;
    }
    if (!USERNAME_REGEX.test(username)) {
      res.status(400).json({
        error:
          "Username must be 3–32 characters using letters, numbers, dots, underscores, or hyphens.",
      });
      return;
    }
    if (username === ADMIN_USERNAME) {
      res.status(400).json({ error: "This username is reserved." });
      return;
    }

    const existing = selectUserByUsernameStmt.get(username) as
      | DbUserRow
      | undefined;
    if (existing && existing.id !== session.user_id) {
      res.status(409).json({ error: "That username is already taken." });
      return;
    }

    runInTransaction(() => {
      updateUsernameStmt.run(username, session.user_id);
      updateSessionsUsernameStmt.run(username, session.user_id);
    });

    maybeRecordActivity(session.user_id, {
      action: "account",
      summary: `Changed username to ${username}`,
    });

    const updatedUser = selectUserByIdStmt.get(session.user_id) as
      | DbUserRow
      | undefined;

    res.json({
      user: {
        id: session.user_id,
        username,
        role: session.role,
        activity_logging_enabled: updatedUser
          ? Boolean(updatedUser.activity_logging_enabled)
          : true,
      },
    });
  });

  app.put("/api/account/password", (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }

    if (session.role === "admin" && getEnvAdminPassword()) {
      res.status(400).json({
        error: "Administrator password is managed by environment configuration.",
      });
      return;
    }

    const currentPassword = asString(req.body?.currentPassword);
    const newPassword = asString(req.body?.newPassword);
    const confirmPassword = asString(req.body?.confirmPassword);

    if (!currentPassword) {
      res.status(400).json({ error: "Please enter your current password." });
      return;
    }
    if (!newPassword) {
      res.status(400).json({ error: "Please enter a new password." });
      return;
    }
    if (newPassword.length < 6) {
      res
        .status(400)
        .json({ error: "New password must be at least 6 characters long." });
      return;
    }
    if (newPassword !== confirmPassword) {
      res.status(400).json({ error: "New passwords do not match." });
      return;
    }

    const user = selectUserByIdStmt.get(session.user_id) as
      | DbUserRow
      | undefined;
    if (!user || !verifyPassword(currentPassword, user.password_hash)) {
      res.status(401).json({ error: "Current password is incorrect." });
      return;
    }

    updatePasswordStmt.run(hashPassword(newPassword), session.user_id);
    if (session.role !== "admin") {
      maybeRecordActivity(session.user_id, {
        action: "account",
        summary: "Updated account password",
      });
    }
    res.json({ ok: true });
  });

  app.put("/api/account/preferences", (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (session.role === "admin") {
      res
        .status(403)
        .json({ error: "Administrator accounts do not use activity logging." });
      return;
    }

    if (typeof req.body?.activity_logging_enabled !== "boolean") {
      res
        .status(400)
        .json({ error: "activity_logging_enabled must be a boolean." });
      return;
    }

    const enabled = req.body.activity_logging_enabled ? 1 : 0;
    updateActivityLoggingStmt.run(enabled, session.user_id);

    res.json({
      user: {
        id: session.user_id,
        username: session.username,
        role: session.role,
        activity_logging_enabled: Boolean(enabled),
      },
    });
  });

  app.delete("/api/account", (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (session.role === "admin") {
      res
        .status(403)
        .json({ error: "Administrator account cannot be deleted." });
      return;
    }

    const password = asString(req.body?.password);
    if (!password) {
      res
        .status(400)
        .json({ error: "Please enter your password to confirm deletion." });
      return;
    }

    const user = selectUserByIdStmt.get(session.user_id) as
      | DbUserRow
      | undefined;
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: "Incorrect password." });
      return;
    }

    runInTransaction(() => {
      deleteActivitiesByUserStmt.run(session.user_id);
      deleteEntriesByUserStmt.run(session.user_id);
      deleteSessionsByUserStmt.run(session.user_id);
      deleteUserByIdStmt.run(session.user_id);
    });

    res.json({ ok: true });
  });

  app.get("/api/account/export", (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (session.role === "admin") {
      res.status(403).json({
        error: "Administrator accounts must use system data export.",
      });
      return;
    }

    const user = selectUserByIdStmt.get(session.user_id) as
      | DbUserRow
      | undefined;
    if (!user) {
      res.status(404).json({ error: "Account not found." });
      return;
    }

    const entryRows = selectEntriesByUserStmt.all(
      session.user_id,
    ) as unknown as DbUserEntryRow[];
    const activityRows = selectAllActivitiesByUserStmt.all(
      session.user_id,
    ) as unknown as DbActivityRow[];

    const mediaRows = selectAllMediaStmt.all() as unknown as DbMediaRow[];
    const mediaTitleByKey = new Map<string, string>();
    for (const m of mediaRows) {
      mediaTitleByKey.set(`${m.media_type}:${m.tmdb_id}`, m.title);
    }

    const entries = entryRows.map((row) => {
      const serialized = serializeEntry(row);
      const mediaTitle = mediaTitleByKey.get(
        `${row.media_type}:${row.tmdb_id}`,
      );
      return {
        ...serialized,
        ...(mediaTitle ? { media_title: mediaTitle } : {}),
      };
    });

    const favorites = entries.filter((entry) => entry.is_favorite);
    const activityLogs = activityRows.map(serializeActivity);

    res.setHeader("Cache-Control", "no-store");
    res.json({
      exported_at: new Date().toISOString(),
      export_type: "user_backup",
      account: {
        id: user.id,
        username: user.username,
        role: user.role,
        activity_logging_enabled: Boolean(user.activity_logging_enabled),
        created_at: user.created_at,
      },
      entries,
      favorites,
      activity_logs: activityLogs,
    });
  });

  app.get("/api/tmdb/genres", async (_req: Request, res: Response) => {
    const localGenres = getLocalGenres();
    if (!isTmdbConfigured()) {
      res.json({ genres: localGenres, tmdbConfigured: false });
      return;
    }
    try {
      const tmdbGenres = await fetchTmdbGenresList();
      const merged = Array.from(new Set([...tmdbGenres, ...localGenres])).sort(
        (a, b) => a.localeCompare(b),
      );
      res.json({ genres: merged, tmdbConfigured: true });
    } catch (err) {
      const status = err instanceof TmdbError ? err.status : 502;
      const message =
        err instanceof Error ? err.message : "Failed to fetch TMDB genres.";
      res.status(status).json({ error: message });
    }
  });

  app.get("/api/tmdb/browse", async (req: Request, res: Response) => {
    const rawType = asString(req.query.type).trim();
    const type: "all" | MediaType =
      rawType === "movie" || rawType === "tv" ? rawType : "all";

    const rawCategory = asString(req.query.category).trim();
    const category: "trending" | "popular" =
      rawCategory === "popular" ? "popular" : "trending";

    const genre = asString(req.query.genre).trim() || "all";

    const rawSort = asString(req.query.sort).trim();
    const sort: "default" | "newest" | "oldest" | "title" =
      rawSort === "newest" || rawSort === "oldest" || rawSort === "title"
        ? rawSort
        : "default";

    const parsedPage = Number(req.query.page ?? 1);
    const page =
      Number.isFinite(parsedPage) && parsedPage >= 1
        ? Math.min(500, Math.floor(parsedPage))
        : 1;

    if (!isTmdbConfigured()) {
      const localResult = filterLocalCatalog({
        type,
        genre,
        sort,
        page,
      });
      res.json({
        ...localResult,
        tmdbConfigured: false,
      });
      return;
    }

    try {
      const result = await browseTmdbMedia({
        type,
        category,
        genre,
        sort,
        page,
      });
      const cached = upsertTmdbSummaries(result.items);
      const localGenres = getLocalGenres();
      const mergedGenres = Array.from(
        new Set([...result.genres, ...localGenres]),
      ).sort((a, b) => a.localeCompare(b));

      res.json({
        media: cached,
        page: result.page,
        totalPages: result.totalPages,
        totalResults: result.totalResults,
        genres: mergedGenres,
        tmdbConfigured: true,
      });
    } catch (err) {
      const status = err instanceof TmdbError ? err.status : 502;
      const message =
        err instanceof Error ? err.message : "Failed to fetch TMDB catalog.";
      res.status(status).json({ error: message });
    }
  });

  app.get("/api/tmdb/search", async (req: Request, res: Response) => {
    const query = asString(req.query.q).trim().slice(0, 120);
    const rawType = asString(req.query.type).trim();
    const type: "all" | MediaType =
      rawType === "movie" || rawType === "tv" ? rawType : "all";

    const parsedPage = Number(req.query.page ?? 1);
    const page =
      Number.isFinite(parsedPage) && parsedPage >= 1
        ? Math.min(500, Math.floor(parsedPage))
        : 1;

    if (!isTmdbConfigured()) {
      const localResult = filterLocalCatalog({
        type,
        query,
        sort: "newest",
        page,
      });
      res.json({
        ...localResult,
        tmdbConfigured: false,
      });
      return;
    }

    try {
      const result = await searchTmdbMedia({
        query,
        type,
        page,
      });
      const cached = upsertTmdbSummaries(result.items);
      const localGenres = getLocalGenres();
      const mergedGenres = Array.from(
        new Set([...result.genres, ...localGenres]),
      ).sort((a, b) => a.localeCompare(b));

      res.json({
        media: cached,
        page: result.page,
        totalPages: result.totalPages,
        totalResults: result.totalResults,
        genres: mergedGenres,
        tmdbConfigured: true,
      });
    } catch (err) {
      const status = err instanceof TmdbError ? err.status : 502;
      const message =
        err instanceof Error ? err.message : "Failed to search TMDB.";
      res.status(status).json({ error: message });
    }
  });

  app.get("/api/media", (_req: Request, res: Response) => {
    const rows = selectAllMediaStmt.all() as unknown as DbMediaRow[];
    res.json({ media: rows.map(serializeMedia) });
  });

  app.get(
    "/api/media/:mediaType/:tmdbId",
    async (req: Request, res: Response) => {
      const mediaType = parseMediaType(req.params.mediaType);
      if (!mediaType) {
        res.status(400).json({ error: "media_type must be 'movie' or 'tv'." });
        return;
      }

      const tmdbId = parseTmdbId(req.params.tmdbId);
      if (tmdbId === null) {
        res.status(400).json({ error: "Invalid tmdb_id." });
        return;
      }

      const existing = selectMediaByKeyStmt.get(tmdbId, mediaType) as
        | DbMediaRow
        | undefined;

      const shouldFetchTmdb =
        isTmdbConfigured() &&
        (!existing || (!existing.details_fetched && !existing.admin_edited));

      if (shouldFetchTmdb) {
        try {
          const details = await fetchTmdbMediaDetails(tmdbId, mediaType);
          const cached = upsertTmdbDetail(details);
          res.json({ media: cached });
          return;
        } catch (err) {
          if (existing) {
            res.json({ media: serializeMedia(existing) });
            return;
          }
          const status = err instanceof TmdbError ? err.status : 502;
          const message =
            err instanceof Error
              ? err.message
              : "Failed to load media details from TMDB.";
          res.status(status).json({ error: message });
          return;
        }
      }

      if (!existing) {
        res.status(404).json({ error: "Media not found." });
        return;
      }

      res.json({ media: serializeMedia(existing) });
    },
  );

  app.get("/api/media/:tmdbId", (req: Request, res: Response) => {
    const tmdbId = parseTmdbId(req.params.tmdbId);
    if (tmdbId === null) {
      res.status(400).json({ error: "Invalid tmdb_id." });
      return;
    }
    const row = selectMediaByIdFallbackStmt.get(tmdbId) as
      | DbMediaRow
      | undefined;
    if (!row) {
      res.status(404).json({ error: "Media not found." });
      return;
    }
    res.json({ media: serializeMedia(row) });
  });

  app.get("/api/entries", (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (session.role === "admin") {
      res
        .status(403)
        .json({ error: "Administrator accounts do not have watch entries." });
      return;
    }
    const rows = selectEntriesByUserStmt.all(
      session.user_id,
    ) as unknown as DbUserEntryRow[];
    res.json({ entries: rows.map(serializeEntry) });
  });

  app.put(
    "/api/entries/:mediaType/:tmdbId",
    async (req: Request, res: Response) => {
      const session = getAuthenticatedSession(req);
      if (!session) {
        res.status(401).json({ error: "Unauthorized" });
        return;
      }
      if (session.role === "admin") {
        res
          .status(403)
          .json({ error: "Administrator accounts do not have watch entries." });
        return;
      }

      const mediaType = parseMediaType(req.params.mediaType);
      if (!mediaType) {
        res.status(400).json({ error: "media_type must be 'movie' or 'tv'." });
        return;
      }

      const tmdbId = parseTmdbId(req.params.tmdbId);
      if (tmdbId === null) {
        res.status(400).json({ error: "Invalid tmdb_id." });
        return;
      }

      let mediaRow = selectMediaByKeyStmt.get(tmdbId, mediaType) as
        | DbMediaRow
        | undefined;

      if (!mediaRow && isTmdbConfigured()) {
        try {
          const details = await fetchTmdbMediaDetails(tmdbId, mediaType);
          upsertTmdbDetail(details);
          mediaRow = selectMediaByKeyStmt.get(tmdbId, mediaType) as
            | DbMediaRow
            | undefined;
        } catch {
          // Handled by 404 check below
        }
      }

      if (!mediaRow) {
        res.status(404).json({ error: "Media not found." });
        return;
      }

      const rawStatus = asString(req.body?.status);
      if (!VALID_ENTRY_STATUSES.has(rawStatus)) {
        res.status(400).json({
          error:
            "Status must be one of: Watching, Completed, Paused, Plan to Watch, Dropped.",
        });
        return;
      }

      let userRating: number | null = null;
      if (
        req.body?.user_rating !== undefined &&
        req.body?.user_rating !== null &&
        req.body?.user_rating !== ""
      ) {
        const parsedRating = Number(req.body.user_rating);
        if (
          !Number.isInteger(parsedRating) ||
          parsedRating < 1 ||
          parsedRating > 10
        ) {
          res
            .status(400)
            .json({ error: "user_rating must be an integer between 1 and 10." });
          return;
        }
        userRating = parsedRating;
      }

      const rawProgress = req.body?.progress;
      let progressStr = "0";
      if (typeof rawProgress === "number") {
        if (!Number.isFinite(rawProgress) || rawProgress < 0) {
          res.status(400).json({ error: "Invalid progress value." });
          return;
        }
        progressStr = String(Math.floor(rawProgress));
      } else if (typeof rawProgress === "string") {
        progressStr = rawProgress.trim().slice(0, 64) || "0";
      } else if (rawProgress !== undefined && rawProgress !== null) {
        res.status(400).json({ error: "Invalid progress value." });
        return;
      }

      const rawNotes = req.body?.notes;
      if (
        rawNotes !== undefined &&
        rawNotes !== null &&
        typeof rawNotes !== "string"
      ) {
        res.status(400).json({ error: "Notes must be a string." });
        return;
      }
      const notes = typeof rawNotes === "string" ? rawNotes.slice(0, 2000) : "";

      const existing = selectEntryByUserAndMediaStmt.get(
        session.user_id,
        tmdbId,
        mediaType,
      ) as DbUserEntryRow | undefined;

      let isFavorite = existing ? Boolean(existing.is_favorite) : false;
      if (req.body?.is_favorite !== undefined) {
        if (typeof req.body.is_favorite !== "boolean") {
          res.status(400).json({ error: "is_favorite must be a boolean." });
          return;
        }
        isFavorite = req.body.is_favorite;
      }

      const maxSeason =
        mediaRow.media_type === "tv"
          ? Math.max(1, mediaRow.number_of_seasons ?? 1)
          : 1;
      let currentSeason = existing ? Math.max(1, existing.current_season) : 1;
      if (
        req.body?.current_season !== undefined &&
        req.body?.current_season !== null
      ) {
        const parsedSeason = Number(req.body.current_season);
        if (
          !Number.isInteger(parsedSeason) ||
          parsedSeason < 1 ||
          parsedSeason > maxSeason
        ) {
          res.status(400).json({
            error: `current_season must be an integer between 1 and ${maxSeason}.`,
          });
          return;
        }
        currentSeason = parsedSeason;
      }
      currentSeason = Math.min(currentSeason, maxSeason);

      let rewatchCount = existing ? Math.max(0, existing.rewatch_count) : 0;
      if (
        req.body?.rewatch_count !== undefined &&
        req.body?.rewatch_count !== null
      ) {
        const parsedRewatch = Number(req.body.rewatch_count);
        if (
          !Number.isInteger(parsedRewatch) ||
          parsedRewatch < 0 ||
          parsedRewatch > 999
        ) {
          res.status(400).json({
            error: "rewatch_count must be an integer between 0 and 999.",
          });
          return;
        }
        rewatchCount = parsedRewatch;
      }

      let totalMediaEpisodes = mediaRow.number_of_episodes;
      if (mediaRow.media_type === "tv" && mediaRow.season_episode_counts) {
        try {
          const parsedCounts = JSON.parse(mediaRow.season_episode_counts);
          if (Array.isArray(parsedCounts) && parsedCounts.length > 0) {
            const validCounts = parsedCounts
              .map((n) => Math.floor(Number(n)))
              .filter((n) => Number.isInteger(n) && n >= 1);
            if (validCounts.length > 0) {
              totalMediaEpisodes = validCounts.reduce((sum, n) => sum + n, 0);
            }
          }
        } catch {
          // Fallback to mediaRow.number_of_episodes
        }
      }

      let effectiveStatus = rawStatus;
      if (
        mediaRow.media_type === "tv" &&
        totalMediaEpisodes !== null &&
        totalMediaEpisodes > 0
      ) {
        if (rawStatus === "Completed") {
          progressStr = String(totalMediaEpisodes);
          currentSeason = maxSeason;
        } else if (
          /^\d+$/.test(progressStr) &&
          Number(progressStr) >= totalMediaEpisodes
        ) {
          effectiveStatus = "Completed";
        }
      }

      const entryId = existing?.id ?? crypto.randomUUID();
      const updatedAt = new Date().toISOString();

      upsertEntryStmt.run(
        entryId,
        session.user_id,
        tmdbId,
        mediaType,
        effectiveStatus,
        userRating,
        progressStr,
        currentSeason,
        rewatchCount,
        notes,
        isFavorite ? 1 : 0,
        updatedAt,
      );

      if (!existing) {
        const parts = [`Added ${mediaRow.title} to ${effectiveStatus}`];
        if (isFavorite) parts.push("Favorited");
        maybeRecordActivity(session.user_id, {
          tmdbId,
          mediaTitle: mediaRow.title,
          mediaType: mediaRow.media_type,
          action: "added",
          summary: parts.join(" · "),
        });
      } else {
        const changes: string[] = [];
        if (existing.status !== effectiveStatus) {
          changes.push(`Status: ${effectiveStatus}`);
        }
        if (
          mediaRow.media_type === "tv" &&
          existing.current_season !== currentSeason
        ) {
          changes.push(`Season ${currentSeason}`);
        }
        if (existing.progress !== progressStr) {
          changes.push(
            mediaRow.media_type === "tv"
              ? `Episode ${progressStr}`
              : `Watched: ${progressStr}`,
          );
        }
        if (existing.user_rating !== userRating) {
          changes.push(
            userRating !== null ? `Rated ${userRating}/10` : "Cleared rating",
          );
        }
        if (existing.rewatch_count !== rewatchCount) {
          changes.push(`Rewatches: ${rewatchCount}`);
        }
        if (Boolean(existing.is_favorite) !== isFavorite) {
          changes.push(isFavorite ? "Favorited" : "Unfavorited");
        }
        if (existing.notes !== notes) {
          changes.push("Updated notes");
        }
        if (changes.length > 0) {
          maybeRecordActivity(session.user_id, {
            tmdbId,
            mediaTitle: mediaRow.title,
            mediaType: mediaRow.media_type,
            action: "updated",
            summary: `${mediaRow.title} · ${changes.join(" · ")}`,
          });
        }
      }

      const saved = selectEntryByUserAndMediaStmt.get(
        session.user_id,
        tmdbId,
        mediaType,
      ) as unknown as DbUserEntryRow;
      res.json({ entry: serializeEntry(saved) });
    },
  );

  app.delete("/api/entries/:mediaType/:tmdbId", (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (session.role === "admin") {
      res
        .status(403)
        .json({ error: "Administrator accounts do not have watch entries." });
      return;
    }

    const mediaType = parseMediaType(req.params.mediaType);
    if (!mediaType) {
      res.status(400).json({ error: "media_type must be 'movie' or 'tv'." });
      return;
    }

    const tmdbId = parseTmdbId(req.params.tmdbId);
    if (tmdbId === null) {
      res.status(400).json({ error: "Invalid tmdb_id." });
      return;
    }

    const existing = selectEntryByUserAndMediaStmt.get(
      session.user_id,
      tmdbId,
      mediaType,
    ) as DbUserEntryRow | undefined;
    const mediaRow = selectMediaByKeyStmt.get(tmdbId, mediaType) as
      | DbMediaRow
      | undefined;

    deleteEntryStmt.run(session.user_id, tmdbId, mediaType);

    if (existing) {
      maybeRecordActivity(session.user_id, {
        tmdbId,
        mediaTitle: mediaRow?.title ?? "",
        mediaType,
        action: "removed",
        summary: `Removed ${mediaRow?.title ?? `#${tmdbId}`} from list`,
      });
    }

    res.json({ ok: true });
  });

  app.get("/api/activity", (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (session.role === "admin") {
      res
        .status(403)
        .json({ error: "Administrator accounts do not have activity logs." });
      return;
    }

    const rows = selectActivitiesByUserStmt.all(
      session.user_id,
    ) as unknown as DbActivityRow[];
    res.json({ activities: rows.map(serializeActivity) });
  });

  app.delete("/api/activity/:id", (req: Request, res: Response) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (session.role === "admin") {
      res
        .status(403)
        .json({ error: "Administrator accounts do not have activity logs." });
      return;
    }

    const activityId = asString(req.params.id).trim();
    if (!activityId) {
      res.status(400).json({ error: "Invalid activity ID." });
      return;
    }

    const result = deleteActivityByIdStmt.run(activityId, session.user_id);
    if (result.changes === 0) {
      res.status(404).json({ error: "Activity item not found." });
      return;
    }
    res.json({ ok: true });
  });

  app.get("/api/admin/stats", (req: Request, res: Response) => {
    const session = requireAdminSession(req, res);
    if (!session) return;

    const userRow = countStandardUsersStmt.get() as { count: number };
    const mediaRow = countMediaStatsStmt.get() as {
      total: number;
      movies: number | null;
      tv_shows: number | null;
    };

    res.json({
      stats: {
        totalUsers: Number(userRow?.count ?? 0),
        totalMediaEntries: Number(mediaRow?.total ?? 0),
        totalMovies: Number(mediaRow?.movies ?? 0),
        totalTvShows: Number(mediaRow?.tv_shows ?? 0),
      },
    });
  });

  app.get("/api/admin/users", (req: Request, res: Response) => {
    const session = requireAdminSession(req, res);
    if (!session) return;

    const rows = selectAdminUsersStmt.all() as unknown as AdminUserStatsRow[];

    res.json({
      users: rows.map((row) => ({
        id: row.id,
        username: row.username,
        role: row.role,
        created_at: row.created_at,
        entry_count: Number(row.entry_count ?? 0),
      })),
    });
  });

  app.get("/api/admin/export", (req: Request, res: Response) => {
    const session = requireAdminSession(req, res);
    if (!session) return;

    const userRows = selectAdminExportUsersStmt.all() as unknown as Array<
      AdminUserStatsRow & { activity_logging_enabled: number }
    >;
    const mediaRows = selectAllMediaStmt.all() as unknown as DbMediaRow[];

    res.setHeader("Cache-Control", "no-store");
    res.json({
      exported_at: new Date().toISOString(),
      export_type: "system_backup",
      exported_by: {
        id: session.user_id,
        username: session.username,
        role: session.role,
      },
      users: userRows.map((row) => ({
        id: row.id,
        username: row.username,
        role: row.role,
        activity_logging_enabled: Boolean(row.activity_logging_enabled),
        created_at: row.created_at,
        entry_count: Number(row.entry_count ?? 0),
      })),
      media_catalog: mediaRows.map(serializeMedia),
    });
  });

  app.delete("/api/admin/users/:id", (req: Request, res: Response) => {
    const session = requireAdminSession(req, res);
    if (!session) return;

    const targetId = asString(req.params.id).trim();
    if (!targetId) {
      res.status(400).json({ error: "Invalid user ID." });
      return;
    }

    const target = selectUserByIdStmt.get(targetId) as DbUserRow | undefined;
    if (!target) {
      res.status(404).json({ error: "User not found." });
      return;
    }
    if (target.role === "admin" || target.id === session.user_id) {
      res
        .status(403)
        .json({ error: "Administrator accounts cannot be deleted." });
      return;
    }

    runInTransaction(() => {
      deleteActivitiesByUserStmt.run(targetId);
      deleteEntriesByUserStmt.run(targetId);
      deleteSessionsByUserStmt.run(targetId);
      deleteUserByIdStmt.run(targetId);
    });

    res.json({ ok: true });
  });

  app.put(
    "/api/admin/media/:mediaType/:tmdbId",
    (req: Request, res: Response) => {
      const session = requireAdminSession(req, res);
      if (!session) return;

      const mediaType = parseMediaType(req.params.mediaType);
      if (!mediaType) {
        res.status(400).json({ error: "media_type must be 'movie' or 'tv'." });
        return;
      }

      const tmdbId = parseTmdbId(req.params.tmdbId);
      if (tmdbId === null) {
        res.status(400).json({ error: "Invalid tmdb_id." });
        return;
      }

      const existing = selectMediaByKeyStmt.get(tmdbId, mediaType) as
        | DbMediaRow
        | undefined;
      if (!existing) {
        res.status(404).json({ error: "Media entry not found." });
        return;
      }

      const title = asString(req.body?.title).trim().slice(0, 200);
      if (!title) {
        res.status(400).json({ error: "Title is required." });
        return;
      }

      const bodyMediaType = req.body?.media_type;
      if (
        bodyMediaType !== undefined &&
        bodyMediaType !== mediaType
      ) {
        res.status(400).json({
          error: "media_type cannot be changed for an existing TMDB entry.",
        });
        return;
      }

      const overview = asString(req.body?.overview).trim().slice(0, 4000);
      const posterPath = asString(req.body?.poster_path).trim().slice(0, 500);
      const backdropPath = asString(req.body?.backdrop_path).trim().slice(0, 500);

      const releaseDate = asString(req.body?.release_date).trim();
      if (releaseDate !== "" && !/^\d{4}-\d{2}-\d{2}$/.test(releaseDate)) {
        res
          .status(400)
          .json({ error: "release_date must use YYYY-MM-DD format." });
        return;
      }

      const rawGenres = req.body?.genres;
      if (!Array.isArray(rawGenres)) {
        res.status(400).json({ error: "genres must be an array of strings." });
        return;
      }
      const genres: string[] = [];
      const seenGenres = new Set<string>();
      for (const g of rawGenres) {
        if (typeof g !== "string") {
          res.status(400).json({ error: "Each genre must be a string." });
          return;
        }
        const trimmed = g.trim().slice(0, 40);
        if (!trimmed) continue;
        const lower = trimmed.toLowerCase();
        if (!seenGenres.has(lower)) {
          seenGenres.add(lower);
          genres.push(trimmed);
        }
        if (genres.length >= 10) break;
      }

      const voteAverageRaw = Number(req.body?.vote_average);
      if (
        !Number.isFinite(voteAverageRaw) ||
        voteAverageRaw < 0 ||
        voteAverageRaw > 10
      ) {
        res
          .status(400)
          .json({ error: "vote_average must be between 0 and 10." });
        return;
      }
      const voteAverage = Math.round(voteAverageRaw * 10) / 10;

      let runtime: number | null = null;
      let numberOfSeasons: number | null = null;
      let numberOfEpisodes: number | null = null;
      let seasonEpisodeCountsJson = "[]";

      if (mediaType === "movie") {
        if (
          req.body?.runtime !== undefined &&
          req.body?.runtime !== null &&
          req.body?.runtime !== ""
        ) {
          const parsedRuntime = Number(req.body.runtime);
          if (
            !Number.isInteger(parsedRuntime) ||
            parsedRuntime < 1 ||
            parsedRuntime > 1000
          ) {
            res
              .status(400)
              .json({ error: "runtime must be an integer between 1 and 1000." });
            return;
          }
          runtime = parsedRuntime;
        }
      } else {
        const parsedSeasons = Number(req.body?.number_of_seasons);
        if (
          !Number.isInteger(parsedSeasons) ||
          parsedSeasons < 1 ||
          parsedSeasons > 200
        ) {
          res.status(400).json({
            error: "number_of_seasons must be an integer between 1 and 200.",
          });
          return;
        }

        const cleanedSeasonCounts: number[] = [];
        if (
          req.body?.season_episode_counts !== undefined &&
          req.body?.season_episode_counts !== null
        ) {
          if (!Array.isArray(req.body.season_episode_counts)) {
            res.status(400).json({
              error: "season_episode_counts must be an array of integers.",
            });
            return;
          }
          if (req.body.season_episode_counts.length !== parsedSeasons) {
            res.status(400).json({
              error: `season_episode_counts must have ${parsedSeasons} entries.`,
            });
            return;
          }
          for (const count of req.body.season_episode_counts) {
            const parsedCount = Number(count);
            if (
              !Number.isInteger(parsedCount) ||
              parsedCount < 1 ||
              parsedCount > 2000
            ) {
              res.status(400).json({
                error:
                  "Each season episode count must be an integer between 1 and 2000.",
              });
              return;
            }
            cleanedSeasonCounts.push(parsedCount);
          }
          numberOfSeasons = parsedSeasons;
          numberOfEpisodes = cleanedSeasonCounts.reduce((sum, n) => sum + n, 0);
          seasonEpisodeCountsJson = JSON.stringify(cleanedSeasonCounts);
        } else {
          const parsedEpisodes = Number(req.body?.number_of_episodes);
          if (
            !Number.isInteger(parsedEpisodes) ||
            parsedEpisodes < 1 ||
            parsedEpisodes > 10000
          ) {
            res.status(400).json({
              error: "number_of_episodes must be an integer between 1 and 10000.",
            });
            return;
          }
          numberOfSeasons = parsedSeasons;
          numberOfEpisodes = parsedEpisodes;
          seasonEpisodeCountsJson = "[]";
        }
      }

      let castJson = existing.cast_members || "[]";
      if (req.body?.cast !== undefined) {
        if (!Array.isArray(req.body.cast)) {
          res.status(400).json({ error: "cast must be an array." });
          return;
        }
        const cleanedCast: CastMember[] = [];
        for (const member of req.body.cast) {
          if (!member || typeof member !== "object") {
            res.status(400).json({ error: "Invalid cast entry." });
            return;
          }
          const name = asString((member as { name?: unknown }).name)
            .trim()
            .slice(0, 120);
          const character = asString(
            (member as { character?: unknown }).character,
          )
            .trim()
            .slice(0, 120);
          const role = asString((member as { role?: unknown }).role)
            .trim()
            .slice(0, 60);
          const profilePath = asString(
            (member as { profile_path?: unknown }).profile_path,
          )
            .trim()
            .slice(0, 500);
          if (!name || !character) continue;
          cleanedCast.push({
            name,
            character,
            ...(role ? { role } : {}),
            ...(profilePath ? { profile_path: profilePath } : {}),
          });
          if (cleanedCast.length >= 30) break;
        }
        castJson = JSON.stringify(cleanedCast);
      }

      const now = new Date().toISOString();
      updateMediaStmt.run(
        title,
        overview,
        posterPath,
        backdropPath,
        releaseDate,
        JSON.stringify(genres),
        voteAverage,
        runtime,
        numberOfSeasons,
        numberOfEpisodes,
        seasonEpisodeCountsJson,
        castJson,
        now,
        tmdbId,
        mediaType,
      );

      const updated = selectMediaByKeyStmt.get(
        tmdbId,
        mediaType,
      ) as unknown as DbMediaRow;
      res.json({ media: serializeMedia(updated) });
    },
  );

  const distDir = path.resolve(process.cwd(), "dist");
  const isProduction = process.env.NODE_ENV === "production";

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get("/{*path}", (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Server listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});

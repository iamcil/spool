import { useCallback, useEffect, useState } from "react";
import {
  deleteActivityLog,
  deleteUserEntry,
  fetchActivityLogs,
  fetchAdminStats,
  fetchMediaCatalog,
  fetchMediaDetail,
  fetchUserEntries,
  updateAdminMedia,
  upsertUserEntry,
} from "../lib/api";
import type { AuthSession, AuthUser } from "../lib/auth";
import {
  getMediaKey,
  getTotalUnits,
  parseNumericProgress,
} from "../lib/mediaHelpers";
import type { ThemeMode } from "../lib/theme";
import type {
  ActivityLogItem,
  AdminStats,
  AppSection,
  Media,
  MediaType,
  UpdateMediaPayload,
  UpsertEntryPayload,
  UserEntry,
} from "../types/media";
import { AdminEntriesPage } from "./AdminEntriesPage";
import { AdminHomePage } from "./AdminHomePage";
import { AdminUsersPage } from "./AdminUsersPage";
import { BrowsePage } from "./BrowsePage";
import { HomePage } from "./HomePage";
import { KeyboardShortcutsPage } from "./KeyboardShortcutsPage";
import { MediaDetailPage } from "./MediaDetailPage";
import { ProfilePage } from "./ProfilePage";
import { SettingsPage } from "./SettingsPage";
import type { ContextNavActions } from "./ContextMenu";
import { Sidebar } from "./Sidebar";
import { TitleBar } from "./TitleBar";
import { TopBar } from "./TopBar";

interface AppShellProps {
  session: AuthSession;
  theme: ThemeMode;
  zoomLevel: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onToggleTheme: () => void;
  onUpdateUser: (user: AuthUser) => void;
  onAccountDeleted: () => void;
  onRegisterNavActions?: (actions: ContextNavActions | null) => void;
  onLogOut: () => void;
}

interface SelectedMediaRef {
  tmdbId: number;
  mediaType: MediaType;
}

interface NavLocation {
  section: AppSection;
  selectedMedia: SelectedMediaRef | null;
}

interface NavHistoryState {
  stack: NavLocation[];
  index: number;
}

const INITIAL_NAV_STATE: NavHistoryState = {
  stack: [{ section: "home", selectedMedia: null }],
  index: 0,
};

function isSameNavLocation(a: NavLocation, b: NavLocation): boolean {
  if (a.section !== b.section) return false;
  if (a.selectedMedia === null && b.selectedMedia === null) return true;
  if (a.selectedMedia === null || b.selectedMedia === null) return false;
  return (
    a.selectedMedia.tmdbId === b.selectedMedia.tmdbId &&
    a.selectedMedia.mediaType === b.selectedMedia.mediaType
  );
}

function indexEntriesByMediaKey(
  entries: UserEntry[],
): Record<string, UserEntry> {
  const mapped: Record<string, UserEntry> = {};
  for (const entry of entries) {
    mapped[getMediaKey(entry.tmdb_id, entry.media_type)] = entry;
  }
  return mapped;
}

function mergeCatalogLists(existing: Media[], incoming: Media[]): Media[] {
  if (incoming.length === 0) return existing;
  const map = new Map<string, Media>();
  for (const item of existing) {
    map.set(getMediaKey(item.tmdb_id, item.media_type), item);
  }
  for (const nextItem of incoming) {
    const key = getMediaKey(nextItem.tmdb_id, nextItem.media_type);
    const prev = map.get(key);
    if (!prev || nextItem.details_fetched || !prev.details_fetched) {
      map.set(key, nextItem);
    }
  }
  return Array.from(map.values());
}

export function AppShell({
  session,
  theme,
  zoomLevel,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onToggleTheme,
  onUpdateUser,
  onAccountDeleted,
  onRegisterNavActions,
  onLogOut,
}: AppShellProps) {
  const isAdmin = session.user.role === "admin";
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [navHistory, setNavHistory] =
    useState<NavHistoryState>(INITIAL_NAV_STATE);
  const [mediaCatalog, setMediaCatalog] = useState<Media[]>([]);
  const [entriesByMediaKey, setEntriesByMediaKey] = useState<
    Record<string, UserEntry>
  >({});
  const [activities, setActivities] = useState<ActivityLogItem[]>([]);
  const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadingDetailKey, setLoadingDetailKey] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);

  const currentLocation =
    navHistory.stack[navHistory.index] ?? INITIAL_NAV_STATE.stack[0];
  const activeSection = currentLocation.section;
  const selectedMedia = currentLocation.selectedMedia;
  const canGoBack = navHistory.index > 0;
  const canGoForward = navHistory.index < navHistory.stack.length - 1;

  const mergeCatalogItems = useCallback((incoming: Media[]) => {
    setMediaCatalog((prev) => mergeCatalogLists(prev, incoming));
  }, []);

  const refreshAdminStats = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const stats = await fetchAdminStats();
      setAdminStats(stats);
    } catch {
      // Errors are surfaced on primary load
    }
  }, [isAdmin]);

  const refreshActivities = useCallback(async () => {
    if (isAdmin) return;
    try {
      const nextActivities = await fetchActivityLogs();
      setActivities(nextActivities);
    } catch {
      // Non-fatal background refresh
    }
  }, [isAdmin]);

  const fetchDashboardState = useCallback(
    async (isCancelled?: () => boolean) => {
      setLoading(true);
      setLoadError(null);
      try {
        if (isAdmin) {
          const [media, stats] = await Promise.all([
            fetchMediaCatalog(),
            fetchAdminStats(),
          ]);
          if (isCancelled?.()) return;
          setMediaCatalog((prev) => mergeCatalogLists(prev, media));
          setAdminStats(stats);
          setEntriesByMediaKey({});
          setActivities([]);
        } else {
          const [media, entries, activityList] = await Promise.all([
            fetchMediaCatalog(),
            fetchUserEntries(),
            fetchActivityLogs(),
          ]);
          if (isCancelled?.()) return;
          setMediaCatalog((prev) => mergeCatalogLists(prev, media));
          setEntriesByMediaKey(indexEntriesByMediaKey(entries));
          setActivities(activityList);
          setAdminStats(null);
        }
      } catch (err) {
        if (isCancelled?.()) return;
        setLoadError(
          err instanceof Error ? err.message : "Failed to load data.",
        );
      } finally {
        if (!isCancelled?.()) {
          setLoading(false);
        }
      }
    },
    [isAdmin],
  );

  const loadData = useCallback(() => {
    void fetchDashboardState();
  }, [fetchDashboardState]);

  useEffect(() => {
    setNavHistory(INITIAL_NAV_STATE);
    setDetailError(null);
    let cancelled = false;
    void fetchDashboardState(() => cancelled);
    return () => {
      cancelled = true;
    };
  }, [session.user.id, fetchDashboardState]);

  const navigateTo = useCallback(
    (next: NavLocation) => {
      setDetailError(null);
      setNavHistory((prev) => {
        const current = prev.stack[prev.index];
        if (current && isSameNavLocation(current, next)) {
          return prev;
        }
        const nextStack = [...prev.stack.slice(0, prev.index + 1), next];
        return {
          stack: nextStack,
          index: nextStack.length - 1,
        };
      });
      if (isAdmin && next.section === "home" && next.selectedMedia === null) {
        void refreshAdminStats();
      }
    },
    [isAdmin, refreshAdminStats],
  );

  const handleGoBack = useCallback(() => {
    setDetailError(null);
    setNavHistory((prev) => {
      if (prev.index <= 0) return prev;
      return {
        ...prev,
        index: prev.index - 1,
      };
    });
  }, []);

  const handleGoForward = useCallback(() => {
    setDetailError(null);
    setNavHistory((prev) => {
      if (prev.index >= prev.stack.length - 1) return prev;
      return {
        ...prev,
        index: prev.index + 1,
      };
    });
  }, []);

  useEffect(() => {
    if (!onRegisterNavActions) return;
    onRegisterNavActions({
      canGoBack,
      canGoForward,
      onGoBack: handleGoBack,
      onGoForward: handleGoForward,
    });
    return () => {
      onRegisterNavActions(null);
    };
  }, [
    canGoBack,
    canGoForward,
    handleGoBack,
    handleGoForward,
    onRegisterNavActions,
  ]);

  const handleSelectSection = useCallback(
    (section: AppSection) => {
      navigateTo({ section, selectedMedia: null });
    },
    [navigateTo],
  );

  const handleDetailBack = useCallback(() => {
    if (canGoBack) {
      handleGoBack();
    } else {
      navigateTo({ section: activeSection, selectedMedia: null });
    }
  }, [activeSection, canGoBack, handleGoBack, navigateTo]);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          handleGoBack();
          return;
        }
        if (e.key === "ArrowRight") {
          e.preventDefault();
          handleGoForward();
          return;
        }
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const isTextInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        if (
          document.querySelector('[role="dialog"]') ||
          document.querySelector('[role="listbox"]') ||
          document.querySelector('[role="menu"]')
        ) {
          return;
        }
        if (mobileSidebarOpen) {
          setMobileSidebarOpen(false);
          return;
        }
        if (selectedMedia !== null) {
          e.preventDefault();
          handleDetailBack();
        }
        return;
      }

      if (isTextInput || document.querySelector('[role="dialog"]')) return;

      if (e.key === "1") {
        e.preventDefault();
        handleSelectSection("home");
      } else if (e.key === "2") {
        e.preventDefault();
        handleSelectSection("browse");
      } else if (e.key === "3") {
        e.preventDefault();
        handleSelectSection(isAdmin ? "users" : "profile");
      } else if (e.key === "4" && isAdmin) {
        e.preventDefault();
        handleSelectSection("entries");
      } else if (e.key === "?") {
        e.preventDefault();
        handleSelectSection("shortcuts");
      } else if (e.key === ",") {
        e.preventDefault();
        handleSelectSection("settings");
      } else if (e.key === "d" || e.key === "D") {
        e.preventDefault();
        onToggleTheme();
      } else if (e.key === "/") {
        e.preventDefault();
        const existingSearch = document.querySelector<HTMLInputElement>(
          'input[data-search-input="true"]',
        );
        if (existingSearch && selectedMedia === null) {
          existingSearch.focus();
          existingSearch.select();
          return;
        }
        handleSelectSection("browse");
        requestAnimationFrame(() => {
          const searchEl = document.querySelector<HTMLInputElement>(
            'input[data-search-input="true"]',
          );
          if (searchEl) {
            searchEl.focus();
            searchEl.select();
          }
        });
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    handleDetailBack,
    handleGoBack,
    handleGoForward,
    handleSelectSection,
    isAdmin,
    mobileSidebarOpen,
    onToggleTheme,
    selectedMedia,
  ]);

  const selectedItem =
    selectedMedia !== null
      ? mediaCatalog.find(
          (item) =>
            item.tmdb_id === selectedMedia.tmdbId &&
            item.media_type === selectedMedia.mediaType,
        ) ?? null
      : null;

  useEffect(() => {
    if (!selectedMedia || !selectedItem || selectedItem.details_fetched) {
      return;
    }
    const key = getMediaKey(selectedMedia.tmdbId, selectedMedia.mediaType);
    let cancelled = false;
    setLoadingDetailKey(key);
    setDetailError(null);

    void fetchMediaDetail(selectedMedia.tmdbId, selectedMedia.mediaType)
      .then((fullItem) => {
        if (!cancelled) {
          mergeCatalogItems([fullItem]);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setDetailError(
            err instanceof Error
              ? err.message
              : "Failed to load full media details.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDetailKey((prev) => (prev === key ? null : prev));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedMedia, selectedItem?.details_fetched, mergeCatalogItems]);

  function handleOpenDetail(item: Media) {
    mergeCatalogItems([item]);
    navigateTo({
      section: activeSection,
      selectedMedia: { tmdbId: item.tmdb_id, mediaType: item.media_type },
    });
  }

  async function handleSaveEntry(
    tmdbId: number,
    mediaType: MediaType,
    payload: UpsertEntryPayload,
  ) {
    if (isAdmin) return;
    const saved = await upsertUserEntry(tmdbId, mediaType, payload);
    const key = getMediaKey(tmdbId, mediaType);
    setEntriesByMediaKey((prev) => ({
      ...prev,
      [key]: saved,
    }));
    void refreshActivities();
  }

  async function handleDeleteEntry(tmdbId: number, mediaType: MediaType) {
    if (isAdmin) return;
    await deleteUserEntry(tmdbId, mediaType);
    const key = getMediaKey(tmdbId, mediaType);
    setEntriesByMediaKey((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    void refreshActivities();
  }

  async function handleDeleteActivity(activityId: string) {
    if (isAdmin) return;
    await deleteActivityLog(activityId);
    setActivities((prev) => prev.filter((a) => a.id !== activityId));
  }

  async function handleToggleTrack(tmdbId: number, mediaType: MediaType) {
    if (isAdmin) return;
    const key = getMediaKey(tmdbId, mediaType);
    if (entriesByMediaKey[key]) {
      await handleDeleteEntry(tmdbId, mediaType);
    } else {
      await handleSaveEntry(tmdbId, mediaType, {
        status: "Watching",
        user_rating: null,
        progress: 0,
        current_season: 1,
        rewatch_count: 0,
        notes: "",
        is_favorite: false,
      });
    }
  }

  async function handleToggleFavorite(tmdbId: number, mediaType: MediaType) {
    if (isAdmin) return;
    const key = getMediaKey(tmdbId, mediaType);
    const existing = entriesByMediaKey[key];
    await handleSaveEntry(tmdbId, mediaType, {
      status: existing?.status ?? "Watching",
      user_rating: existing?.user_rating ?? null,
      progress: existing?.progress ?? 0,
      current_season: existing?.current_season ?? 1,
      rewatch_count: existing?.rewatch_count ?? 0,
      notes: existing?.notes ?? "",
      is_favorite: !(existing?.is_favorite ?? false),
    });
  }

  async function handleSetProgress(
    tmdbId: number,
    mediaType: MediaType,
    progress: string | number,
    currentSeason?: number,
  ) {
    if (isAdmin) return;
    const key = getMediaKey(tmdbId, mediaType);
    const item = mediaCatalog.find(
      (entry) => entry.tmdb_id === tmdbId && entry.media_type === mediaType,
    );
    const existing = entriesByMediaKey[key];
    const numeric = parseNumericProgress(progress);
    const total = item ? getTotalUnits(item) : null;
    const autoCompleted =
      item?.media_type === "tv" &&
      total !== null &&
      numeric !== null &&
      numeric >= total;

    await handleSaveEntry(tmdbId, mediaType, {
      status: autoCompleted ? "Completed" : (existing?.status ?? "Watching"),
      user_rating: existing?.user_rating ?? null,
      progress,
      current_season: currentSeason ?? existing?.current_season ?? 1,
      rewatch_count: existing?.rewatch_count ?? 0,
      notes: existing?.notes ?? "",
      is_favorite: existing?.is_favorite ?? false,
    });
  }

  async function handleIncrementProgress(tmdbId: number, mediaType: MediaType) {
    if (isAdmin) return;
    const key = getMediaKey(tmdbId, mediaType);
    const item = mediaCatalog.find(
      (entry) => entry.tmdb_id === tmdbId && entry.media_type === mediaType,
    );
    if (!item) return;
    const existing = entriesByMediaKey[key];
    const total = getTotalUnits(item);
    const current = parseNumericProgress(existing?.progress) ?? 0;
    const next = Math.min(total, current + 1);
    await handleSetProgress(tmdbId, mediaType, next);
  }

  async function handleDecrementProgress(tmdbId: number, mediaType: MediaType) {
    if (isAdmin) return;
    const key = getMediaKey(tmdbId, mediaType);
    const existing = entriesByMediaKey[key];
    const current = parseNumericProgress(existing?.progress) ?? 0;
    const next = Math.max(0, current - 1);
    await handleSetProgress(tmdbId, mediaType, next);
  }

  async function handleUpdateAdminMedia(
    tmdbId: number,
    mediaType: MediaType,
    payload: UpdateMediaPayload,
  ) {
    const updated = await updateAdminMedia(tmdbId, mediaType, payload);
    setMediaCatalog((prev) =>
      prev.map((item) =>
        item.tmdb_id === tmdbId && item.media_type === mediaType
          ? updated
          : item,
      ),
    );
    void refreshAdminStats();
  }

  function handleUserUpdated(nextUser: AuthUser) {
    onUpdateUser(nextUser);
    if (!isAdmin) {
      void refreshActivities();
    }
  }

  const selectedItemKey = selectedItem
    ? getMediaKey(selectedItem.tmdb_id, selectedItem.media_type)
    : null;

  return (
    <div className="h-full w-full overflow-hidden flex flex-col bg-canvas text-ink">
      <TitleBar />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <Sidebar
          role={session.user.role}
          activeSection={activeSection}
          onSelectSection={handleSelectSection}
          browseCount={mediaCatalog.length}
          onLogOut={onLogOut}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
        />

        <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-canvas">
          <TopBar
            onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
            canGoBack={canGoBack}
            canGoForward={canGoForward}
            onGoBack={handleGoBack}
            onGoForward={handleGoForward}
          />

          <main
            className={`flex-1 min-h-0 overflow-y-auto bg-canvas ${
              selectedItem
                ? ""
                : "p-[var(--space-page-x)] sm:p-[var(--space-page-x-lg)]"
            }`}
          >
            {selectedItem ? (
              <MediaDetailPage
                item={selectedItem}
                entry={
                  isAdmin || !selectedItemKey
                    ? undefined
                    : entriesByMediaKey[selectedItemKey]
                }
                readOnly={isAdmin}
                loadingDetails={loadingDetailKey === selectedItemKey}
                detailError={detailError}
                onBack={handleDetailBack}
                onSaveEntry={handleSaveEntry}
                onDeleteEntry={handleDeleteEntry}
                onSetProgress={handleSetProgress}
                onToggleFavorite={handleToggleFavorite}
              />
            ) : activeSection === "shortcuts" ? (
              <KeyboardShortcutsPage role={session.user.role} />
            ) : activeSection === "settings" ? (
              <SettingsPage
                user={session.user}
                theme={theme}
                zoomLevel={zoomLevel}
                onZoomIn={onZoomIn}
                onZoomOut={onZoomOut}
                onResetZoom={onResetZoom}
                onToggleTheme={onToggleTheme}
                onUpdateUser={handleUserUpdated}
                onAccountDeleted={onAccountDeleted}
              />
            ) : isAdmin ? (
              activeSection === "browse" ? (
                <BrowsePage
                  items={mediaCatalog}
                  loading={loading}
                  error={loadError}
                  onRetry={loadData}
                  onOpenDetail={handleOpenDetail}
                  onItemsLoaded={mergeCatalogItems}
                />
              ) : activeSection === "users" ? (
                <AdminUsersPage
                  onUsersChanged={() => {
                    void refreshAdminStats();
                  }}
                />
              ) : activeSection === "entries" ? (
                <AdminEntriesPage
                  items={mediaCatalog}
                  loading={loading}
                  error={loadError}
                  onRetry={loadData}
                  onUpdateMedia={handleUpdateAdminMedia}
                />
              ) : (
                <AdminHomePage
                  stats={adminStats}
                  loading={loading}
                  error={loadError}
                  onRetry={loadData}
                  onNavigateUsers={() => handleSelectSection("users")}
                  onNavigateEntries={() => handleSelectSection("entries")}
                />
              )
            ) : activeSection === "home" ? (
              <HomePage
                items={mediaCatalog}
                entriesByMediaKey={entriesByMediaKey}
                activities={activities}
                activityLoggingEnabled={
                  session.user.activity_logging_enabled !== false
                }
                loading={loading}
                error={loadError}
                onRetry={loadData}
                onOpenDetail={handleOpenDetail}
                onToggleTrack={handleToggleTrack}
                onIncrementProgress={handleIncrementProgress}
                onDecrementProgress={handleDecrementProgress}
                onDeleteActivity={handleDeleteActivity}
                onNavigateBrowse={() => handleSelectSection("browse")}
              />
            ) : activeSection === "browse" ? (
              <BrowsePage
                items={mediaCatalog}
                loading={loading}
                error={loadError}
                onRetry={loadData}
                onOpenDetail={handleOpenDetail}
                onItemsLoaded={mergeCatalogItems}
              />
            ) : (
              <ProfilePage
                user={session.user}
                items={mediaCatalog}
                entriesByMediaKey={entriesByMediaKey}
                onOpenDetail={handleOpenDetail}
                onSaveEntry={handleSaveEntry}
                onDeleteEntry={handleDeleteEntry}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

import { useEffect, useState, type FormEvent } from "react";
import {
  Activity,
  Check,
  Download,
  Eye,
  EyeOff,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
} from "lucide-react";
import {
  deleteOwnAccount,
  exportAdminSystemData,
  exportUserData,
  updateAccountPassword,
  updateAccountPreferences,
  updateAccountUsername,
} from "../lib/api";
import type { AuthUser } from "../lib/auth";
import { MAX_ZOOM, MIN_ZOOM } from "../lib/constants";
import type { ThemeMode } from "../lib/theme";
import { Button, IconButton } from "./ui";

interface SettingsPageProps {
  user: AuthUser;
  theme: ThemeMode;
  zoomLevel: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetZoom: () => void;
  onToggleTheme: () => void;
  onUpdateUser: (user: AuthUser) => void;
  onAccountDeleted: () => void;
}

export function SettingsPage({
  user,
  theme,
  zoomLevel,
  onZoomIn,
  onZoomOut,
  onResetZoom,
  onToggleTheme,
  onUpdateUser,
  onAccountDeleted,
}: SettingsPageProps) {
  const isAdmin = user.role === "admin";
  const isDark = theme === "dark";

  const [usernameInput, setUsernameInput] = useState(user.username);
  const [savingUsername, setSavingUsername] = useState(false);
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [usernameSaved, setUsernameSaved] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSaved, setPasswordSaved] = useState(false);

  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const [savingActivityPref, setSavingActivityPref] = useState(false);
  const [activityPrefError, setActivityPrefError] = useState<string | null>(
    null,
  );
  const activityLoggingEnabled = user.activity_logging_enabled !== false;

  const [exportingData, setExportingData] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState(false);

  useEffect(() => {
    setUsernameInput(user.username);
  }, [user.username]);

  async function handleUsernameSubmit(e: FormEvent) {
    e.preventDefault();
    if (isAdmin || savingUsername) return;
    setSavingUsername(true);
    setUsernameError(null);
    setUsernameSaved(false);
    try {
      const updated = await updateAccountUsername(usernameInput);
      onUpdateUser(updated);
      setUsernameSaved(true);
    } catch (err) {
      setUsernameError(
        err instanceof Error ? err.message : "Failed to update username.",
      );
    } finally {
      setSavingUsername(false);
    }
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    if (savingPassword) return;
    setSavingPassword(true);
    setPasswordError(null);
    setPasswordSaved(false);
    try {
      await updateAccountPassword(
        currentPassword,
        newPassword,
        confirmPassword,
      );
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSaved(true);
    } catch (err) {
      setPasswordError(
        err instanceof Error ? err.message : "Failed to update password.",
      );
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleDeleteAccountSubmit(e: FormEvent) {
    e.preventDefault();
    if (isAdmin || deletingAccount) return;
    setDeletingAccount(true);
    setDeleteError(null);
    try {
      await deleteOwnAccount(deletePassword);
      onAccountDeleted();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : "Failed to delete account.",
      );
    } finally {
      setDeletingAccount(false);
    }
  }

  async function handleToggleActivityLogging() {
    if (isAdmin || savingActivityPref) return;
    setSavingActivityPref(true);
    setActivityPrefError(null);
    try {
      const updated = await updateAccountPreferences(!activityLoggingEnabled);
      onUpdateUser(updated);
    } catch (err) {
      setActivityPrefError(
        err instanceof Error ? err.message : "Failed to update preference.",
      );
    } finally {
      setSavingActivityPref(false);
    }
  }

  function downloadJsonFile(payload: Record<string, unknown>, filename: string) {
    const json = JSON.stringify(payload, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleExportJson() {
    if (exportingData) return;
    setExportingData(true);
    setExportError(null);
    setExportSuccess(false);
    const dateSlug = new Date().toISOString().slice(0, 10);
    const safeUsername =
      user.username
        .toLowerCase()
        .replace(/[^a-z0-9._-]+/g, "-")
        .replace(/^-+|-+$/g, "") || "user";

    try {
      if (isAdmin) {
        const data = await exportAdminSystemData();
        downloadJsonFile(data, `spool-system-backup-${dateSlug}.json`);
      } else {
        const data = await exportUserData();
        downloadJsonFile(
          data,
          `spool-backup-${safeUsername}-${dateSlug}.json`,
        );
      }
      setExportSuccess(true);
    } catch (err) {
      setExportError(
        err instanceof Error ? err.message : "Failed to export backup data.",
      );
    } finally {
      setExportingData(false);
    }
  }

  const zoomPercent = Math.round(zoomLevel * 100);

  return (
    <div className="max-w-3xl mx-auto w-full space-y-8 pb-8">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink-strong">
        Settings
      </h1>

      {/* Account Section */}
      <section
        aria-label="Account settings"
        className="rounded-[var(--radius-xl)] border border-line bg-surface p-[var(--space-card)] space-y-6"
      >
        <h2 className="font-display text-base font-semibold tracking-tight text-ink-strong pb-3 border-b border-line-subtle">
          Account
        </h2>

        {/* Change Username */}
        <form onSubmit={handleUsernameSubmit} className="space-y-3">
          <label
            htmlFor="settings-username"
            className="block text-xs font-medium text-ink-secondary"
          >
            Username
          </label>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <input
              id="settings-username"
              type="text"
              value={usernameInput}
              readOnly={isAdmin}
              disabled={isAdmin}
              onChange={(e) => {
                setUsernameInput(e.target.value);
                setUsernameError(null);
                setUsernameSaved(false);
              }}
              className={`flex-1 min-w-0 h-9 px-3 rounded-[var(--radius-lg)] text-sm border transition-colors focus:outline-none ${
                isAdmin
                  ? "bg-subtle-soft border-line text-ink-subtle cursor-not-allowed"
                  : "bg-subtle border-line text-ink focus:border-line-focus"
              }`}
            />
            {!isAdmin && (
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={savingUsername}
                className="shrink-0"
              >
                {savingUsername ? "Saving..." : "Update Username"}
              </Button>
            )}
          </div>
          {isAdmin && (
            <p className="text-xs text-ink-subtle">
              Built-in administrator username cannot be changed.
            </p>
          )}
          {usernameError && (
            <p
              role="alert"
              className="text-xs text-danger-muted"
            >
              {usernameError}
            </p>
          )}
          {usernameSaved && (
            <p className="inline-flex items-center gap-1 text-xs text-ink-subtle">
              <Check className="w-3.5 h-3.5" strokeWidth={2} />
              <span>Username updated.</span>
            </p>
          )}
        </form>

        {/* Change Password */}
        <form
          onSubmit={handlePasswordSubmit}
          className="pt-5 border-t border-line-subtle space-y-3"
        >
          <div className="text-xs font-medium text-ink-secondary">
            Change Password
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="relative">
              <input
                type={showCurrentPw ? "text" : "password"}
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  setPasswordError(null);
                  setPasswordSaved(false);
                }}
                placeholder="Current password"
                aria-label="Current password"
                className="w-full h-9 pl-3 pr-9 rounded-[var(--radius-lg)] text-xs bg-subtle border border-line text-ink placeholder:text-ink-faint focus:outline-none focus:border-line-focus transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPw((prev) => !prev)}
                aria-label={showCurrentPw ? "Hide password" : "Show password"}
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-6 w-6 rounded-[var(--radius-md)] flex items-center justify-center text-ink-faint hover:bg-hover hover:text-ink-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
              >
                {showCurrentPw ? (
                  <EyeOff className="w-3.5 h-3.5" strokeWidth={1.75} />
                ) : (
                  <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
                )}
              </button>
            </div>

            <div className="relative">
              <input
                type={showNewPw ? "text" : "password"}
                value={newPassword}
                onChange={(e) => {
                  setNewPassword(e.target.value);
                  setPasswordError(null);
                  setPasswordSaved(false);
                }}
                placeholder="New password"
                aria-label="New password"
                className="w-full h-9 pl-3 pr-9 rounded-[var(--radius-lg)] text-xs bg-subtle border border-line text-ink placeholder:text-ink-faint focus:outline-none focus:border-line-focus transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowNewPw((prev) => !prev)}
                aria-label={
                  showNewPw ? "Hide new password" : "Show new password"
                }
                className="absolute right-1.5 top-1/2 -translate-y-1/2 h-6 w-6 rounded-[var(--radius-md)] flex items-center justify-center text-ink-faint hover:bg-hover hover:text-ink-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
              >
                {showNewPw ? (
                  <EyeOff className="w-3.5 h-3.5" strokeWidth={1.75} />
                ) : (
                  <Eye className="w-3.5 h-3.5" strokeWidth={1.75} />
                )}
              </button>
            </div>

            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => {
                setConfirmPassword(e.target.value);
                setPasswordError(null);
                setPasswordSaved(false);
              }}
              placeholder="Confirm new password"
              aria-label="Confirm new password"
              className="w-full h-9 px-3 rounded-[var(--radius-lg)] text-xs bg-subtle border border-line text-ink placeholder:text-ink-faint focus:outline-none focus:border-line-focus transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={savingPassword}
            >
              {savingPassword ? "Updating..." : "Update Password"}
            </Button>
            {passwordSaved && (
              <span className="inline-flex items-center gap-1 text-xs text-ink-subtle">
                <Check className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Password updated.</span>
              </span>
            )}
          </div>

          {passwordError && (
            <p
              role="alert"
              className="text-xs text-danger-muted"
            >
              {passwordError}
            </p>
          )}
        </form>

        {/* Delete Account */}
        <div className="pt-5 border-t border-line-subtle space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-ink">
                Delete Account
              </div>
              <p className="mt-0.5 text-xs text-ink-subtle">
                {isAdmin
                  ? "Built-in administrator account cannot be deleted."
                  : "Permanently remove your account and all tracking data."}
              </p>
            </div>

            {!isAdmin && !confirmDeleteOpen && (
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setConfirmDeleteOpen(true);
                  setDeleteError(null);
                  setDeletePassword("");
                }}
                className="px-3.5 shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Delete Account</span>
              </Button>
            )}
          </div>

          {!isAdmin && confirmDeleteOpen && (
            <form
              onSubmit={handleDeleteAccountSubmit}
              className="rounded-[var(--radius-lg)] border border-danger-line bg-danger-soft p-4 space-y-3"
            >
              <p className="text-xs text-danger-ink">
                Enter your password to permanently delete your account and all
                saved watch entries.
              </p>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <input
                  type="password"
                  value={deletePassword}
                  onChange={(e) => {
                    setDeletePassword(e.target.value);
                    setDeleteError(null);
                  }}
                  placeholder="Enter password to confirm"
                  aria-label="Confirm password to delete account"
                  className="flex-1 min-w-0 h-9 px-3 rounded-[var(--radius-lg)] text-xs bg-surface dark:bg-subtle border border-line text-ink placeholder:text-ink-faint focus:outline-none focus:border-line-focus transition-colors"
                />

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={deletingAccount}
                    className="px-3.5"
                  >
                    {deletingAccount ? "Deleting..." : "Confirm Delete"}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={deletingAccount}
                    onClick={() => {
                      setConfirmDeleteOpen(false);
                      setDeletePassword("");
                      setDeleteError(null);
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              </div>

              {deleteError && (
                <p
                  role="alert"
                  className="text-xs text-danger-muted"
                >
                  {deleteError}
                </p>
              )}
            </form>
          )}
        </div>
      </section>

      {/* Activity Section */}
      {!isAdmin && (
        <section
          aria-label="Activity settings"
          className="rounded-[var(--radius-xl)] border border-line bg-surface p-[var(--space-card)] space-y-4"
        >
          <h2 className="font-display text-base font-semibold tracking-tight text-ink-strong pb-3 border-b border-line-subtle">
            Activity
          </h2>

          <div className="flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-ink-strong">
                Activity Logging
              </div>
              <div className="text-xs text-ink-subtle">
                {activityLoggingEnabled
                  ? "Recording actions to Home Activity Feed"
                  : "Activity logging paused"}
              </div>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={activityLoggingEnabled}
              disabled={savingActivityPref}
              onClick={() => void handleToggleActivityLogging()}
              className={`h-9 px-3.5 rounded-[var(--radius-lg)] border flex items-center gap-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong ${
                activityLoggingEnabled
                  ? "bg-accent border-accent text-accent-fg"
                  : "border-line bg-subtle text-ink-secondary hover:bg-hover"
              }`}
            >
              <Activity className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{activityLoggingEnabled ? "Enabled" : "Disabled"}</span>
            </button>
          </div>

          {activityPrefError && (
            <p
              role="alert"
              className="text-xs text-danger-muted"
            >
              {activityPrefError}
            </p>
          )}
        </section>
      )}

      {/* Appearance Section */}
      <section
        aria-label="Appearance settings"
        className="rounded-[var(--radius-xl)] border border-line bg-surface p-[var(--space-card)] space-y-5"
      >
        <h2 className="font-display text-base font-semibold tracking-tight text-ink-strong pb-3 border-b border-line-subtle">
          Appearance
        </h2>

        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-ink-strong">
              Theme
            </div>
            <div className="text-xs text-ink-subtle">
              {isDark ? "Dark mode" : "Light mode"}
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            onClick={onToggleTheme}
            className="h-9 px-3.5 rounded-[var(--radius-lg)] border border-line bg-subtle hover:bg-hover flex items-center gap-2.5 text-xs font-medium text-ink-secondary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
          >
            {isDark ? (
              <Moon className="w-3.5 h-3.5" strokeWidth={1.75} />
            ) : (
              <Sun className="w-3.5 h-3.5" strokeWidth={1.75} />
            )}
            <span>{isDark ? "Dark" : "Light"}</span>
          </button>
        </div>

        <div className="pt-4 border-t border-line-subtle flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-ink-strong">
              UI Zoom
            </div>
            <div className="font-mono tabular-nums text-xs text-ink-subtle">
              {zoomPercent}%
            </div>
          </div>

          <div className="flex items-center gap-2">
            <IconButton
              variant="outline"
              size="lg"
              disabled={zoomLevel <= MIN_ZOOM}
              onClick={onZoomOut}
              aria-label="Zoom out"
            >
              <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
            </IconButton>

            <span className="min-w-[54px] text-center font-mono tabular-nums text-xs font-medium text-ink">
              {zoomPercent}%
            </span>

            <IconButton
              variant="outline"
              size="lg"
              disabled={zoomLevel >= MAX_ZOOM}
              onClick={onZoomIn}
              aria-label="Zoom in"
            >
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
            </IconButton>

            <Button
              variant="outline"
              size="sm"
              disabled={zoomLevel === 1}
              onClick={onResetZoom}
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Reset</span>
            </Button>
          </div>
        </div>
      </section>

      {/* Data Export / Backup Section */}
      <section
        aria-label="Data export and backup"
        className="rounded-[var(--radius-xl)] border border-line bg-surface p-[var(--space-card)] space-y-4"
      >
        <h2 className="font-display text-base font-semibold tracking-tight text-ink-strong pb-3 border-b border-line-subtle">
          Data Backup
        </h2>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-ink-strong">
              {isAdmin ? "System Data Backup" : "Personal Data Backup"}
            </div>
            <p className="mt-0.5 text-xs text-ink-subtle">
              {isAdmin
                ? "Download a JSON backup of all users and the cached media catalog."
                : "Download a JSON file of your account info, tracked entries, favorites, and activity logs."}
            </p>
          </div>

          <Button
            variant="outline"
            size="md"
            disabled={exportingData}
            onClick={() => void handleExportJson()}
            className="shrink-0"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.75} />
            <span>
              {exportingData
                ? "Exporting..."
                : isAdmin
                  ? "Export System Data as JSON"
                  : "Export Data as JSON"}
            </span>
          </Button>
        </div>

        {exportError && (
          <p role="alert" className="text-xs text-danger-muted">
            {exportError}
          </p>
        )}

        {exportSuccess && (
          <p className="inline-flex items-center gap-1 text-xs text-ink-subtle">
            <Check className="w-3.5 h-3.5" strokeWidth={2} />
            <span>Backup downloaded.</span>
          </p>
        )}
      </section>
    </div>
  );
}

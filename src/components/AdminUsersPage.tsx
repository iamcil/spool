import { useCallback, useEffect, useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteAdminUser, fetchAdminUsers } from "../lib/api";
import { formatShortDate } from "../lib/mediaHelpers";
import type { AdminUserRecord } from "../types/media";
import { AlertBanner, Button, SearchInput, StatusBadge } from "./ui";

interface AdminUsersPageProps {
  onUsersChanged: () => void;
}

export function AdminUsersPage({ onUsersChanged }: AdminUsersPageProps) {
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchAdminUsers();
      setUsers(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (user) =>
        user.username.toLowerCase().includes(q) ||
        user.role.toLowerCase().includes(q),
    );
  }, [users, query]);

  async function handleConfirmDelete(userId: string) {
    setDeletingId(userId);
    setActionError(null);
    try {
      await deleteAdminUser(userId);
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      setConfirmDeleteId(null);
      onUsersChanged();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Failed to delete user.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6 pb-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink-strong">
          User Management
        </h1>

        <span className="font-mono tabular-nums text-xs text-ink-subtle whitespace-nowrap">
          {filteredUsers.length} of {users.length}
        </span>
      </div>

      <div className="pb-4 border-b border-line">
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Search users..."
          ariaLabel="Search users"
          className="max-w-md"
        />
      </div>

      {error && <AlertBanner message={error} onRetry={loadUsers} />}

      {actionError && <AlertBanner message={actionError} tone="danger" />}

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="h-14 rounded-[var(--radius-lg)] border border-line bg-subtle dark:bg-surface animate-pulse"
            />
          ))}
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-[var(--radius-xl)] border border-line bg-faint p-10 text-center">
          <p className="text-sm text-ink-muted">No users found.</p>
        </div>
      ) : (
        <ul className="rounded-[var(--radius-xl)] border border-line bg-surface divide-y divide-line-subtle overflow-hidden">
          {filteredUsers.map((user) => {
            const isAdmin = user.role === "admin";
            const isConfirming = confirmDeleteId === user.id;
            const isDeleting = deletingId === user.id;

            return (
              <li
                key={user.id}
                className="px-4 py-3.5 flex flex-wrap items-center justify-between gap-4 hover:bg-hover/40 transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    aria-hidden="true"
                    className="h-9 w-9 rounded-[var(--radius-md)] border border-line bg-subtle dark:bg-muted text-ink-secondary font-display text-xs font-semibold flex items-center justify-center shrink-0"
                  >
                    {user.username.slice(0, 1).toUpperCase()}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-medium text-ink-strong truncate">
                        {user.username}
                      </span>
                      <StatusBadge label={isAdmin ? "Admin" : "User"} />
                    </div>
                    <div className="text-xs text-ink-subtle tabular-nums">
                      Joined {formatShortDate(user.created_at)}
                      {!isAdmin
                        ? ` · ${user.entry_count} ${
                            user.entry_count === 1 ? "entry" : "entries"
                          }`
                        : ""}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {isAdmin ? (
                    <StatusBadge label="Protected" className="px-2" />
                  ) : isConfirming ? (
                    <>
                      <Button
                        variant="primary"
                        size="xs"
                        disabled={isDeleting}
                        onClick={() => handleConfirmDelete(user.id)}
                      >
                        {isDeleting ? "Deleting..." : "Confirm"}
                      </Button>
                      <Button
                        variant="outline"
                        size="xs"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <Button
                      variant="outline"
                      size="xs"
                      onClick={() => {
                        setConfirmDeleteId(user.id);
                        setActionError(null);
                      }}
                      aria-label={`Delete ${user.username}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Delete</span>
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

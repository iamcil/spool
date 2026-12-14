import { ArrowRight } from "lucide-react";
import type { AdminStats } from "../types/media";
import { AlertBanner } from "./ui";

interface AdminHomePageProps {
  stats: AdminStats | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigateUsers: () => void;
  onNavigateEntries: () => void;
}

export function AdminHomePage({
  stats,
  loading,
  error,
  onRetry,
  onNavigateUsers,
  onNavigateEntries,
}: AdminHomePageProps) {
  return (
    <div className="max-w-5xl mx-auto w-full space-y-8 pb-8">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink-strong">
        Home
      </h1>

      {error && <AlertBanner message={error} onRetry={onRetry} />}

      {loading && !stats ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div
              key={index}
              className="h-28 rounded-[var(--radius-xl)] border border-line bg-subtle dark:bg-surface animate-pulse"
            />
          ))}
        </div>
      ) : (
        stats && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-[var(--radius-xl)] border border-line bg-surface p-5 flex flex-col justify-between gap-4">
              <div className="text-xs font-medium text-ink-subtle">
                Total Users
              </div>
              <div className="font-mono tabular-nums text-3xl font-semibold tracking-tight text-ink-strong">
                {stats.totalUsers}
              </div>
            </div>

            <div className="rounded-[var(--radius-xl)] border border-line bg-surface p-5 flex flex-col justify-between gap-4">
              <div className="text-xs font-medium text-ink-subtle">
                Total Show / Movie Entries
              </div>
              <div className="font-mono tabular-nums text-3xl font-semibold tracking-tight text-ink-strong">
                {stats.totalMediaEntries}
              </div>
            </div>

            <div className="rounded-[var(--radius-xl)] border border-line bg-surface p-5 flex flex-col justify-between gap-4">
              <div className="text-xs font-medium text-ink-subtle">
                Movies
              </div>
              <div className="font-mono tabular-nums text-3xl font-semibold tracking-tight text-ink-strong">
                {stats.totalMovies}
              </div>
            </div>

            <div className="rounded-[var(--radius-xl)] border border-line bg-surface p-5 flex flex-col justify-between gap-4">
              <div className="text-xs font-medium text-ink-subtle">
                TV Shows
              </div>
              <div className="font-mono tabular-nums text-3xl font-semibold tracking-tight text-ink-strong">
                {stats.totalTvShows}
              </div>
            </div>
          </div>
        )
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={onNavigateUsers}
          className="rounded-[var(--radius-xl)] border border-line bg-surface hover:bg-hover hover:border-line-strong p-5 flex items-center justify-between gap-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
        >
          <div>
            <div className="font-display text-sm font-semibold text-ink-strong">
              User Management
            </div>
            <div className="mt-1 font-mono tabular-nums text-xs text-ink-subtle">
              {stats ? `${stats.totalUsers} users` : "View accounts"}
            </div>
          </div>
          <ArrowRight
            className="w-4 h-4 text-ink-faint shrink-0"
            strokeWidth={1.75}
          />
        </button>

        <button
          type="button"
          onClick={onNavigateEntries}
          className="rounded-[var(--radius-xl)] border border-line bg-surface hover:bg-hover hover:border-line-strong p-5 flex items-center justify-between gap-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
        >
          <div>
            <div className="font-display text-sm font-semibold text-ink-strong">
              Entry Management
            </div>
            <div className="mt-1 font-mono tabular-nums text-xs text-ink-subtle">
              {stats
                ? `${stats.totalMediaEntries} entries`
                : "Edit catalog entries"}
            </div>
          </div>
          <ArrowRight
            className="w-4 h-4 text-ink-faint shrink-0"
            strokeWidth={1.75}
          />
        </button>
      </div>
    </div>
  );
}

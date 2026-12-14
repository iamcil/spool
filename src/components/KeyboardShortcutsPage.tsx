import type { UserRole } from "../lib/auth";
import { getKeybindGroups } from "../lib/constants";

interface KeyboardShortcutsPageProps {
  role: UserRole;
}

export function KeyboardShortcutsPage({ role }: KeyboardShortcutsPageProps) {
  const groups = getKeybindGroups(role);

  return (
    <div className="max-w-3xl mx-auto w-full space-y-6 pb-8">
      <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink-strong">
        Keybinds
      </h1>

      <div className="space-y-6">
        {groups.map((group) => (
          <section
            key={group.title}
            aria-label={group.title}
            className="rounded-[var(--radius-xl)] border border-line bg-surface p-[var(--space-card)] space-y-4"
          >
            <h2 className="font-display text-base font-semibold tracking-tight text-ink-strong pb-3 border-b border-line-subtle">
              {group.title}
            </h2>

            <ul className="divide-y divide-line-subtle">
              {group.items.map((shortcut) => (
                <li
                  key={`${group.title}-${shortcut.keys.join("+")}-${shortcut.description}`}
                  className="py-2.5 flex items-center justify-between gap-4"
                >
                  <span className="text-sm text-ink-secondary">
                    {shortcut.description}
                  </span>

                  <div className="flex items-center gap-1 shrink-0">
                    {shortcut.keys.map((keyLabel, idx) => (
                      <span
                        key={`${keyLabel}-${idx}`}
                        className="flex items-center gap-1"
                      >
                        {idx > 0 && (
                          <span className="text-xs text-ink-faint">
                            +
                          </span>
                        )}
                        <kbd className="px-2 py-0.5 rounded-[var(--radius-sm)] border border-line-strong bg-subtle dark:bg-muted font-mono text-2xs font-medium text-ink">
                          {keyLabel}
                        </kbd>
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

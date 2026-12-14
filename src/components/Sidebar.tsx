import {
  Compass,
  Film,
  Home,
  Keyboard,
  LogOut,
  Settings,
  User,
  Users,
  X,
} from "lucide-react";
import type { UserRole } from "../lib/auth";
import type { AppSection } from "../types/media";
import { IconButton } from "./ui";

export type { AppSection };

interface SidebarProps {
  role: UserRole;
  activeSection: AppSection;
  onSelectSection: (section: AppSection) => void;
  browseCount: number;
  onLogOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  role,
  activeSection,
  onSelectSection,
  browseCount,
  onLogOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const isAdmin = role === "admin";

  const mainNavItems: Array<{
    id: AppSection;
    label: string;
    icon: typeof Home;
    count?: number;
  }> = isAdmin
    ? [
        { id: "home", label: "Home", icon: Home },
        { id: "browse", label: "Browse", icon: Compass },
        { id: "users", label: "User Management", icon: Users },
        {
          id: "entries",
          label: "Entry Management",
          icon: Film,
          count: browseCount,
        },
      ]
    : [
        { id: "home", label: "Home", icon: Home },
        { id: "browse", label: "Browse", icon: Compass },
        { id: "profile", label: "Profile", icon: User },
      ];

  function handleSelect(section: AppSection) {
    onSelectSection(section);
    onCloseMobile();
  }

  function navItemClass(isActive: boolean): string {
    return `w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-[var(--radius-md)] text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong ${
      isActive
        ? "bg-hover-strong text-ink-strong"
        : "text-ink-muted hover:bg-hover hover:text-ink"
    }`;
  }

  const sidebarContent = (
    <aside
      aria-label="Primary navigation"
      className="w-[var(--sidebar-width)] h-full shrink-0 flex flex-col bg-sidebar border-r border-line"
    >
      <div className="h-14 px-4 flex items-center justify-between border-b border-line shrink-0">
        <span className="font-display text-sm font-semibold tracking-tight text-ink-strong truncate">
          Spool
        </span>

        <IconButton
          variant="ghost"
          size="md"
          onClick={onCloseMobile}
          aria-label="Close sidebar"
          className="md:hidden"
        >
          <X className="w-4 h-4" strokeWidth={1.75} />
        </IconButton>
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1">
        {mainNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => handleSelect(item.id)}
              className={navItemClass(isActive)}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                <span className="truncate">{item.label}</span>
              </span>
              {typeof item.count === "number" && (
                <span className="font-mono tabular-nums text-2xs text-ink-faint">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-3 border-t border-line flex flex-col gap-1 shrink-0">
        <button
          type="button"
          aria-current={activeSection === "shortcuts" ? "page" : undefined}
          onClick={() => handleSelect("shortcuts")}
          className={navItemClass(activeSection === "shortcuts")}
        >
          <span className="flex items-center gap-2.5">
            <Keyboard className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>Keybinds</span>
          </span>
        </button>

        <button
          type="button"
          aria-current={activeSection === "settings" ? "page" : undefined}
          onClick={() => handleSelect("settings")}
          className={navItemClass(activeSection === "settings")}
        >
          <span className="flex items-center gap-2.5">
            <Settings className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>Settings</span>
          </span>
        </button>

        <button
          type="button"
          onClick={onLogOut}
          className={navItemClass(false)}
        >
          <span className="flex items-center gap-2.5">
            <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.75} />
            <span>Log Out</span>
          </span>
        </button>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden md:flex h-full shrink-0">{sidebarContent}</div>

      {mobileOpen && (
        <div className="fixed inset-0 top-[var(--titlebar-height)] z-50 flex md:hidden">
          <div
            aria-hidden="true"
            onClick={onCloseMobile}
            className="fixed inset-0 top-[var(--titlebar-height)] bg-backdrop backdrop-blur-[2px]"
          />
          <div className="relative z-10 h-full shadow-2xl">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
}

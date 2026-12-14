import { useEffect, useState, type MouseEvent } from "react";
import { Copy, Minus, Square, X } from "lucide-react";
import { APP_VERSION } from "../lib/constants";

function isTauriRuntime(): boolean {
  return (
    typeof window !== "undefined" &&
    "__TAURI_INTERNALS__" in (window as unknown as Record<string, unknown>)
  );
}

export function TitleBar() {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    if (!isTauriRuntime()) {
      const onFullscreenChange = () => {
        setIsMaximized(Boolean(document.fullscreenElement));
      };
      document.addEventListener("fullscreenchange", onFullscreenChange);
      return () => {
        document.removeEventListener("fullscreenchange", onFullscreenChange);
      };
    }

    let unlisten: (() => void) | undefined;
    let active = true;

    (async () => {
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        const appWindow = getCurrentWindow();
        if (!active) return;
        setIsMaximized(await appWindow.isMaximized());
        unlisten = await appWindow.onResized(async () => {
          try {
            if (active) {
              setIsMaximized(await appWindow.isMaximized());
            }
          } catch {
            // Ignore transient resize query errors
          }
        });
      } catch {
        // Ignore Tauri listener setup errors outside desktop host
      }
    })();

    return () => {
      active = false;
      unlisten?.();
    };
  }, []);

  async function handleDoubleClick(e: MouseEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button")) return;
    if (isTauriRuntime()) return;
    await handleMaximizeToggle();
  }

  async function handleMinimize() {
    if (!isTauriRuntime()) return;
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().minimize();
    } catch {
      // Ignore Tauri minimize errors
    }
  }

  async function handleMaximizeToggle() {
    if (!isTauriRuntime()) {
      try {
        if (!document.fullscreenElement) {
          await document.documentElement.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch {
        setIsMaximized((prev) => !prev);
      }
      return;
    }

    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      const appWindow = getCurrentWindow();
      await appWindow.toggleMaximize();
      setIsMaximized(await appWindow.isMaximized());
    } catch {
      // Ignore Tauri toggleMaximize errors
    }
  }

  async function handleClose() {
    if (!isTauriRuntime()) return;
    try {
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().close();
    } catch {
      // Ignore Tauri close errors
    }
  }

  const windowButtonClass =
    "w-11 h-full rounded-none flex items-center justify-center text-ink-subtle hover:bg-hover-strong hover:text-ink transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-line-strong";

  return (
    <header className="h-[var(--titlebar-height)] w-full shrink-0 z-30 flex items-center justify-between bg-sidebar border-b border-line select-none">
      <div
        data-tauri-drag-region
        onDoubleClick={handleDoubleClick}
        className="flex-1 h-full px-3 flex items-center cursor-default"
      >
        <span
          data-tauri-drag-region
          className="font-mono tabular-nums text-2xs text-ink-faint whitespace-nowrap"
        >
          {APP_VERSION}
        </span>
      </div>

      <div className="flex items-center h-full shrink-0">
        <button
          type="button"
          onClick={handleMinimize}
          aria-label="Minimize window"
          className={windowButtonClass}
        >
          <Minus className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>

        <button
          type="button"
          onClick={handleMaximizeToggle}
          aria-label={isMaximized ? "Restore window" : "Maximize window"}
          className={windowButtonClass}
        >
          {isMaximized ? (
            <Copy className="w-3 h-3" strokeWidth={1.75} />
          ) : (
            <Square className="w-3 h-3" strokeWidth={1.75} />
          )}
        </button>

        <button
          type="button"
          onClick={handleClose}
          aria-label="Close window"
          className="w-11 h-full rounded-none flex items-center justify-center text-ink-subtle hover:bg-accent hover:text-accent-fg transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-line-strong"
        >
          <X className="w-3.5 h-3.5" strokeWidth={1.75} />
        </button>
      </div>
    </header>
  );
}

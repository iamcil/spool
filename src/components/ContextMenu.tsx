import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { ArrowLeft, ArrowRight, Copy, RotateCw } from "lucide-react";

export interface ContextNavActions {
  canGoBack: boolean;
  canGoForward: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
}

interface ContextMenuProps {
  getNavActions: () => ContextNavActions | null;
}

interface MenuState {
  x: number;
  y: number;
  selectedText: string;
  nav: ContextNavActions | null;
}

function readSelectedText(): string {
  const active = document.activeElement;
  if (
    active instanceof HTMLInputElement ||
    active instanceof HTMLTextAreaElement
  ) {
    const start = active.selectionStart;
    const end = active.selectionEnd;
    if (
      typeof start === "number" &&
      typeof end === "number" &&
      end > start
    ) {
      return active.value.slice(start, end);
    }
  }
  return window.getSelection()?.toString() ?? "";
}

async function copyTextToClipboard(text: string): Promise<void> {
  if (!text) return;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // Fallback below if clipboard API is unavailable
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand("copy");
    document.body.removeChild(textarea);
  } catch {
    // Ignore clipboard failure
  }
}

export function ContextMenu({ getNavActions }: ContextMenuProps) {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number }>({
    left: 0,
    top: 0,
  });
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleContextMenu(e: MouseEvent) {
      e.preventDefault();
      const selectedText = readSelectedText();
      const nav = getNavActions();
      setPosition({ left: e.clientX, top: e.clientY });
      setMenu({
        x: e.clientX,
        y: e.clientY,
        selectedText,
        nav,
      });
    }

    window.addEventListener("contextmenu", handleContextMenu);
    return () => window.removeEventListener("contextmenu", handleContextMenu);
  }, [getNavActions]);

  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const margin = 8;
    const maxLeft = Math.max(margin, window.innerWidth - rect.width - margin);
    const maxTop = Math.max(margin, window.innerHeight - rect.height - margin);
    setPosition({
      left: Math.max(margin, Math.min(menu.x, maxLeft)),
      top: Math.max(margin, Math.min(menu.y, maxTop)),
    });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;

    function handlePointerDown(e: PointerEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenu(null);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setMenu(null);
        return;
      }

      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const items = Array.from(
          menuRef.current?.querySelectorAll<HTMLButtonElement>(
            'button[role="menuitem"]:not(:disabled)',
          ) ?? [],
        );
        if (items.length === 0) return;
        e.preventDefault();
        const currentIndex = items.findIndex(
          (item) => item === document.activeElement,
        );
        const delta = e.key === "ArrowDown" ? 1 : -1;
        const nextIndex =
          currentIndex === -1
            ? delta > 0
              ? 0
              : items.length - 1
            : (currentIndex + delta + items.length) % items.length;
        items[nextIndex]?.focus();
      }
    }

    function handleDismiss() {
      setMenu(null);
    }

    window.addEventListener("pointerdown", handlePointerDown, { capture: true });
    window.addEventListener("keydown", handleKeyDown, { capture: true });
    window.addEventListener("scroll", handleDismiss, { capture: true });
    window.addEventListener("resize", handleDismiss);
    window.addEventListener("blur", handleDismiss);

    return () => {
      window.removeEventListener("pointerdown", handlePointerDown, {
        capture: true,
      });
      window.removeEventListener("keydown", handleKeyDown, { capture: true });
      window.removeEventListener("scroll", handleDismiss, { capture: true });
      window.removeEventListener("resize", handleDismiss);
      window.removeEventListener("blur", handleDismiss);
    };
  }, [menu]);

  if (!menu) return null;

  const itemClass =
    "w-full px-2.5 py-1.5 rounded-[var(--radius-md)] text-xs font-medium flex items-center justify-between gap-5 text-left text-ink-secondary hover:bg-hover hover:text-ink-strong transition-colors whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-line-strong";

  const hasSelection = menu.selectedText.length > 0;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label="Context menu"
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      className="fixed z-[100] min-w-[184px] rounded-[var(--radius-lg)] border border-line bg-surface-glass backdrop-blur-md shadow-xl p-1 select-none"
    >
      {menu.nav && (
        <>
          <button
            type="button"
            role="menuitem"
            disabled={!menu.nav.canGoBack}
            onClick={() => {
              menu.nav?.onGoBack();
              setMenu(null);
            }}
            className={itemClass}
          >
            <span className="flex items-center gap-2">
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>Back</span>
            </span>
            <span className="font-mono text-2xs text-ink-faint">Alt+←</span>
          </button>

          <button
            type="button"
            role="menuitem"
            disabled={!menu.nav.canGoForward}
            onClick={() => {
              menu.nav?.onGoForward();
              setMenu(null);
            }}
            className={itemClass}
          >
            <span className="flex items-center gap-2">
              <ArrowRight className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>Forward</span>
            </span>
            <span className="font-mono text-2xs text-ink-faint">Alt+→</span>
          </button>

          <div
            role="separator"
            className="my-1 border-t border-line-subtle"
          />
        </>
      )}

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          setMenu(null);
          window.location.reload();
        }}
        className={itemClass}
      >
        <span className="flex items-center gap-2">
          <RotateCw className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
          <span>Reload</span>
        </span>
      </button>

      {hasSelection && (
        <>
          <div
            role="separator"
            className="my-1 border-t border-line-subtle"
          />
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              const text = menu.selectedText;
              setMenu(null);
              void copyTextToClipboard(text);
            }}
            className={itemClass}
          >
            <span className="flex items-center gap-2">
              <Copy className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span>Copy</span>
            </span>
          </button>
        </>
      )}
    </div>
  );
}

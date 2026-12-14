import { useEffect, useId, type ReactNode } from "react";
import { X } from "lucide-react";
import { IconButton } from "./Button";

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  size?: "md" | "lg";
  children: ReactNode;
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  size = "md",
  children,
}: ModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        onClose();
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const maxWidthClass = size === "lg" ? "max-w-2xl" : "max-w-lg";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 top-[var(--titlebar-height)] z-50 flex items-center justify-center p-4"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 top-[var(--titlebar-height)] bg-backdrop backdrop-blur-[2px]"
      />

      <div
        className={`relative z-10 w-full ${maxWidthClass} max-h-[calc(100vh-5rem)] overflow-y-auto rounded-[var(--radius-xl)] border border-line bg-surface shadow-2xl p-[var(--space-card)] space-y-5`}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-line-subtle">
          <div className="min-w-0">
            <h2
              id={titleId}
              className="font-display text-lg font-semibold tracking-tight text-ink-strong truncate"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-ink-subtle truncate">
                {subtitle}
              </p>
            )}
          </div>

          <IconButton
            variant="ghost"
            size="md"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </IconButton>
        </div>

        {children}
      </div>
    </div>
  );
}

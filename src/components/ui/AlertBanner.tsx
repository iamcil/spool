import { AlertCircle } from "lucide-react";
import { Button } from "./Button";

interface AlertBannerProps {
  message: string;
  tone?: "neutral" | "danger" | "subtle";
  onRetry?: () => void;
  className?: string;
}

export function AlertBanner({
  message,
  tone = "neutral",
  onRetry,
  className = "",
}: AlertBannerProps) {
  if (onRetry) {
    return (
      <div
        role="alert"
        className={`rounded-[var(--radius-xl)] border border-line bg-faint p-[var(--space-card)] flex flex-wrap items-center justify-between gap-4 ${className}`}
      >
        <p className="text-sm text-ink-secondary">{message}</p>
        <Button variant="primary" size="xs" onClick={onRetry}>
          Retry
        </Button>
      </div>
    );
  }

  if (tone === "danger") {
    return (
      <div
        role="alert"
        className={`flex items-start gap-2 rounded-[var(--radius-lg)] border border-danger-line bg-danger px-3 py-2.5 text-xs text-danger-ink ${className}`}
      >
        <AlertCircle
          className="w-4 h-4 shrink-0 mt-0.5 text-danger-icon"
          strokeWidth={1.75}
        />
        <span>{message}</span>
      </div>
    );
  }

  return (
    <div
      role="alert"
      className={`rounded-[var(--radius-lg)] border border-line-strong bg-muted px-4 py-2.5 text-xs text-ink ${className}`}
    >
      {message}
    </div>
  );
}

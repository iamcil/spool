interface StatusBadgeProps {
  label: string;
  tone?: "muted" | "bordered";
  className?: string;
}

export function StatusBadge({
  label,
  tone = "muted",
  className = "",
}: StatusBadgeProps) {
  const toneClass =
    tone === "bordered"
      ? "px-2 py-0.5 rounded-[var(--radius-sm)] border border-line bg-subtle text-ink-secondary"
      : "text-ink-faint";

  return (
    <span
      className={`font-mono tabular-nums text-2xs whitespace-nowrap ${toneClass} ${className}`}
    >
      {label}
    </span>
  );
}

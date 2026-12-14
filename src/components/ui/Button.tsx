import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "outline" | "danger";
type ButtonSize = "xs" | "sm" | "md" | "lg";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-accent hover:bg-accent-hover text-accent-fg border border-transparent",
  secondary:
    "bg-surface hover:bg-hover text-ink border border-line",
  outline:
    "border border-line text-ink-secondary hover:bg-hover hover:text-ink-strong",
  danger:
    "border border-danger-line bg-danger-soft hover:bg-danger-hover text-danger-muted",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: "h-8 px-3 rounded-[var(--radius-md)] text-xs",
  sm: "h-9 px-3 rounded-[var(--radius-lg)] text-xs",
  md: "h-9 px-4 rounded-[var(--radius-lg)] text-xs",
  lg: "h-10 px-4 rounded-[var(--radius-lg)] text-sm",
};

export function Button({
  variant = "primary",
  size = "md",
  className = "",
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 font-medium transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

type IconButtonVariant = "outline" | "surface" | "ghost" | "solid";
type IconButtonSize = "xs" | "sm" | "md" | "lg";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  children: ReactNode;
}

const ICON_VARIANT_CLASSES: Record<IconButtonVariant, string> = {
  outline:
    "border border-line text-ink-muted hover:bg-hover hover:text-ink-strong",
  surface:
    "border border-line bg-surface text-ink-secondary hover:bg-hover hover:text-ink-strong",
  ghost:
    "text-ink-subtle hover:bg-hover hover:text-ink-strong",
  solid:
    "bg-accent hover:bg-accent-hover text-accent-fg",
};

const ICON_SIZE_CLASSES: Record<IconButtonSize, string> = {
  xs: "h-6 w-6 rounded-[var(--radius-md)]",
  sm: "h-7 w-7 rounded-[var(--radius-md)]",
  md: "h-8 w-8 rounded-[var(--radius-md)]",
  lg: "h-9 w-9 rounded-[var(--radius-lg)]",
};

export function IconButton({
  variant = "outline",
  size = "md",
  className = "",
  type = "button",
  children,
  ...props
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={`flex items-center justify-center shrink-0 transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong ${ICON_VARIANT_CLASSES[variant]} ${ICON_SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

import { useEffect, useId, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import type { DropdownOption } from "../types/media";

export type { DropdownOption };

interface SelectDropdownProps<T extends string> {
  ariaLabel: string;
  value: T;
  options: ReadonlyArray<DropdownOption<T>>;
  onChange: (value: T) => void;
  align?: "left" | "right";
}

export function SelectDropdown<T extends string>({
  ariaLabel,
  value,
  options,
  onChange,
  align = "right",
}: SelectDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const selected = options.find((opt) => opt.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => setOpen((prev) => !prev)}
        className="h-9 px-3 rounded-[var(--radius-lg)] border border-line bg-surface dark:bg-subtle hover:bg-hover text-xs font-medium text-ink-secondary flex items-center justify-between gap-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-line-strong"
      >
        <span>{selected?.label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-ink-faint transition-transform duration-150 ${
            open ? "rotate-180" : ""
          }`}
          strokeWidth={1.75}
        />
      </button>

      {open && (
        <ul
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute ${
            align === "left" ? "left-0" : "right-0"
          } mt-1.5 min-w-[160px] max-h-64 overflow-y-auto z-50 rounded-[var(--radius-lg)] border border-line bg-surface-glass backdrop-blur-md shadow-xl p-1`}
        >
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <li key={option.value} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(option.value);
                    setOpen(false);
                  }}
                  className={`w-full px-2.5 py-1.5 rounded-[var(--radius-md)] text-xs flex items-center justify-between gap-3 text-left transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-line-strong ${
                    isSelected
                      ? "bg-subtle dark:bg-elevated text-ink-strong font-medium"
                      : "text-ink-muted hover:bg-hover hover:text-ink-strong"
                  }`}
                >
                  <span>{option.label}</span>
                  {isSelected && (
                    <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2} />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

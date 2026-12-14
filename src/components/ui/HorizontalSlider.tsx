import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "./Button";

interface HorizontalSliderProps {
  itemCount: number;
  resetKey?: string | number;
  leftAriaLabel: string;
  rightAriaLabel: string;
  arrowTopClassName?: string;
  children: ReactNode;
}

export function HorizontalSlider({
  itemCount,
  resetKey,
  leftAriaLabel,
  rightAriaLabel,
  arrowTopClassName = "top-1/2",
  children,
}: HorizontalSliderProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [hasOverflow, setHasOverflow] = useState(false);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const updateScrollState = useCallback(() => {
    const el = trackRef.current;
    if (!el) {
      setHasOverflow(false);
      setCanScrollLeft(false);
      setCanScrollRight(false);
      return;
    }
    const overflows = el.scrollWidth > el.clientWidth + 4;
    setHasOverflow(overflows);
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = trackRef.current;
    let observer: ResizeObserver | null = null;
    if (el && typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => updateScrollState());
      observer.observe(el);
    }
    window.addEventListener("resize", updateScrollState);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateScrollState);
    };
  }, [itemCount, resetKey, updateScrollState]);

  function scrollByDirection(direction: -1 | 1) {
    const el = trackRef.current;
    if (!el) return;
    const distance = Math.max(220, Math.round(el.clientWidth * 0.72));
    el.scrollBy({ left: direction * distance, behavior: "smooth" });
  }

  return (
    <div className="relative">
      {hasOverflow && (
        <IconButton
          variant="surface"
          size="lg"
          onClick={() => scrollByDirection(-1)}
          disabled={!canScrollLeft}
          aria-label={leftAriaLabel}
          className={`absolute -left-11 ${arrowTopClassName} -translate-y-1/2 disabled:opacity-30`}
        >
          <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
        </IconButton>
      )}

      <div
        ref={trackRef}
        onScroll={updateScrollState}
        className="w-full flex items-stretch gap-4 overflow-x-auto scroll-smooth py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>

      {hasOverflow && (
        <IconButton
          variant="surface"
          size="lg"
          onClick={() => scrollByDirection(1)}
          disabled={!canScrollRight}
          aria-label={rightAriaLabel}
          className={`absolute -right-11 ${arrowTopClassName} -translate-y-1/2 disabled:opacity-30`}
        >
          <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
        </IconButton>
      )}
    </div>
  );
}

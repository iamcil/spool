import { ChevronLeft, ChevronRight, PanelLeft } from "lucide-react";
import { IconButton } from "./ui";

interface TopBarProps {
  onOpenMobileSidebar: () => void;
  canGoBack: boolean;
  canGoForward: boolean;
  onGoBack: () => void;
  onGoForward: () => void;
}

export function TopBar({
  onOpenMobileSidebar,
  canGoBack,
  canGoForward,
  onGoBack,
  onGoForward,
}: TopBarProps) {
  return (
    <div className="h-14 px-4 sm:px-6 shrink-0 flex items-center justify-between gap-2 border-b border-line bg-canvas">
      <div className="flex items-center gap-1.5">
        <IconButton
          variant="ghost"
          size="md"
          onClick={onOpenMobileSidebar}
          aria-label="Open navigation menu"
          className="md:hidden mr-1"
        >
          <PanelLeft className="w-4 h-4" strokeWidth={1.75} />
        </IconButton>

        <IconButton
          variant="outline"
          size="md"
          disabled={!canGoBack}
          onClick={onGoBack}
          aria-label="Go back"
        >
          <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
        </IconButton>

        <IconButton
          variant="outline"
          size="md"
          disabled={!canGoForward}
          onClick={onGoForward}
          aria-label="Go forward"
        >
          <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
        </IconButton>
      </div>
    </div>
  );
}

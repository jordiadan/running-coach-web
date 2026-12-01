import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";

type WeekNavigatorProps = {
  onPrevious: () => void;
  onNext: () => void;
  onCurrent: () => void;
  weekLabel: string;
  weekContext: string;
  returnLabel?: string;
  canGoPrevious: boolean;
  canGoNext: boolean;
  showReturnToCurrent: boolean;
};

export default function WeekNavigator({
  onPrevious,
  onNext,
  onCurrent,
  weekLabel,
  weekContext,
  returnLabel = "This week",
  canGoPrevious,
  canGoNext,
  showReturnToCurrent,
}: WeekNavigatorProps) {
  return (
    <nav className="weekly-navigator" aria-label="Week navigation">
      <div className="weekly-navigator-range">
        <button
          type="button"
          onClick={onPrevious}
          disabled={!canGoPrevious}
          aria-label="Previous week"
        >
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <div
          className="weekly-navigator-label"
          aria-live="polite"
          aria-atomic="true"
        >
          <span>{weekLabel}</span>
          <span>{weekContext}</span>
        </div>
        <button
          type="button"
          onClick={onNext}
          disabled={!canGoNext}
          aria-label="Next week"
        >
          <ChevronRight size={18} aria-hidden="true" />
        </button>
      </div>
      {showReturnToCurrent ? (
        <button type="button" className="weekly-return" onClick={onCurrent}>
          <CalendarDays size={15} aria-hidden="true" />
          {returnLabel}
        </button>
      ) : null}
    </nav>
  );
}

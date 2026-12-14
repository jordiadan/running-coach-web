import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function PortalPlaceholder({ className }: { className?: string }) {
  return (
    <Skeleton
      aria-hidden="true"
      className={cn("animate-none bg-[var(--placeholder-ink,var(--portal-line))]", className)}
    />
  );
}

export function PortalRefreshNotice({
  message,
  refreshing,
  onRetry,
}: {
  message: string;
  refreshing: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="portal-refresh-notice">
      <p role="status">{message}</p>
      <button type="button" className="portal-text-action" disabled={refreshing} onClick={onRetry}>
        {refreshing ? "Refreshing…" : "Try again"}
      </button>
    </div>
  );
}

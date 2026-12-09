import { useQuery } from "@tanstack/react-query";
import { addDays, format } from "date-fns";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { PortalPlaceholder, PortalRefreshNotice } from "@/components/portal/PortalLoading";
import { ApiError, isAccessError } from "@/lib/api";
import { getAthleteProgress } from "@/lib/progress-api";
import PerformanceDashboard from "./PerformanceDashboard";
import { weekDate } from "./performance-data";
import { garminAttribution, progressWeeks } from "./progress-history";
import "./performance.css";

export default function ProgressScreen({
  athleteId,
  canOpenWeeklyPlan,
}: {
  athleteId: string;
  canOpenWeeklyPlan: boolean;
}) {
  const { data, error, errorUpdatedAt, isLoading, isRefetchError, isFetching, refetch } = useQuery({
    queryKey: ["portal", "progress", athleteId],
    queryFn: ({ signal }) => getAthleteProgress(signal),
    retry: false,
    gcTime: 0,
  });
  const history = isAccessError(error) ? undefined : data;
  const loadingHistory = isLoading && errorUpdatedAt === 0;
  const start = history && weekDate(history.startDate);
  const end = history && addDays(weekDate(history.endDateExclusive), -1);
  const expired = error instanceof ApiError && error.status === 401;
  const forbidden = error instanceof ApiError && error.status === 403;
  const attribution =
    history &&
    garminAttribution(
      history.weeks.flatMap((week) => week.recorded?.recordings ?? []),
    );

  return (
    <div className="progress-preview progress-live">
      <div className="progress-night">
        <div className="progress-shell">
          <div className="progress-intro">
            <h1>Progress</h1>
            {start && end && (
              <p>
                {format(
                  start,
                  start.getFullYear() === end.getFullYear()
                    ? "d MMM"
                    : "d MMM yyyy",
                )}{" "}
                – {format(end, "d MMM yyyy")}
                <span>8 completed weeks</span>
              </p>
            )}
            {loadingHistory && <PortalPlaceholder className="mt-2 h-5 w-52" />}
          </div>
          {attribution && <p className="progress-attribution">{attribution}</p>}
        </div>
      </div>
      {history ? (
        <>
          <PerformanceDashboard
            key={history.startDate}
            weeks={progressWeeks(history)}
            history={history}
            canOpenWeeklyPlan={canOpenWeeklyPlan}
          />
          {isRefetchError && (
            <div className="progress-shell pb-4">
              <PortalRefreshNotice
                message="Your training history couldn’t refresh."
                refreshing={isFetching}
                onRetry={() => void refetch()}
              />
            </div>
          )}
        </>
      ) : loadingHistory ? (
        <div className="progress-night">
          <span className="sr-only" role="status">Loading training history…</span>
          <div className="progress-shell">
            <div className="progress-progression" aria-hidden="true">
              <div className="progress-overview space-y-3">
                <PortalPlaceholder className="h-10 w-4/5" />
                <PortalPlaceholder className="h-4 w-3/5" />
                <div className="progress-blocks gap-4">
                  <PortalPlaceholder className="h-8 w-3/4" />
                  <PortalPlaceholder className="h-8 w-3/4" />
                </div>
              </div>
              <div className="progress-chart">
                <div className="progress-chart-head">
                  <PortalPlaceholder className="h-7 w-40" />
                  <PortalPlaceholder className="h-9 w-36" />
                </div>
                <div className="progress-chart-placeholder mt-4" />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <section className="progress-state progress-shell" role="alert">
          <h2>
            {expired
              ? "Your session has expired"
              : forbidden
                ? "Progress is unavailable for this account"
                : "Training history couldn’t load"}
          </h2>
          {expired ? (
            <Button asChild>
              <Link to="/login">Sign in</Link>
            </Button>
          ) : (
            !forbidden && (
              <Button disabled={isFetching} onClick={() => void refetch()}>
                {isFetching ? "Refreshing…" : "Try again"}
              </Button>
            )
          )}
        </section>
      )}
    </div>
  );
}

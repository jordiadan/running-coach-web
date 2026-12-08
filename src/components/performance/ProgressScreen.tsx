import { useQuery } from "@tanstack/react-query";
import { addDays, format } from "date-fns";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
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
  const { data, error, isError, isFetching, refetch } = useQuery({
    queryKey: ["portal", "progress", athleteId],
    queryFn: ({ signal }) => getAthleteProgress(signal),
    retry: false,
    gcTime: 0,
  });
  const history = isError ? undefined : data;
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
          </div>
          {attribution && <p className="progress-attribution">{attribution}</p>}
        </div>
      </div>
      {history ? (
        <PerformanceDashboard
          key={history.startDate}
          weeks={progressWeeks(history)}
          history={history}
          canOpenWeeklyPlan={canOpenWeeklyPlan}
        />
      ) : isFetching || !isError ? (
        <section className="progress-state progress-shell" role="status">
          <h2>Loading training history…</h2>
          <div className="progress-loading" aria-hidden="true" />
        </section>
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
              <Button onClick={() => void refetch()}>Try again</Button>
            )
          )}
        </section>
      )}
    </div>
  );
}

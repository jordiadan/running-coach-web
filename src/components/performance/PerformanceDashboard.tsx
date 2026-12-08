import { Link } from "react-router-dom";
import type { ProgressHistory } from "@/lib/progress-api";
import { activityMessages, observedValue } from "./progress-history";
import { useRef, useState, type RefObject } from "react";
import { addDays, format } from "date-fns";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
} from "lucide-react";
import {
  compareFourWeeks,
  completionForWeek,
  completionKind,
  confirmationLabels,
  dimensions,
  executionForWeeks,
  formatDuration,
  hasRecording,
  isConfirmed,
  isExecutionEligible,
  matchedLongRun,
  metricValue,
  prescribedMinutes,
  recordedValue,
  runVerdict,
  summarizeHistory,
  weekDate,
  weekRange,
  workoutTypes,
  workoutLabels,
  verdictLabels,
  type PerformanceWeek,
  type VolumeMetric,
} from "./performance-data";
import ProgressTrace, {
  ProgressWeekButton,
  type TraceSeries,
} from "./ProgressTrace";
import { TrainingComposition, WorkoutExecution } from "./ProgressAnalysis";

const metrics = [
  { id: "durationMinutes", label: "Time", unit: "h", step: 60 },
  { id: "distanceKm", label: "Distance", unit: "km", step: 10 },
  { id: "runCount", label: "Runs", unit: "runs", step: 2 },
] as const;

const statuses = [
  { id: "matched", label: "Activity confirmed" },
  { id: "manualMatched", label: "Manual + match" },
  { id: "manual", label: "Manual only" },
  { id: "manualUnverified", label: "Manual · match unavailable" },
  { id: "unconfirmed", label: "Unconfirmed match" },
  { id: "neither", label: "Neither" },
  { id: "unknown", label: "Evidence unavailable" },
] as const;

type ChartView = "timeline" | "compare";
type WeekSelection = {
  weeks: PerformanceWeek[];
  selected: number;
  select: (index: number) => void;
};

function stopDate(week: PerformanceWeek) {
  const date = weekDate(week.weekStartDate);
  return { label: format(date, "d"), caption: format(date, "MMM") };
}

function valueLabel(value: number | null, metric: VolumeMetric) {
  return value === null ? "Unavailable" : metricValue(value, metric);
}

function blockName(weeks: PerformanceWeek[], start: number) {
  return `${format(weekDate(weeks[start].weekStartDate), "d MMM")} – ${format(addDays(weekDate(weeks[start + 3].weekStartDate), 6), "d MMM")}`;
}

function ProgressOverview({
  weeks,
  metric,
  history,
}: {
  history?: ProgressHistory;
  weeks: PerformanceWeek[];
  metric: (typeof metrics)[number];
}) {
  if (history) {
    const availability = history.recordedActivityAvailability;
    const observed = availability === "OBSERVED_ONLY";
    return (
      <div className="progress-overview" aria-live="polite">
        <p className="progress-story">
          {observed
            ? "A partial training picture"
            : "Recorded history is unavailable"}
        </p>
        <p className="progress-story-detail">
          {activityMessages[availability]}
        </p>
        {observed && (
          <dl
            className="progress-blocks"
            aria-label="Observed four-week subtotals"
          >
            {(
              [
                ["Previous", history.previousFourWeeks],
                ["Latest", history.latestFourWeeks],
              ] as const
            ).map(([label, block]) => {
              const coverage =
                metric.id === "durationMinutes"
                  ? block.weeksWithMovingTime
                  : metric.id === "distanceKm"
                    ? block.weeksWithDistance
                    : block.weeksWithRecordings;
              const volume = block.observedVolume;
              const contributors =
                metric.id === "durationMinutes"
                  ? volume?.runsWithMovingTime
                  : metric.id === "distanceKm"
                    ? volume?.runsWithDistance
                    : volume?.runCount;
              return (
                <div key={label}>
                  <dt>{label} 4 weeks</dt>
                  <dd>
                    {valueLabel(observedValue(volume, metric.id), metric.id)}
                  </dd>
                  <dd className="progress-block-coverage">
                    {coverage} of 4 weeks with data
                    {volume &&
                      metric.id !== "runCount" &&
                      ` · ${contributors} of ${volume.runCount} observed runs`}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
      </div>
    );
  }
  const comparison = compareFourWeeks(weeks, metric.id);
  if (!comparison) {
    const covered = weeks.filter(
      (week) => recordedValue(week, metric.id) !== null,
    ).length;
    return (
      <div className="progress-overview" aria-live="polite">
        <p className="progress-story">
          {covered
            ? "A partial training picture"
            : "Recorded history is unavailable"}
        </p>
        <p className="progress-story-detail">
          {covered} of {weeks.length} weeks have recorded{" "}
          {metric.label.toLowerCase()} data. Both four-week blocks need full
          coverage to compare.
        </p>
      </div>
    );
  }
  const { previous, latest } = comparison;
  const difference = latest - previous;
  const delta = previous ? (difference / previous) * 100 : null;
  const change =
    difference === 0
      ? "No change"
      : delta === null
        ? `+${metricValue(latest, metric.id)}`
        : `${delta > 0 ? "+" : "−"}${Math.abs(delta) < 1 ? "<1" : Math.round(Math.abs(delta))}%`;
  const [up, down, steady, zero] = {
    durationMinutes: [
      "More time running",
      "Less time running",
      "Running time held steady",
      "Zero running time recorded",
    ],
    distanceKm: [
      "More distance covered",
      "Less distance covered",
      "Distance held steady",
      "Zero distance recorded",
    ],
    runCount: [
      "More runs recorded",
      "Fewer runs recorded",
      "Run count held steady",
      "No runs recorded",
    ],
  }[metric.id];
  const story =
    latest === 0 && previous === 0
      ? zero
      : difference > 0
        ? up
        : difference < 0
          ? down
          : steady;
  return (
    <div className="progress-overview" aria-live="polite">
      <p className="progress-story">{story}</p>
      <p className="progress-story-detail">
        <strong>{change}</strong> in the latest four weeks compared with the
        previous four.
      </p>
      <dl className="progress-blocks" aria-label="Four-week totals">
        <div>
          <dt>
            Previous 4 weeks
            <span className="sr-only">, {blockName(weeks, 0)}</span>
          </dt>
          <dd>{metricValue(previous, metric.id)}</dd>
        </div>
        <div>
          <dt>
            Latest 4 weeks
            <span className="sr-only">, {blockName(weeks, 4)}</span>
          </dt>
          <dd>{metricValue(latest, metric.id)}</dd>
        </div>
      </dl>
    </div>
  );
}

function TraceLegend({
  weeks,
  compare,
  time,
  hasGaps,
  hasPlanGaps,
  live,
}: {
  live: boolean;
  weeks: PerformanceWeek[];
  compare: boolean;
  time: boolean;
  hasGaps: boolean;
  hasPlanGaps: boolean;
}) {
  return (
    <ul className="progress-chart-key" aria-label="Chart key">
      <li>
        <i className="is-recorded" />
        {compare
          ? `Latest · ${blockName(weeks, 4)}`
          : live
            ? "Observed subtotal"
            : "Recorded"}
      </li>
      {compare ? (
        <li>
          <i className="is-previous" />
          Previous · {blockName(weeks, 0)}
        </li>
      ) : (
        time && (
          <li>
            <i className="is-prescribed" />
            Prescribed
          </li>
        )
      )}
      {hasGaps && (
        <li>
          <i className="is-gap" />
          Recorded unavailable
        </li>
      )}
      {hasPlanGaps && (
        <li>
          <i className="is-plan-gap" />
          No plan
        </li>
      )}
    </ul>
  );
}

function TrainingProgression({
  weeks,
  selected,
  select,
  view,
  setView,
  metric,
  setMetric,
  evidenceRef,
  history,
  canOpenWeeklyPlan,
}: WeekSelection & {
  history?: ProgressHistory;
  canOpenWeeklyPlan: boolean;
  view: ChartView;
  setView: (view: ChartView) => void;
  metric: VolumeMetric;
  setMetric: (metric: VolumeMetric) => void;
  evidenceRef: RefObject<HTMLDetailsElement | null>;
}) {
  const timelineControl = useRef<HTMLButtonElement>(null);
  const metricInfo = metrics.find(({ id }) => id === metric);
  const isTime = metric === "durationMinutes";
  const values = weeks.map((item) => recordedValue(item, metric));
  const planned = weeks.map(prescribedMinutes);
  const comparison = history ? null : compareFourWeeks(weeks, metric);
  const comparing = view === "compare";
  const shown = comparing ? weeks.slice(4) : weeks;
  const series: TraceSeries[] = comparing
    ? [
        { kind: "recorded", values: values.slice(4) },
        { kind: "previous", values: values.slice(0, 4) },
      ]
    : [
        { kind: "recorded", values },
        ...(isTime ? [{ kind: "prescribed" as const, values: planned }] : []),
      ];
  const stops = shown.map((week, index) => {
    if (comparing) {
      return {
        label: `Week ${index + 1}`,
        caption: "",
        description: `Week ${index + 1} of each block. Latest, ${weekRange(week.weekStartDate)}, ${valueLabel(values[index + 4], metric)}. Previous, ${weekRange(weeks[index].weekStartDate)}, ${valueLabel(values[index], metric)}.`,
      };
    }
    const value = values[index];
    return {
      ...stopDate(week),
      description: `${weekRange(week.weekStartDate)}. ${value === null ? "Recorded data unavailable" : `${metricValue(value, metric)} ${history ? "observed" : "recorded"}`}.${isTime ? (planned[index] === null ? " No plan for this week." : ` ${formatDuration(planned[index])} prescribed.`) : ""}`,
    };
  });

  return (
    <section
      className="progress-progression"
      aria-labelledby="progress-progression"
    >
      <ProgressOverview weeks={weeks} metric={metricInfo} history={history} />
      <div className="progress-chart">
        <div className="progress-chart-head">
          <h2 id="progress-progression">Training progression</h2>
          <div className="progress-chart-tools">
            {!history && (
              <div
                className="progress-segments"
                role="group"
                aria-label="Chart view"
              >
                <button
                  ref={timelineControl}
                  type="button"
                  aria-pressed={!comparing}
                  onClick={() => setView("timeline")}
                >
                  Timeline
                </button>
                <button
                  type="button"
                  aria-pressed={comparing}
                  onClick={() => setView("compare")}
                >
                  Compare
                </button>
              </div>
            )}
            <div
              className="progress-segments"
              role="group"
              aria-label="Volume metric"
            >
              {metrics.map(({ id, label }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={metric === id}
                  onClick={() => setMetric(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
        {comparing && !comparison ? (
          <div className="progress-compare-empty">
            <p>
              Some weeks are missing recorded {metricInfo.label.toLowerCase()}.
            </p>
            <button
              type="button"
              className="progress-link"
              onClick={() => {
                setView("timeline");
                timelineControl.current?.focus();
              }}
            >
              View timeline
            </button>
          </div>
        ) : (
          <div className="progress-volume-plot" key={`${view}-${metric}`}>
            <ProgressTrace
              name={
                comparing
                  ? "Select a week in both blocks"
                  : "Select a week in the volume chart"
              }
              stops={stops}
              selected={comparing ? selected % 4 : selected}
              select={(index) => select(comparing ? index + 4 : index)}
              series={series}
              step={metricInfo.step}
              axisLabel={(value) =>
                isTime ? `${value / 60}h` : `${value} ${metricInfo.unit}`
              }
              shadeLatest={!comparing}
            />
            <TraceLegend
              weeks={weeks}
              compare={comparing}
              time={isTime}
              live={Boolean(history)}
              hasGaps={!comparing && values.some((value) => value === null)}
              hasPlanGaps={
                !comparing && isTime && planned.some((value) => value === null)
              }
            />
          </div>
        )}
      </div>
      {(!comparing || comparison) && (
        <WeekEvidence
          week={weeks[selected]}
          previous={comparing ? weeks[selected % 4] : undefined}
          metric={metric}
          evidenceRef={evidenceRef}
          live={Boolean(history)}
          canOpenWeeklyPlan={canOpenWeeklyPlan}
        />
      )}
    </section>
  );
}

function WeekEvidence({
  week,
  previous,
  metric,
  evidenceRef,
  live,
  canOpenWeeklyPlan,
}: {
  live: boolean;
  canOpenWeeklyPlan: boolean;
  week: PerformanceWeek;
  previous?: PerformanceWeek;
  metric: VolumeMetric;
  evidenceRef: RefObject<HTMLDetailsElement | null>;
}) {
  const { recorded } = week;
  const selectedValue = recordedValue(week, metric);
  const planned = prescribedMinutes(week);
  const recent = valueLabel(selectedValue, metric);
  const comparison = previous
    ? valueLabel(recordedValue(previous, metric), metric)
    : null;
  return (
    <details className="progress-evidence" ref={evidenceRef}>
      <summary>
        <span className="progress-readout-date">
          {weekRange(week.weekStartDate)}
        </span>
        <span className="progress-readout-value is-recorded">
          <strong>{recent}</strong>
          <small>
            {previous ? "Latest block" : live ? "Observed" : "Recorded"}
          </small>
        </span>
        {previous ? (
          <span className="progress-readout-value">
            <strong>{comparison}</strong>
            <small>{weekRange(previous.weekStartDate)} · previous block</small>
          </span>
        ) : (
          metric === "durationMinutes" && (
            <span className="progress-readout-value is-prescribed">
              <strong>
                {planned === null ? "No plan" : formatDuration(planned)}
              </strong>
              <small>Prescribed</small>
            </span>
          )
        )}
        <span className="progress-readout-action">
          Week details <ChevronDown size={16} aria-hidden="true" />
        </span>
      </summary>
      <div className="progress-evidence-body">
        <div>
          <h3>Running evidence</h3>
          {recorded.availability !== "available" ? (
            <p>{recorded.reason}</p>
          ) : recorded.runCount === 0 ? (
            <p>
              {live
                ? "No eligible recordings for this week."
                : "Coverage confirmed. No runs recorded this week."}
            </p>
          ) : (
            <dl className="progress-evidence-facts">
              {recorded.volume && (
                <div>
                  <dt>Observed moving time</dt>
                  <dd>
                    {valueLabel(recorded.durationMinutes, "durationMinutes")} ·{" "}
                    {recorded.volume.runsWithMovingTime}/{recorded.runCount}{" "}
                    runs
                  </dd>
                </div>
              )}
              {(recorded.matchedMinutes !== null ||
                (live && recorded.additionalMinutes !== null)) && (
                <>
                  <div>
                    <dt>Matched to plan</dt>
                    <dd>
                      {valueLabel(recorded.matchedMinutes, "durationMinutes")}
                    </dd>
                  </div>
                  <div>
                    <dt>
                      {live ? "Without a plan match" : "Additional running"}
                    </dt>
                    <dd>
                      {valueLabel(
                        recorded.additionalMinutes,
                        "durationMinutes",
                      )}
                    </dd>
                  </div>
                </>
              )}
              <div>
                <dt>Distance</dt>
                <dd>
                  {valueLabel(recorded.distanceKm, "distanceKm")}
                  {recorded.volume &&
                    ` · ${recorded.volume.runsWithDistance}/${recorded.runCount} runs`}
                </dd>
              </div>
              <div>
                <dt>Recorded runs</dt>
                <dd>{recorded.runCount}</dd>
              </div>
            </dl>
          )}
          {recorded.availability === "available" && recorded.attribution && (
            <p>{recorded.attribution}</p>
          )}
          {week.plan && <Composition week={week} />}
        </div>
        <div>
          <h3 id="progress-session-evidence" tabIndex={-1}>
            Session evidence
          </h3>
          {week.plan?.length ? (
            <ul className="progress-sessions">
              {week.plan.map((run) => (
                <li key={run.day} id={`sample-run-${run.day}`} tabIndex={-1}>
                  <div className="progress-session-head">
                    <div>
                      <time>
                        {format(
                          addDays(weekDate(week.weekStartDate), run.day),
                          "EEE d MMM",
                        )}
                      </time>
                      <h4>{run.title || workoutLabels[run.type]}</h4>
                    </div>
                    <span>
                      {run.confirmation
                        ? confirmationLabels[run.confirmation]
                        : live
                          ? "No verified confirmation"
                          : "Unconfirmed"}
                    </span>
                  </div>
                  <p>
                    {formatDuration(run.plannedMinutes)} prescribed ·{" "}
                    {hasRecording(run)
                      ? run.recordedMinutes === undefined
                        ? "Matched · moving time unavailable"
                        : `${formatDuration(run.recordedMinutes)} matched`
                      : !live && recorded.availability === "available"
                        ? "No match"
                        : "Match unavailable"}
                  </p>
                  {!isExecutionEligible(run) ? (
                    <p>Execution verdicts do not apply to threshold tests.</p>
                  ) : run.progressSession ? (
                    <>
                      {run.progressSession.historicalExecution ? (
                        <>
                          <p>
                            Historical assessment ·{" "}
                            {format(
                              new Date(
                                run.progressSession.historicalExecution.evaluatedAt,
                              ),
                              "d MMM yyyy, HH:mm",
                            )}
                            . Current validity is unverified.
                          </p>
                          {run.progressSession.historicalExecution.status ===
                          "HISTORICAL_VERDICT" ? (
                            <dl>
                              {dimensions.map((dimension) => (
                                <div key={dimension}>
                                  <dt>{dimension}</dt>
                                  <dd>
                                    {verdictLabels[runVerdict(run, dimension)]}
                                  </dd>
                                </div>
                              ))}
                            </dl>
                          ) : (
                            <p>Insufficient evidence at assessment.</p>
                          )}
                        </>
                      ) : (
                        <p>No historical assessment available.</p>
                      )}
                    </>
                  ) : run.evaluation?.status === "EVALUATED" ? (
                    <dl>
                      {dimensions.map((dimension) => (
                        <div key={dimension}>
                          <dt>{dimension}</dt>
                          <dd>{verdictLabels[runVerdict(run, dimension)]}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    hasRecording(run) && (
                      <p>Comparable execution feedback is unavailable.</p>
                    )
                  )}
                  {canOpenWeeklyPlan && run.progressSession && (
                    <Link
                      className="progress-link"
                      to={`/portal?view=plan&week=${week.weekStartDate}&date=${run.progressSession.date}`}
                    >
                      Open in Weekly Plan{" "}
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p>
              {week.plan
                ? "No running sessions prescribed this week."
                : "No plan for the selected week."}
            </p>
          )}
        </div>
      </div>
    </details>
  );
}

function Composition({ week }: { week: PerformanceWeek }) {
  if (!week.plan) return null;
  const minutes = prescribedMinutes(week);
  return (
    <div className="progress-composition">
      <h3 id="progress-mix-evidence" tabIndex={-1}>
        Prescribed training mix
      </h3>
      <ul>
        {workoutTypes.map((type) => {
          const runs = week.plan.filter((run) => run.type === type);
          if (!runs.length) return null;
          const composition = week.progressPlan?.composition.find(
            (entry) => entry.type === type,
          );
          const time =
            composition?.prescribedMinutes ??
            runs.reduce((sum, run) => sum + run.plannedMinutes, 0);
          return (
            <li key={type}>
              <span>{workoutLabels[type]}</span>
              <span className="progress-mix-track" aria-hidden="true">
                <i
                  style={{ width: `${minutes ? (time / minutes) * 100 : 0}%` }}
                />
              </span>
              <strong>{formatDuration(time)}</strong>
              <small>
                {composition?.confirmedCount ?? runs.filter(isConfirmed).length}
                /{composition?.prescribedCount ?? runs.length} confirmed
                {week.recorded.availability === "available"
                  ? ` · ${composition?.matchedCount ?? runs.filter(hasRecording).length} matched`
                  : " · Match unavailable"}
              </small>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function longRunGap(week: PerformanceWeek) {
  if (!week.plan) return "No plan";
  if (week.plan.some((run) => run.type === "LONG_RUN" && hasRecording(run)))
    return "Moving time unavailable";
  if (week.recorded.availability !== "available")
    return "Match evidence unavailable";
  return "No matched long run";
}

function LongRuns({
  weeks,
  selected,
  select,
  history,
}: WeekSelection & { history?: ProgressHistory }) {
  const runs = history
    ? weeks.map((week) =>
        week.plan?.find(
          (run) => run.type === "LONG_RUN" && run.recordedMinutes !== undefined,
        ),
      )
    : weeks.map(matchedLongRun);
  const recorded = runs.map((run) => run?.recordedMinutes ?? null);
  const first = recorded.findIndex((value) => value !== null);
  const hasMatchedRun = first !== -1 || (history && weeks.some(matchedLongRun));
  const last = recorded.reduce(
    (index, value, slot) => (value === null ? index : slot),
    -1,
  );
  const latest = recorded[last];
  const change = first === -1 ? 0 : latest - recorded[first];
  const selectedRun = runs[selected];
  const comparison = history?.matchedLongRunChange;
  const recordings =
    history?.weeks.flatMap((week) => week.recorded?.recordings ?? []) ?? [];
  const firstObservation = recordings.find(
    ({ id }) => id === comparison?.firstRecordingId,
  );
  const latestObservation = recordings.find(
    ({ id }) => id === comparison?.latestRecordingId,
  );

  return (
    <section className="progress-long" aria-labelledby="progress-long">
      <div className="progress-long-copy">
        <h2 id="progress-long">Long-run development</h2>
        <p className="progress-long-caption">
          Recorded time for matched, prescribed long runs.
        </p>
        {!hasMatchedRun ? (
          <p>No matched long-run evidence in this period.</p>
        ) : history ? (
          comparison &&
          firstObservation?.movingSeconds != null &&
          latestObservation?.movingSeconds != null ? (
            <>
              <dl className="progress-long-pair">
                <div>
                  <dt>
                    First matched ·{" "}
                    {format(weekDate(comparison.firstDate), "d MMM")}
                  </dt>
                  <dd>{formatDuration(firstObservation.movingSeconds / 60)}</dd>
                </div>
                <ArrowRight size={19} aria-hidden="true" />
                <div>
                  <dt>
                    Latest matched ·{" "}
                    {format(weekDate(comparison.latestDate), "d MMM")}
                  </dt>
                  <dd>
                    {formatDuration(latestObservation.movingSeconds / 60)}
                  </dd>
                </div>
              </dl>
              <p className="progress-long-change">
                {comparison.changeSeconds > 0
                  ? "+"
                  : comparison.changeSeconds < 0
                    ? "−"
                    : ""}
                {formatDuration(Math.abs(comparison.changeSeconds) / 60)} in
                observed moving time
              </p>
            </>
          ) : (
            <p>Comparable moving times are unavailable for this period.</p>
          )
        ) : (
          <>
            <dl className="progress-long-pair">
              {last > first && (
                <>
                  <div>
                    <dt>First matched</dt>
                    <dd>{formatDuration(recorded[first])}</dd>
                  </div>
                  <ArrowRight size={19} aria-hidden="true" />
                </>
              )}
              <div>
                <dt>{last === first ? "One matched run" : "Latest matched"}</dt>
                <dd>{formatDuration(latest)}</dd>
              </div>
            </dl>
            {last > first && change !== 0 && (
              <p className="progress-long-change">
                {change > 0 ? "+" : "−"}
                {formatDuration(Math.abs(change))} from{" "}
                {format(
                  addDays(
                    weekDate(weeks[first].weekStartDate),
                    runs[first].day,
                  ),
                  "d MMM",
                )}{" "}
                to{" "}
                {format(
                  addDays(weekDate(weeks[last].weekStartDate), runs[last].day),
                  "d MMM",
                )}
              </p>
            )}
          </>
        )}
      </div>
      {first !== -1 && (
        <div className="progress-long-main">
          <ProgressTrace
            name="Select a week in long-run progression"
            stops={weeks.map((week, index) => ({
              ...stopDate(week),
              description: `${weekRange(week.weekStartDate)}. ${recorded[index] === null ? longRunGap(week) : `${formatDuration(recorded[index])} matched long run.`}`,
            }))}
            selected={selected}
            select={select}
            series={[{ kind: "long-run", values: recorded }]}
            step={30}
            axisLabel={formatDuration}
          />
          <p className="progress-long-detail" aria-live="polite">
            {recorded.some((value) => value === null) && (
              <span className="progress-long-gap-key">
                <i aria-hidden="true" />
                No long-run evidence
              </span>
            )}
            <span>{weekRange(weeks[selected].weekStartDate)}</span>
            {selectedRun ? (
              <>
                <strong>
                  {formatDuration(selectedRun.recordedMinutes)} recorded
                </strong>
                <span>
                  {formatDuration(selectedRun.plannedMinutes)} prescribed
                </span>
              </>
            ) : (
              <strong>{longRunGap(weeks[selected])}</strong>
            )}
          </p>
        </div>
      )}
    </section>
  );
}

function Rhythm({
  weeks,
  selected,
  select,
  live,
}: WeekSelection & { live: boolean }) {
  const total = summarizeHistory(weeks);
  const planWeeks = weeks.filter(({ plan }) => plan !== null).length;
  return (
    <section className="progress-rhythm" aria-labelledby="progress-rhythm">
      <details>
        <summary>
          <h2 id="progress-rhythm">Training rhythm</h2>
          <span className="progress-period-stat">
            {live && planWeeks === 0 ? (
              "No saved plans"
            ) : (
              <>
                <strong>
                  {total.confirmed} / {total.planned}
                </strong>{" "}
                runs confirmed
              </>
            )}
            {live && planWeeks > 0 && planWeeks < weeks.length && (
              <small className="progress-confirmation-note">
                From {planWeeks} of {weeks.length} weeks with plans
              </small>
            )}
            {weeks.some(
              ({ recorded }) => recorded.availability === "restricted",
            ) && (
              <small className="progress-confirmation-note">
                Only manual confirmations are visible
              </small>
            )}
          </span>
          <ChevronDown size={18} aria-hidden="true" />
        </summary>
        <div
          className="progress-rhythm-grid"
          role="group"
          aria-label="Weekly plan completion"
        >
          {weeks.map((week, index) => {
            const counts = completionForWeek(week);
            return (
              <ProgressWeekButton
                key={week.weekStartDate}
                active={selected === index}
                index={index}
                count={weeks.length}
                select={select}
                description={`${weekRange(week.weekStartDate)}. ${
                  week.plan
                    ? `${counts.confirmed} of ${counts.planned} confirmed. ${statuses
                        .filter(({ id }) => counts[id])
                        .map(
                          ({ id, label }) =>
                            `${counts[id]} ${label.toLowerCase()}`,
                        )
                        .join(", ")}`
                    : "No plan"
                }`}
              >
                <span className="progress-rhythm-days" aria-hidden="true">
                  {week.plan ? (
                    Array.from({ length: 7 }, (_, day) => {
                      const run = week.plan.find((item) => item.day === day);
                      const state = run ? completionKind(week, run) : "rest";
                      return <i key={day} className={`is-${state}`} />;
                    })
                  ) : (
                    <i className="is-no-plan" />
                  )}
                </span>
                <span aria-hidden="true">
                  {format(weekDate(week.weekStartDate), "d MMM")}
                </span>
              </ProgressWeekButton>
            );
          })}
        </div>
        <ul className="progress-rhythm-key">
          {statuses
            .filter(({ id }) => total[id] > 0)
            .map(({ id, label }) => (
              <li key={id}>
                <i className={`is-${id}`} />
                {label}
              </li>
            ))}
          {weeks.some(({ plan }) => plan === null) && (
            <li>
              <i className="is-no-plan" aria-hidden="true" />
              No plan
            </li>
          )}
        </ul>
      </details>
    </section>
  );
}

function Observations({
  weeks,
  revealEvidence,
}: {
  weeks: PerformanceWeek[];
  revealEvidence: (index: number, day: number) => void;
}) {
  const easy = executionForWeeks(weeks).evaluated.filter(
    ({ run }) =>
      run.type === "EASY" &&
      !["UNKNOWN", "NOT_APPLICABLE"].includes(runVerdict(run, "Intensity")),
  );
  const high = easy.filter(
    ({ run }) => runVerdict(run, "Intensity") === "TOO_HIGH",
  );
  if (high.length < 2) return null;
  return (
    <section
      className="progress-observation"
      aria-labelledby="progress-observation"
    >
      <div>
        <h2 id="progress-observation">Easy runs above target</h2>
        <p>
          {high.length} of {easy.length} easy runs with intensity feedback were
          above target.
        </p>
      </div>
      <div>
        <p>Check the effort target before your next easy run.</p>
        <ul aria-label="Session evidence dates">
          {high.map(({ week, run }) => (
            <li key={`${week.weekStartDate}-${run.day}`}>
              <button
                type="button"
                className="progress-link"
                onClick={() => revealEvidence(weeks.indexOf(week), run.day)}
              >
                {format(
                  addDays(weekDate(week.weekStartDate), run.day),
                  "d MMM",
                )}{" "}
                <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export default function PerformanceDashboard({
  weeks,
  onExplore,
  history,
  canOpenWeeklyPlan = false,
}: {
  history?: ProgressHistory;
  canOpenWeeklyPlan?: boolean;
  weeks: PerformanceWeek[];
  onExplore?: () => void;
}) {
  const [selected, setSelected] = useState(weeks.length - 1);
  const [metric, setMetric] = useState<VolumeMetric>("durationMinutes");
  const [view, setChartView] = useState<ChartView>("timeline");
  const evidenceRef = useRef<HTMLDetailsElement>(null);

  function setView(next: ChartView) {
    if (next === "compare") setSelected((index) => (index % 4) + 4);
    setChartView(next);
  }
  function select(index: number) {
    if (index < 4) setChartView("timeline");
    setSelected(index);
  }

  function revealEvidence(index: number, section: number | "mix" | "sessions") {
    setChartView("timeline");
    select(index);
    requestAnimationFrame(() => {
      const evidence = evidenceRef.current;
      if (!evidence) return;
      evidence.open = true;
      const id =
        typeof section === "number"
          ? `sample-run-${section}`
          : `progress-${section === "mix" ? "mix" : "session"}-evidence`;
      const target = evidence.querySelector<HTMLElement>(`#${id}`);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView?.({ block: "nearest" });
    });
  }

  if (
    weeks.every(
      ({ plan, recorded }) =>
        plan === null &&
        (history
          ? recorded.availability !== "available"
          : recorded.availability === "missing"),
    )
  ) {
    return (
      <section className="progress-state progress-shell">
        <h2>
          {history
            ? "No training history available"
            : "Your history starts here"}
        </h2>
        <p>
          {history
            ? activityMessages[history.recordedActivityAvailability]
            : "Completed weeks appear as plans and recorded runs become available."}
        </p>
        {onExplore && (
          <button className="progress-link" type="button" onClick={onExplore}>
            Explore sample history{" "}
            <ArrowDownRight size={16} aria-hidden="true" />
          </button>
        )}
        {history?.recordedActivityAvailability === "NO_CONNECTED_SOURCE" && (
          <Link className="progress-link" to="/portal?view=connect">
            Connect a training source
          </Link>
        )}
      </section>
    );
  }

  return (
    <>
      <div className="progress-night">
        <div className="progress-shell">
          <TrainingProgression
            weeks={weeks}
            selected={selected}
            select={setSelected}
            view={view}
            setView={setView}
            metric={metric}
            setMetric={setMetric}
            evidenceRef={evidenceRef}
            history={history}
            canOpenWeeklyPlan={canOpenWeeklyPlan}
          />
          <span className="sr-only" aria-live="polite">
            {weekRange(weeks[selected].weekStartDate)} selected.
          </span>
        </div>
      </div>
      <div className="progress-shell progress-paper">
        <div className="progress-training-detail">
          <LongRuns
            weeks={weeks}
            selected={selected}
            select={select}
            history={history}
          />
          {!history && (
            <Observations weeks={weeks} revealEvidence={revealEvidence} />
          )}
        </div>
        <div className="progress-analysis-pair">
          <TrainingComposition
            weeks={weeks}
            selected={selected}
            select={select}
            openWeek={() => revealEvidence(selected, "mix")}
          />
          <WorkoutExecution
            weeks={weeks}
            selected={selected}
            select={select}
            openWeek={() => revealEvidence(selected, "sessions")}
            availability={history?.executionAvailability}
          />
        </div>
        <Rhythm
          weeks={weeks}
          selected={selected}
          select={select}
          live={Boolean(history)}
        />
        {!history && (
          <details className="progress-future">
            <summary>
              <span>
                <strong>Performance evidence</strong>
                <small>Comparable timed results needed</small>
              </span>
              <ChevronDown size={18} aria-hidden="true" />
            </summary>
            <p>
              <strong>Future concept.</strong> Show change between timed races
              or time trials over the same verified distance, using reliable
              timing and comparable courses and conditions.
            </p>
          </details>
        )}
      </div>
    </>
  );
}

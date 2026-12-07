import { useRef, useState, type CSSProperties, type RefObject } from "react";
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
  dimensions,
  executionForWeeks,
  formatDuration,
  hasRecording,
  matchedLongRun,
  metricValue,
  prescribedMinutes,
  recordedValue,
  runVerdict,
  summarizeHistory,
  weekDate,
  weekRange,
  workoutTypes,
  type PerformanceWeek,
  type VolumeMetric,
} from "./performance-data";
import ProgressTrace, {
  ProgressWeekButton,
  type TraceSeries,
} from "./ProgressTrace";

const metrics = [
  { id: "durationMinutes", label: "Time", unit: "h", step: 60 },
  { id: "distanceKm", label: "Distance", unit: "km", step: 10 },
  { id: "runCount", label: "Runs", unit: "runs", step: 2 },
] as const;

const statuses = [
  { id: "matched", label: "Confirmed match" },
  { id: "manual", label: "Manual only" },
  { id: "unconfirmed", label: "Unconfirmed match" },
  { id: "neither", label: "Neither" },
  { id: "unknown", label: "Match unavailable" },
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

function BlockSummary({
  weeks,
  metric,
}: {
  weeks: PerformanceWeek[];
  metric: (typeof metrics)[number];
}) {
  const comparison = compareFourWeeks(weeks, metric.id);
  if (!comparison) {
    return (
      <p className="progress-comparison-note">
        Eight weeks of recorded {metric.label.toLowerCase()} needed to compare
        blocks.
      </p>
    );
  }
  const { previous, latest } = comparison;
  const delta = previous ? ((latest - previous) / previous) * 100 : null;
  const change =
    previous === latest
      ? "No change"
      : delta === null
        ? `+${metricValue(latest, metric.id)}`
        : `${delta > 0 ? "+" : "−"}${Math.abs(delta) < 1 ? "<1" : Math.round(Math.abs(delta))}%`;
  return (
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
          Latest 4 weeks<span className="sr-only">, {blockName(weeks, 4)}</span>
        </dt>
        <dd>{metricValue(latest, metric.id)}</dd>
      </div>
      <div className="progress-change">
        <dt>
          {metric.id === "runCount"
            ? "Run count"
            : `Recorded ${metric.label.toLowerCase()}`}
        </dt>
        <dd>{change}</dd>
      </div>
    </dl>
  );
}

function TraceLegend({
  weeks,
  compare,
  time,
  hasGaps,
  hasPlanGaps,
}: {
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
        {compare ? `Latest · ${blockName(weeks, 4)}` : "Recorded"}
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
}: WeekSelection & {
  view: ChartView;
  setView: (view: ChartView) => void;
  metric: VolumeMetric;
  setMetric: (metric: VolumeMetric) => void;
  evidenceRef: RefObject<HTMLDetailsElement>;
}) {
  const timelineControl = useRef<HTMLButtonElement>(null);
  const metricInfo = metrics.find(({ id }) => id === metric);
  const isTime = metric === "durationMinutes";
  const values = weeks.map((item) => recordedValue(item, metric));
  const planned = weeks.map(prescribedMinutes);
  const comparison = compareFourWeeks(weeks, metric);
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
      description: `${weekRange(week.weekStartDate)}. ${value === null ? "Recorded data unavailable" : `${metricValue(value, metric)} recorded`}.${isTime ? (planned[index] === null ? " No plan for this week." : ` ${formatDuration(planned[index])} prescribed.`) : ""}`,
    };
  });

  return (
    <section
      className="progress-progression"
      aria-labelledby="progress-progression"
    >
      <div className="progress-progression-head">
        <h2 id="progress-progression">Training progression</h2>
        <BlockSummary weeks={weeks} metric={metricInfo} />
      </div>
      <div className="progress-chart-tools">
        <div className="progress-segments" role="group" aria-label="Chart view">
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
        <>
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
              hasGaps={!comparing && values.some((value) => value === null)}
              hasPlanGaps={
                !comparing && isTime && planned.some((value) => value === null)
              }
            />
          </div>
          <WeekEvidence
            week={weeks[selected]}
            previous={comparing ? weeks[selected % 4] : undefined}
            metric={metric}
            evidenceRef={evidenceRef}
          />
        </>
      )}
    </section>
  );
}

function WeekEvidence({
  week,
  previous,
  metric,
  evidenceRef,
}: {
  week: PerformanceWeek;
  previous?: PerformanceWeek;
  metric: VolumeMetric;
  evidenceRef: RefObject<HTMLDetailsElement>;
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
          <small>{previous ? "Latest block" : "Recorded"}</small>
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
            <p>Coverage confirmed. No runs recorded this week.</p>
          ) : (
            <dl className="progress-evidence-facts">
              {recorded.matchedMinutes !== null && (
                <>
                  <div>
                    <dt>Matched to plan</dt>
                    <dd>{formatDuration(recorded.matchedMinutes)}</dd>
                  </div>
                  <div>
                    <dt>Additional running</dt>
                    <dd>{formatDuration(recorded.additionalMinutes)}</dd>
                  </div>
                </>
              )}
              <div>
                <dt>Distance</dt>
                <dd>{valueLabel(recorded.distanceKm, "distanceKm")}</dd>
              </div>
              <div>
                <dt>Recorded runs</dt>
                <dd>{recorded.runCount}</dd>
              </div>
            </dl>
          )}
          {week.plan && <Composition week={week} />}
        </div>
        <div>
          <h3>Session evidence</h3>
          {week.plan ? (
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
                      <h4>{run.type}</h4>
                    </div>
                    <span>{run.confirmed ? "Confirmed" : "Unconfirmed"}</span>
                  </div>
                  <p>
                    {formatDuration(run.plannedMinutes)} prescribed ·{" "}
                    {hasRecording(run)
                      ? `${formatDuration(run.recordedMinutes)} matched`
                      : recorded.availability === "available"
                        ? "No match"
                        : "Match unavailable"}
                  </p>
                  {run.evaluation ? (
                    <dl>
                      {dimensions.map((dimension) => (
                        <div key={dimension}>
                          <dt>{dimension}</dt>
                          <dd>{runVerdict(run, dimension)}</dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    hasRecording(run) && (
                      <p>Comparable execution feedback is unavailable.</p>
                    )
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p>No plan for the selected week.</p>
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
      <h3>Prescribed training mix</h3>
      <ul>
        {workoutTypes.map((type) => {
          const runs = week.plan.filter((run) => run.type === type);
          if (!runs.length) return null;
          const time = runs.reduce((sum, run) => sum + run.plannedMinutes, 0);
          return (
            <li key={type}>
              <span>{type}</span>
              <span className="progress-mix-track" aria-hidden="true">
                <i style={{ width: `${(time / minutes) * 100}%` }} />
              </span>
              <strong>{formatDuration(time)}</strong>
              <small>
                {runs.filter((run) => run.confirmed).length}/{runs.length}{" "}
                confirmed
                {week.recorded.availability === "available"
                  ? ` · ${runs.filter(hasRecording).length} matched`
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
  if (week.recorded.availability !== "available")
    return "Match evidence unavailable";
  return "No matched long run";
}

function LongRuns({ weeks, selected, select }: WeekSelection) {
  const runs = weeks.map(matchedLongRun);
  const recorded = runs.map((run) => run?.recordedMinutes ?? null);
  const first = recorded.findIndex((value) => value !== null);
  const last = recorded.reduce(
    (index, value, slot) => (value === null ? index : slot),
    -1,
  );
  const latest = recorded[last];
  const change = latest - recorded[first];
  const selectedRun = runs[selected];

  return (
    <section className="progress-long" aria-labelledby="progress-long">
      <div className="progress-long-copy">
        <h2 id="progress-long">Long-run development</h2>
        <p className="progress-long-caption">
          Recorded time for matched, prescribed long runs.
        </p>
        {first === -1 ? (
          <p>No matched long-run evidence in this period.</p>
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

function Rhythm({ weeks, selected, select }: WeekSelection) {
  const total = summarizeHistory(weeks);
  return (
    <section className="progress-rhythm" aria-labelledby="progress-rhythm">
      <h2 id="progress-rhythm">Training rhythm</h2>
      <p className="progress-period-stat">
        <strong>
          {total.confirmed} / {total.planned}
        </strong>{" "}
        runs confirmed
      </p>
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
                    const state = !run
                      ? "rest"
                      : week.recorded.availability !== "available"
                        ? "unknown"
                        : hasRecording(run)
                          ? run.confirmed
                            ? "matched"
                            : "unconfirmed"
                          : run.confirmed
                            ? "manual"
                            : "neither";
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
      </ul>
    </section>
  );
}

function Execution({
  weeks,
  openWeek,
}: {
  weeks: PerformanceWeek[];
  openWeek: () => void;
}) {
  const { eligible, evaluated, verdicts } = executionForWeeks(weeks);
  return (
    <section
      className="progress-execution"
      aria-labelledby="progress-execution"
    >
      <h2 id="progress-execution">Workout execution</h2>
      {!eligible.length ? (
        <p>Execution feedback is unavailable in this period.</p>
      ) : (
        <>
          <p className="progress-period-stat">
            <strong>
              {evaluated.length} / {eligible.length}
            </strong>{" "}
            matched runs reviewed
            <span className="sr-only"> among runs eligible for evaluation</span>
          </p>
          <dl className="progress-verdicts">
            {verdicts.map(({ dimension, onTarget, known, unknown }) => (
              <div key={dimension}>
                <dt>{dimension}</dt>
                <dd>
                  <strong>{known > 0 ? `${onTarget}/${known}` : "—"}</strong> on
                  target{unknown > 0 && <small> · {unknown} unknown</small>}
                </dd>
                <span
                  className="progress-verdict-rail"
                  aria-hidden="true"
                  style={
                    {
                      "--known": known,
                      "--target": onTarget,
                      "--unknown": unknown,
                    } as CSSProperties
                  }
                >
                  <i />
                  <i />
                  <i />
                </span>
              </div>
            ))}
          </dl>
          <button
            type="button"
            className="progress-link progress-feedback-link"
            onClick={openWeek}
          >
            Selected week’s feedback{" "}
            <ArrowUpRight size={15} aria-hidden="true" />
          </button>
        </>
      )}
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
      run.type === "Easy" &&
      !["Not enough data", "Not applicable"].includes(
        runVerdict(run, "Intensity"),
      ),
  );
  const high = easy.filter(
    ({ run }) => runVerdict(run, "Intensity") === "Higher than planned",
  );
  if (high.length < 2) return null;
  return (
    <section
      className="progress-observation"
      aria-labelledby="progress-observation"
    >
      <div>
        <h2 id="progress-observation">Easy days ran harder</h2>
        <p>
          {high.length} of {easy.length} easy runs with intensity feedback were
          above target.
        </p>
      </div>
      <div>
        <p>Check the effort target before your next easy run.</p>
        <ul aria-label="Easy runs above target">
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
}: {
  weeks: PerformanceWeek[];
  onExplore: () => void;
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

  function revealEvidence(index: number, day?: number) {
    setChartView("timeline");
    select(index);
    requestAnimationFrame(() => {
      const evidence = evidenceRef.current;
      if (!evidence) return;
      evidence.open = true;
      const target =
        day === undefined
          ? evidence.querySelector("summary")
          : evidence.querySelector<HTMLElement>(`#sample-run-${day}`);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView?.({ block: "nearest" });
    });
  }

  if (
    weeks.every(
      ({ plan, recorded }) => !plan && recorded.availability === "missing",
    )
  ) {
    return (
      <section className="progress-state progress-shell">
        <h2>Your history starts here</h2>
        <p>
          Completed weeks appear as plans and recorded runs become available.
        </p>
        <button className="progress-link" type="button" onClick={onExplore}>
          Explore sample history <ArrowDownRight size={16} aria-hidden="true" />
        </button>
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
          />
          <span className="sr-only" aria-live="polite">
            {weekRange(weeks[selected].weekStartDate)} selected.
          </span>
        </div>
      </div>
      <div className="progress-shell progress-paper">
        <LongRuns weeks={weeks} selected={selected} select={select} />
        <Observations weeks={weeks} revealEvidence={revealEvidence} />
        <div className="progress-training-detail">
          <Rhythm weeks={weeks} selected={selected} select={select} />
          <Execution weeks={weeks} openWeek={() => revealEvidence(selected)} />
        </div>
        <details className="progress-future">
          <summary>
            <span>
              <strong>Performance evidence</strong>
              <small>Comparable timed results needed</small>
            </span>
            <ChevronDown size={18} aria-hidden="true" />
          </summary>
          <p>
            <strong>Future concept.</strong> Show change between timed races or
            time trials over the same verified distance, using reliable timing
            and comparable courses and conditions.
          </p>
        </details>
      </div>
    </>
  );
}

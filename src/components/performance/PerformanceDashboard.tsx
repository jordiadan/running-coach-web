import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import { addDays, format } from "date-fns";
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Minus,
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
  runVerdict,
  summarizeHistory,
  weekDate,
  weekRange,
  workoutTypes,
  type PerformanceWeek,
  type VolumeMetric,
} from "./performance-data";

const metrics = [
  { id: "durationMinutes", label: "Time", step: 60 },
  { id: "distanceKm", label: "Distance", step: 10 },
  { id: "runCount", label: "Runs", step: 2 },
] as const;

const statuses = [
  { id: "matched", label: "Confirmed and matched" },
  { id: "manual", label: "Manual only" },
  { id: "unconfirmed", label: "Matched, unconfirmed" },
  { id: "neither", label: "Neither" },
  { id: "unknown", label: "Match status unavailable" },
] as const;

function metricReading(week: PerformanceWeek, metric: VolumeMetric) {
  return week.recorded.availability === "available"
    ? week.recorded[metric]
    : null;
}

function trackStyle(percent: number) {
  return { "--value": `${percent}%` } as CSSProperties;
}

function handleWeekKeys(
  event: KeyboardEvent<HTMLButtonElement>,
  index: number,
  last: number,
  select: (index: number) => void,
) {
  const destinations = {
    ArrowLeft: index - 1,
    ArrowRight: index + 1,
    Home: 0,
    End: last,
  };
  if (!(event.key in destinations)) return;
  event.preventDefault();
  const next = Math.max(0, Math.min(last, destinations[event.key]));
  const buttons =
    event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>(
      "button",
    );
  select(next);
  buttons?.[next]?.focus();
}

function VolumePlot({
  weeks,
  selected,
  metric,
  select,
}: {
  weeks: PerformanceWeek[];
  selected: number;
  metric: VolumeMetric;
  select: (index: number) => void;
}) {
  const step = metrics.find(({ id }) => id === metric).step;
  const highest = Math.max(
    step * 3,
    ...weeks.map((week) =>
      Math.max(
        metricReading(week, metric) ?? 0,
        metric === "durationMinutes" ? (prescribedMinutes(week) ?? 0) : 0,
      ),
    ),
  );
  const top = Math.ceil(highest / step) * step;
  const ticks = Array.from(
    { length: top / step + 1 },
    (_, index) => top - index * step,
  );
  const position = (value: number) => (value / top) * 100;
  const unit = { durationMinutes: "h", distanceKm: "km", runCount: "runs" }[
    metric
  ];

  return (
    <div className="progress-plot">
      <div className="progress-gridlines" aria-hidden="true">
        {ticks.map((tick) => (
          <div key={tick} style={trackStyle(position(tick))}>
            <span>
              {metric === "durationMinutes" ? tick / 60 : tick}
              {tick === top && ` ${unit}`}
            </span>
          </div>
        ))}
      </div>
      <div
        role="group"
        aria-label="Select a week in the volume chart"
        className="progress-columns"
      >
        {weeks.map((week, index) => {
          const value = metricReading(week, metric);
          const planned =
            metric === "durationMinutes" ? prescribedMinutes(week) : null;
          const additional =
            metric === "durationMinutes" &&
            week.recorded.availability === "available"
              ? week.recorded.additionalMinutes
              : null;
          const date = weekDate(week.weekStartDate);
          return (
            <button
              type="button"
              key={week.weekStartDate}
              className="progress-column"
              aria-pressed={selected === index}
              tabIndex={selected === index ? 0 : -1}
              aria-label={`${weekRange(week.weekStartDate)}. ${value === null ? "Recorded data unavailable" : `${metricValue(value, metric)} recorded`}.${planned === null ? "" : ` ${formatDuration(planned)} prescribed.`}`}
              onClick={() => select(index)}
              onKeyDown={(event) =>
                handleWeekKeys(event, index, weeks.length - 1, select)
              }
            >
              <span className="progress-bar-slot" aria-hidden="true">
                <span className="progress-guide" />
                {value === null ? (
                  <span className="progress-gap">
                    <Minus />
                  </span>
                ) : (
                  <span
                    className="progress-bar"
                    data-zero={value === 0}
                    style={trackStyle(position(value))}
                  >
                    {additional > 0 && (
                      <span
                        className="progress-bar-extra"
                        style={trackStyle((additional / value) * 100)}
                      />
                    )}
                  </span>
                )}
                {planned !== null && (
                  <span
                    className="progress-prescribed"
                    style={trackStyle(position(planned))}
                  />
                )}
              </span>
              <span className="progress-date" aria-hidden="true">
                <span>{format(date, "d")}</span>
                <span>{format(date, "MMM")}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function WeekReadout({
  week,
  metric,
  selected,
  last,
  select,
  onEvidence,
}: {
  week: PerformanceWeek;
  metric: VolumeMetric;
  selected: number;
  last: number;
  select: (index: number) => void;
  onEvidence: () => void;
}) {
  const { recorded } = week;
  const value = metricReading(week, metric);
  const planned = prescribedMinutes(week);
  const completion = completionForWeek(week);
  return (
    <section className="progress-readout" aria-labelledby="progress-week">
      <div className="progress-readout-heading">
        <h2 id="progress-week">{weekRange(week.weekStartDate)}</h2>
        <div className="progress-arrows">
          <button
            type="button"
            aria-label="Previous week"
            disabled={selected === 0}
            onClick={() => select(selected - 1)}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label="Next week"
            disabled={selected === last}
            onClick={() => select(selected + 1)}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>
      <div
        className="progress-readout-update"
        key={`${week.weekStartDate}-${metric}`}
      >
        <dl className="progress-measures">
          <div>
            <dt>
              {metric === "durationMinutes"
                ? "Recorded time"
                : metric === "distanceKm"
                  ? "Recorded distance"
                  : "Recorded runs"}
            </dt>
            <dd>
              {value === null ? "Unavailable" : metricValue(value, metric)}
            </dd>
          </div>
          {metric === "durationMinutes" && (
            <div>
              <dt>Prescribed time</dt>
              <dd>{planned === null ? "No plan" : formatDuration(planned)}</dd>
            </div>
          )}
        </dl>
        {recorded.availability !== "available" ? (
          <p className="progress-readout-note">{recorded.reason}</p>
        ) : value === null ? (
          <p className="progress-readout-note">
            Some recorded runs are missing distance.
          </p>
        ) : recorded.runCount === 0 ? (
          <p className="progress-readout-note">
            Coverage confirmed. No runs recorded this week.
          </p>
        ) : planned === null ? (
          <p className="progress-readout-note">
            No plan for this week. A matched breakdown is unavailable.
          </p>
        ) : null}
        {recorded.availability === "available" &&
          metric === "durationMinutes" &&
          recorded.matchedMinutes !== null && (
            <dl className="progress-breakdown">
              <div>
                <dt>
                  <i className="progress-key is-recorded" />
                  Matched to plan
                </dt>
                <dd>{formatDuration(recorded.matchedMinutes)}</dd>
              </div>
              <div>
                <dt>
                  <i className="progress-key is-extra" />
                  Additional running
                </dt>
                <dd>{formatDuration(recorded.additionalMinutes)}</dd>
              </div>
            </dl>
          )}
        {recorded.availability === "available" &&
          metric !== "durationMinutes" && (
            <dl className="progress-breakdown">
              {metrics
                .filter(({ id }) => id !== metric)
                .map(({ id, label }) => (
                  <div key={id}>
                    <dt>Recorded {label.toLowerCase()}</dt>
                    <dd>
                      {recorded[id] === null
                        ? "Unavailable"
                        : metricValue(recorded[id], id)}
                    </dd>
                  </div>
                ))}
            </dl>
          )}
      </div>
      {week.plan && (
        <button
          className="progress-text-link"
          type="button"
          onClick={onEvidence}
        >
          {completion.confirmed} of {completion.planned} runs confirmed{" "}
          <ArrowDownRight size={17} aria-hidden="true" />
        </button>
      )}
    </section>
  );
}

function Consistency({
  weeks,
  selected,
  select,
}: {
  weeks: PerformanceWeek[];
  selected: number;
  select: (index: number) => void;
}) {
  const total = summarizeHistory(weeks);
  return (
    <section
      className="progress-section progress-consistency"
      aria-labelledby="progress-consistency"
    >
      <div className="progress-section-heading">
        <h2 id="progress-consistency">Training consistency</h2>
        <p>
          Confirmed runs across {weeks.filter((week) => week.plan).length} weeks
          with a plan.
        </p>
      </div>
      <div className="progress-consistency-body">
        <p className="progress-fraction">
          <strong>{total.confirmed}</strong>
          <span> / {total.planned} confirmed</span>
        </p>
        <div
          className="progress-tape"
          role="group"
          aria-label="Weekly plan completion"
        >
          {weeks.map((week, index) => {
            const counts = completionForWeek(week);
            return (
              <button
                type="button"
                key={week.weekStartDate}
                tabIndex={index === selected ? 0 : -1}
                aria-pressed={index === selected}
                aria-label={`${weekRange(week.weekStartDate)}. ${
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
                onKeyDown={(event) =>
                  handleWeekKeys(event, index, weeks.length - 1, select)
                }
                onClick={() => select(index)}
              >
                <span className="progress-tape-marks" aria-hidden="true">
                  {week.plan ? (
                    statuses.flatMap(({ id }) =>
                      Array.from({ length: counts[id] }, (_, slot) => (
                        <i
                          className={`progress-mark is-${id}`}
                          key={`${id}-${slot}`}
                        >
                          {id === "matched" ||
                          id === "manual" ||
                          (id === "unknown" && slot < counts.confirmed) ? (
                            <Check />
                          ) : null}
                        </i>
                      )),
                    )
                  ) : (
                    <Minus size={16} />
                  )}
                </span>
                <span className="progress-week-short" aria-hidden="true">
                  {format(weekDate(week.weekStartDate), "d MMM")}
                </span>
              </button>
            );
          })}
        </div>
        <ul className="progress-status-key">
          {statuses.map(
            ({ id, label }) =>
              total[id] > 0 && (
                <li key={id}>
                  <i className={`progress-mark is-${id}`}>
                    {id === "matched" || id === "manual" ? (
                      <Check aria-hidden="true" />
                    ) : null}
                  </i>
                  {label} <strong>{total[id]}</strong>
                </li>
              ),
          )}
        </ul>
      </div>
    </section>
  );
}

function longRunGap(week: PerformanceWeek) {
  if (!week.plan) return "No plan";
  if (week.recorded.availability !== "available")
    return "Match evidence unavailable";
  return "No matched long run";
}

function LongRuns({
  weeks,
  selected,
  select,
}: {
  weeks: PerformanceWeek[];
  selected: number;
  select: (index: number) => void;
}) {
  const runs = weeks.map(matchedLongRun);
  const selectedRun = runs[selected];
  const values = runs.map((run) => run?.recordedMinutes ?? null);
  const scale = 120;
  const x = (index: number) => 50 + index * 100;
  const y = (minutes: number) => 100 - (minutes / scale) * 100;
  return (
    <section
      className="progress-section progress-long"
      aria-labelledby="progress-long"
    >
      <div className="progress-section-heading">
        <h2 id="progress-long">Long-run progression</h2>
        <p>Recorded time for matched, prescribed long runs.</p>
      </div>
      <div>
        {values.every((value) => value === null) ? (
          <p className="progress-muted">
            No matched long-run evidence in this period.
          </p>
        ) : (
          <>
            <div className="progress-long-reading" aria-live="polite">
              <span>{weekRange(weeks[selected].weekStartDate)}</span>
              <strong>
                {selectedRun
                  ? formatDuration(selectedRun.recordedMinutes)
                  : longRunGap(weeks[selected])}
              </strong>
              {selectedRun && (
                <span>
                  {formatDuration(selectedRun.plannedMinutes)} prescribed
                </span>
              )}
            </div>
            <div className="progress-long-course">
              <div className="progress-gridlines" aria-hidden="true">
                {[120, 60, 0].map((tick) => (
                  <div key={tick} style={trackStyle((tick / scale) * 100)}>
                    <span>{tick === 0 ? "0" : `${tick / 60}h`}</span>
                  </div>
                ))}
              </div>
              <svg
                viewBox="0 0 800 100"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                {values.map(
                  (value, index) =>
                    value !== null &&
                    index > 0 &&
                    values[index - 1] !== null && (
                      <line
                        key={index}
                        x1={x(index - 1)}
                        y1={y(values[index - 1])}
                        x2={x(index)}
                        y2={y(value)}
                        vectorEffect="non-scaling-stroke"
                      />
                    ),
                )}
              </svg>
              <div
                className="progress-columns"
                role="group"
                aria-label="Select a week in long-run progression"
              >
                {values.map((value, index) => (
                  <button
                    type="button"
                    className="progress-long-point"
                    key={weeks[index].weekStartDate}
                    aria-pressed={index === selected}
                    tabIndex={index === selected ? 0 : -1}
                    aria-label={`${weekRange(weeks[index].weekStartDate)}. ${value === null ? longRunGap(weeks[index]) : formatDuration(value)}`}
                    onKeyDown={(event) =>
                      handleWeekKeys(event, index, weeks.length - 1, select)
                    }
                    onClick={() => select(index)}
                  >
                    <span
                      className="progress-long-dot-field"
                      aria-hidden="true"
                    >
                      {value === null ? (
                        <Minus size={12} />
                      ) : (
                        <i style={trackStyle((value / scale) * 100)} />
                      )}
                    </span>
                    <span className="progress-week-short" aria-hidden="true">
                      {format(weekDate(weeks[index].weekStartDate), "d MMM")}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

function Execution({
  weeks,
  week,
  evidenceRef,
}: {
  weeks: PerformanceWeek[];
  week: PerformanceWeek;
  evidenceRef: React.RefObject<HTMLDetailsElement>;
}) {
  const execution = executionForWeeks(weeks);
  const sessions = week.plan ?? [];
  return (
    <section
      className="progress-section progress-execution"
      aria-labelledby="progress-execution"
    >
      <div className="progress-section-heading">
        <h2 id="progress-execution">Workout execution</h2>
        {execution.eligible.length > 0 && (
          <p>
            {execution.evaluated.length} of {execution.eligible.length} eligible
            matched runs evaluated where coverage is available.
          </p>
        )}
      </div>
      {execution.eligible.length > 0 ? (
        <dl className="progress-verdicts">
          {execution.verdicts.map(({ dimension, onTarget, known, unknown }) => (
            <div key={dimension}>
              <dt>{dimension}</dt>
              <dd>
                <strong>{known > 0 ? `${onTarget} / ${known}` : "—"}</strong> on
                target
                {unknown > 0 && <small>{unknown} unknown</small>}
              </dd>
              <span className="progress-verdict-rail" aria-hidden="true">
                <i
                  style={trackStyle(known > 0 ? (onTarget / known) * 100 : 0)}
                />
              </span>
            </div>
          ))}
        </dl>
      ) : (
        <p className="progress-muted">
          Execution feedback is unavailable for this period.
        </p>
      )}
      <details className="progress-evidence" ref={evidenceRef}>
        <summary>
          Session evidence{" "}
          <span>
            {weekRange(week.weekStartDate)}{" "}
            <ChevronDown size={16} aria-hidden="true" />
          </span>
        </summary>
        {sessions.length > 0 ? (
          <ul className="progress-sessions">
            {sessions.map((run) => {
              const recorded = hasRecording(run);
              return (
                <li key={run.day} id={`sample-run-${run.day}`} tabIndex={-1}>
                  <div className="progress-session-head">
                    <div>
                      <time>
                        {format(
                          addDays(weekDate(week.weekStartDate), run.day),
                          "EEE d MMM",
                        )}
                      </time>
                      <h3>{run.type}</h3>
                    </div>
                    <span>{run.confirmed ? "Confirmed" : "Unconfirmed"}</span>
                  </div>
                  <p>
                    {formatDuration(run.plannedMinutes)} prescribed ·{" "}
                    {recorded
                      ? `${formatDuration(run.recordedMinutes)} matched`
                      : week.recorded.availability === "available"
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
                    recorded && (
                      <p>Comparable execution feedback is unavailable.</p>
                    )
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="progress-muted">No plan for the selected week.</p>
        )}
      </details>
    </section>
  );
}

function Composition({ week }: { week: PerformanceWeek }) {
  const total = prescribedMinutes(week);
  return (
    <section
      className="progress-section progress-composition"
      aria-labelledby="progress-composition"
    >
      <div className="progress-section-heading">
        <h2 id="progress-composition">Training composition</h2>
        <p>Prescribed time by workout type · {weekRange(week.weekStartDate)}</p>
      </div>
      {week.plan ? (
        <ul className="progress-composition-list">
          {workoutTypes.map((type) => {
            const runs = week.plan.filter((run) => run.type === type);
            if (!runs.length) return null;
            const minutes = runs.reduce(
              (sum, { plannedMinutes }) => sum + plannedMinutes,
              0,
            );
            return (
              <li key={type}>
                <span>{type}</span>
                <span className="progress-composition-track" aria-hidden="true">
                  <i style={trackStyle((minutes / total) * 100)} />
                </span>
                <strong>{formatDuration(minutes)}</strong>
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
      ) : (
        <p className="progress-muted">No plan for the selected week.</p>
      )}
    </section>
  );
}

function Observations({
  weeks,
  onEvidence,
}: {
  weeks: PerformanceWeek[];
  onEvidence: (index: number, day: number) => void;
}) {
  const easy = executionForWeeks(weeks).evaluated.filter(
    ({ run }) =>
      run.type === "Easy" &&
      ["As planned", "Higher than planned"].includes(run.evaluation.Intensity),
  );
  const high = easy.filter(
    ({ run }) => run.evaluation.Intensity === "Higher than planned",
  );
  const comparison = compareFourWeeks(weeks);
  return (
    <section
      className="progress-section progress-observations"
      aria-labelledby="progress-observations"
    >
      <div className="progress-section-heading">
        <h2 id="progress-observations">Observations</h2>
      </div>
      <div>
        {high.length > 1 && (
          <div className="progress-observation">
            <h3>Easy runs above target intensity</h3>
            <p>
              {high.length} of {easy.length} easy runs with usable intensity
              verdicts were higher than prescribed.
            </p>
            <ul>
              {high.map(({ week, run }) => (
                <li key={`${week.weekStartDate}-${run.day}`}>
                  <button
                    type="button"
                    className="progress-text-link"
                    onClick={() => onEvidence(weeks.indexOf(week), run.day)}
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
        )}
        <div className="progress-observation">
          <h3>Recorded time across four-week blocks</h3>
          <p>
            {comparison
              ? `${formatDuration(comparison.latest)} in the latest four weeks · ${formatDuration(comparison.previous)} in the previous four.`
              : "A four-week comparison needs complete recorded time in both blocks."}
          </p>
        </div>
        <div className="progress-observation">
          <h3>Performance evidence</h3>
          <p>
            Training history describes what you did. Comparable results are
            needed to tell whether performance improved.
          </p>
        </div>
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
  const evidenceRef = useRef<HTMLDetailsElement>(null);
  const week = weeks[selected];
  const empty = weeks.every(
    ({ plan, recorded }) => !plan && recorded.availability === "missing",
  );
  const revealEvidence = (index: number, day?: number) => {
    setSelected(index);
    const disclosure = evidenceRef.current;
    if (!disclosure) return;
    disclosure.open = true;
    requestAnimationFrame(() => {
      const target =
        day === undefined
          ? disclosure.querySelector("summary")
          : disclosure.querySelector<HTMLElement>(`#sample-run-${day}`);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView?.({ block: "nearest" });
    });
  };

  if (empty)
    return (
      <section className="progress-state">
        <h2>Your history starts here</h2>
        <p>
          Completed weeks will appear as plans and recorded runs become
          available.
        </p>
        <button className="progress-action" type="button" onClick={onExplore}>
          Explore sample history
        </button>
      </section>
    );

  return (
    <>
      <div className="progress-board">
        <section className="progress-volume" aria-labelledby="progress-volume">
          <div className="progress-plot-heading">
            <h2 id="progress-volume">Weekly running</h2>
            <div
              className="progress-metrics"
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
          <VolumePlot
            weeks={weeks}
            selected={selected}
            metric={metric}
            select={setSelected}
          />
          <ul className="progress-plot-key">
            {metric === "durationMinutes" && (
              <li>
                <i className="progress-key is-prescribed" />
                Prescribed
              </li>
            )}
            <li>
              <i className="progress-key is-recorded" />
              Recorded
            </li>
            {metric === "durationMinutes" &&
              weeks.some(
                ({ recorded }) =>
                  recorded.availability === "available" &&
                  recorded.additionalMinutes > 0,
              ) && (
                <li>
                  <i className="progress-key is-extra" />
                  Additional
                </li>
              )}
            {weeks.some((item) => metricReading(item, metric) === null) && (
              <li>
                <i className="progress-key is-gap">
                  <Minus />
                </i>
                Unavailable
              </li>
            )}
          </ul>
        </section>
        <WeekReadout
          week={week}
          metric={metric}
          selected={selected}
          last={weeks.length - 1}
          select={setSelected}
          onEvidence={() => revealEvidence(selected)}
        />
      </div>
      <div className="sr-only" aria-live="polite">
        {weekRange(week.weekStartDate)} selected.{" "}
        {metricReading(week, metric) === null
          ? "Recorded data unavailable."
          : `${metricValue(metricReading(week, metric), metric)} recorded.`}
      </div>
      <div className="progress-report">
        <Consistency weeks={weeks} selected={selected} select={setSelected} />
        <LongRuns weeks={weeks} selected={selected} select={setSelected} />
        <div className="progress-analysis">
          <Execution weeks={weeks} week={week} evidenceRef={evidenceRef} />
          <Composition week={week} />
        </div>
        <Observations weeks={weeks} onEvidence={revealEvidence} />
      </div>
    </>
  );
}

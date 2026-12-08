import type { ProgressHistory } from "@/lib/progress-api";
import { useState } from "react";
import { format } from "date-fns";
import { ArrowUpRight } from "lucide-react";
import { ProgressWeekButton } from "./ProgressTrace";
import {
  dimensions,
  executionForWeeks,
  formatDuration,
  hasRecording,
  trainingMix,
  weekDate,
  weekRange,
  workoutLabels,
  workoutTypes,
  type Dimension,
  type PerformanceWeek,
} from "./performance-data";

type Selection = {
  weeks: PerformanceWeek[];
  selected: number;
  select: (index: number) => void;
  openWeek: () => void;
};

type Segment = { kind: string; value: number };
type Stack = {
  week: PerformanceWeek;
  values: Segment[];
  description: string;
  gap?: string;
};

function WeekStacks({
  label,
  stacks,
  selected,
  select,
  maximum,
  step,
  unit,
}: {
  label: string;
  stacks: Stack[];
  selected: number;
  select: (index: number) => void;
  maximum: number;
  step: number;
  unit: (value: number) => string;
}) {
  const ticks = Array.from(
    { length: maximum / step + 1 },
    (_, index) => index * step,
  );
  const height = (value: number) => `${(value / maximum) * 100}%`;
  return (
    <div className="progress-week-stacks">
      <div className="progress-stack-axis" aria-hidden="true">
        {ticks.map((tick) => (
          <div key={tick} style={{ bottom: height(tick) }}>
            <span>{unit(tick)}</span>
          </div>
        ))}
      </div>
      <div className="progress-stack-columns" role="group" aria-label={label}>
        {stacks.map(({ week, values, description, gap }, index) => {
          const date = weekDate(week.weekStartDate);
          const total = values.reduce((sum, segment) => sum + segment.value, 0);
          return (
            <ProgressWeekButton
              key={week.weekStartDate}
              className="progress-stack-stop"
              description={`${weekRange(week.weekStartDate)}. ${gap ?? description}`}
              active={selected === index}
              index={index}
              count={stacks.length}
              select={select}
            >
              <span className="progress-stack-field" aria-hidden="true">
                {gap ? (
                  <i className="progress-stack-gap" />
                ) : total === 0 ? (
                  <i className="progress-stack-zero" />
                ) : (
                  <span
                    className="progress-stack-bar"
                    style={{ height: height(total) }}
                  >
                    {values
                      .filter(({ value }) => value > 0)
                      .map(({ kind, value }) => (
                        <i
                          key={kind}
                          className={`is-${kind}`}
                          style={{ flexGrow: value }}
                        />
                      ))}
                  </span>
                )}
              </span>
              <span className="progress-stack-date" aria-hidden="true">
                {format(date, "d")} <small>{format(date, "MMM")}</small>
              </span>
            </ProgressWeekButton>
          );
        })}
      </div>
    </div>
  );
}

function StackLegend({
  entries,
  gap,
}: {
  entries: { kind: string; label: string }[];
  gap?: string;
}) {
  return (
    <ul className="progress-stack-key" aria-label="Chart key">
      {entries.map(({ kind, label }) => (
        <li key={kind}>
          <i className={`is-${kind}`} />
          {label}
        </li>
      ))}
      {gap && (
        <li>
          <i className="is-gap" />
          {gap}
        </li>
      )}
    </ul>
  );
}

export function TrainingComposition({
  weeks,
  selected,
  select,
  openWeek,
}: Selection) {
  const stacks = weeks.map((week) => {
    const mix = trainingMix(week);
    const values = workoutTypes.map((kind) => ({
      kind,
      value: mix?.[kind] ?? 0,
    }));
    const total = values.reduce((sum, item) => sum + item.value, 0);
    return {
      week,
      values,
      total,
      gap: mix === null ? "No plan" : undefined,
      description: `${formatDuration(total)} prescribed. ${values
        .filter(({ value }) => value > 0)
        .map(
          ({ kind, value }) =>
            `${workoutLabels[kind]} ${formatDuration(value)}`,
        )
        .join(", ")}`,
    };
  });
  const maximum =
    Math.ceil(Math.max(180, ...stacks.map(({ total }) => total)) / 60) * 60;
  const active = stacks[selected];
  return (
    <section
      className="progress-composition-overview"
      aria-labelledby="progress-composition-overview"
    >
      <div className="progress-analysis-heading">
        <h2 id="progress-composition-overview">Training composition</h2>
        <p>Prescribed running time by workout type</p>
      </div>
      <div className="progress-composition-key">
        <StackLegend
          entries={workoutTypes.map((kind) => ({
            kind,
            label: workoutLabels[kind],
          }))}
          gap={stacks.some(({ gap }) => gap) ? "No plan" : undefined}
        />
      </div>
      <WeekStacks
        label="Select a week in training composition"
        stacks={stacks}
        selected={selected}
        select={select}
        maximum={maximum}
        step={60}
        unit={(value) => `${value / 60}h`}
      />
      <div className="progress-analysis-reading">
        <span>{weekRange(active.week.weekStartDate)}</span>
        <strong>
          {active.gap ?? `${formatDuration(active.total)} prescribed`}
        </strong>
        {active.week.plan && (
          <button type="button" className="progress-link" onClick={openWeek}>
            Week mix <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}

function executionGap(week: PerformanceWeek, matched: number) {
  if (!week.plan) return "No plan";
  if (week.recorded.availability !== "available")
    return "Activity evidence unavailable";
  return matched ? "No applicable verdicts" : "No matched sessions";
}

export function WorkoutExecution({
  weeks,
  selected,
  select,
  openWeek,
  availability,
}: Selection & { availability?: ProgressHistory["executionAvailability"] }) {
  const [dimension, setDimension] = useState<Dimension>("Intensity");
  const history = weeks.map((week) => executionForWeeks([week]));
  const maximum = Math.max(
    4,
    ...history.map(({ eligible }) => eligible.length),
  );
  const stacks = weeks.map((week, index) => {
    const { verdicts } = history[index];
    const { onTarget, known, unknown } = verdicts.find(
      (verdict) => verdict.dimension === dimension,
    );
    const outside = known - onTarget;
    const values = [
      { kind: "on-target", value: onTarget },
      { kind: "outside", value: outside },
      { kind: "unknown", value: unknown },
    ];
    return {
      week,
      values,
      onTarget,
      known,
      unknown,
      applicable: known + unknown,
      gap:
        known + unknown === 0
          ? availability && week.plan
            ? "No historical verdict for this dimension"
            : executionGap(week, week.plan?.filter(hasRecording).length ?? 0)
          : undefined,
      description: availability
        ? `${onTarget} on target, ${outside} outside target, ${unknown} unknown in historical assessments.`
        : `${known ? `${onTarget} of ${known} on target` : "No known verdicts"}; ${outside} outside target. ${known} of ${known + unknown} applicable verdicts known.`,
    };
  });
  const active = stacks[selected];
  return (
    <section
      className="progress-execution"
      aria-labelledby="progress-execution"
    >
      <div className="progress-analysis-heading">
        <h2 id="progress-execution">Workout execution</h2>
        <p>
          {availability === "HISTORICAL_ONLY"
            ? "Historical assessments · current validity unverified"
            : availability === "SOURCE_RESTRICTED"
              ? "Execution verdicts are unavailable for Strava."
              : availability
                ? "No verified historical assessments are available."
                : "Verdicts for eligible runs matched to the plan"}
        </p>
      </div>
      <div
        className="progress-analysis-controls progress-segments"
        role="group"
        aria-label="Execution dimension"
      >
        {dimensions.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={dimension === item}
            onClick={() => setDimension(item)}
          >
            {item}
          </button>
        ))}
      </div>
      <WeekStacks
        label={`Select a week in ${dimension.toLowerCase()} execution`}
        stacks={stacks}
        selected={selected}
        select={select}
        maximum={maximum}
        step={1}
        unit={String}
      />
      <StackLegend
        entries={[
          { kind: "on-target", label: "On target" },
          { kind: "outside", label: "Outside target" },
          { kind: "unknown", label: "Unknown" },
        ]}
        gap={stacks.some(({ gap }) => gap) ? "No usable sessions" : undefined}
      />
      <div className="progress-analysis-reading">
        <span>{weekRange(active.week.weekStartDate)}</span>
        <strong>
          {active.gap ??
            (availability
              ? `${active.onTarget} on target · ${active.known - active.onTarget} outside · ${active.unknown} unknown`
              : active.known
                ? `${active.onTarget} / ${active.known} on target`
                : "No known verdicts")}
        </strong>
        {!availability && !active.gap && (
          <span>
            {active.known}/{active.applicable} verdicts known
          </span>
        )}
        {active.week.plan && (
          <button type="button" className="progress-link" onClick={openWeek}>
            Week feedback <ArrowUpRight size={14} aria-hidden="true" />
          </button>
        )}
      </div>
    </section>
  );
}

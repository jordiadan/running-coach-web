import { Repeat2 } from "lucide-react";
import type { WorkoutPrescription } from "@/lib/portal-api";
import { formatRacePace } from "@/lib/race-target";

type Step = WorkoutPrescription["segments"][number]["steps"][number];

const stepLabels: Record<Step["type"], string> = {
  WARMUP: "Warm-up",
  EASY: "Easy",
  INTERVAL: "Work",
  RECOVERY: "Recovery",
  COOLDOWN: "Cooldown",
};

function formatDuration(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return [minutes && `${minutes} min`, remainder && `${remainder} sec`].filter(Boolean).join(" ");
}

function WorkoutStep({ step }: { step: Step }) {
  const { target } = step;

  return (
    <li className="weekly-prescription-step" data-step={step.type}>
      <div className="weekly-prescription-step-main">
        <span>{stepLabels[step.type]}</span>
        {target ? (
          <span className="weekly-prescription-target">
            {target.type === "PACE" ? (
              <>Pace <strong>{formatRacePace(target.secondsPerKm)}/km</strong></>
            ) : (
              <>Heart rate <strong>Zone {target.zoneNumber}</strong></>
            )}
          </span>
        ) : null}
      </div>
      <strong className="weekly-prescription-duration">{formatDuration(step.durationSeconds)}</strong>
    </li>
  );
}

function formatElapsedTime(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
}

function WorkoutTimeline({ segments }: WorkoutPrescription) {
  if (segments.length === 1 && segments[0].repetitions === 1 && segments[0].steps.length === 1) {
    return null;
  }

  const durationBySegment = segments.map(({ repetitions, steps }) =>
    repetitions * steps.reduce((seconds, step) => seconds + step.durationSeconds, 0)
  );
  const total = durationBySegment.reduce((seconds, duration) => seconds + duration, 0);
  const phases = [...new Set(segments.flatMap(({ steps }) => steps.map(({ type }) => type)))];
  const minimumTickInterval = total / 5;
  const tickInterval = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1200, 1800, 3600]
    .find((interval) => interval >= minimumTickInterval) ?? Math.ceil(minimumTickInterval / 3600) * 3600;
  const ticks = [tickInterval, 2 * tickInterval, 3 * tickInterval]
    .filter((elapsed) => elapsed <= total * 0.72);

  return (
    <figure className="weekly-prescription-timeline" aria-label="Workout timeline">
      <figcaption className="weekly-prescription-timeline-heading">
        <span aria-hidden="true">Workout timeline</span>
        <strong><span className="sr-only">Total step time </span>{formatDuration(total)}</strong>
      </figcaption>
      <div className="weekly-prescription-plot" aria-hidden="true">
        {segments.map(({ repetitions, steps }, segmentIndex) => (
          <div
            className="weekly-prescription-plot-group"
            data-repeat={repetitions > 1 ? "" : undefined}
            style={{ flexGrow: durationBySegment[segmentIndex] }}
            key={segmentIndex}
          >
            {repetitions > 1 ? (
              <span className="weekly-prescription-repeat-count">{repetitions}×</span>
            ) : null}
            {Array.from({ length: repetitions }, (_, repetitionIndex) => (
              <div className="weekly-prescription-plot-rep" key={repetitionIndex}>
                {steps.map((step, stepIndex) => (
                  <span key={stepIndex} data-step={step.type} style={{ flexGrow: step.durationSeconds }} />
                ))}
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="weekly-prescription-scale" aria-hidden="true">
        <span>0:00</span>
        {ticks.map((elapsed) => (
          <span key={elapsed} style={{ left: `${elapsed / total * 100}%` }}>
            {formatElapsedTime(elapsed)}
          </span>
        ))}
        <span>{formatElapsedTime(total)}</span>
      </div>
      <div className="weekly-prescription-legend" aria-hidden="true">
        {phases.map((phase) => (
          <span key={phase} data-step={phase}>{stepLabels[phase]}</span>
        ))}
      </div>
    </figure>
  );
}

export default function WorkoutSteps({ workout }: { workout: WorkoutPrescription }) {
  const { segments } = workout;

  return (
    <div className="weekly-prescription">
      <WorkoutTimeline segments={segments} />
      <ol className="weekly-prescription-steps" role="list">
        {segments.flatMap(({ repetitions, steps }, segmentIndex) =>
          repetitions === 1 ? (
            steps.map((step, stepIndex) => <WorkoutStep key={`${segmentIndex}-${stepIndex}`} step={step} />)
          ) : (
            <li className="weekly-prescription-repeat" key={segmentIndex}>
              <div className="weekly-prescription-repeat-heading">
                <Repeat2 size={16} aria-hidden="true" />
                <strong>Repeat {repetitions} times</strong>
              </div>
              <ol role="list">
                {steps.map((step, index) => <WorkoutStep key={index} step={step} />)}
              </ol>
            </li>
          )
        )}
      </ol>
    </div>
  );
}

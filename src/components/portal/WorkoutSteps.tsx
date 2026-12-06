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

export default function WorkoutSteps({ workout }: { workout: WorkoutPrescription }) {
  const { segments } = workout;
  const timeline = segments.flatMap(({ repetitions, steps }) =>
    Array.from({ length: repetitions }, () => steps).flat()
  );
  const total = timeline.reduce((seconds, step) => seconds + step.durationSeconds, 0);

  return (
    <div className="weekly-prescription">
      {timeline.length > 1 ? (
        <div className="weekly-prescription-timeline">
          <div className="weekly-prescription-strip" aria-hidden="true">
            {timeline.map((step, index) => (
              <span key={index} data-step={step.type} style={{ flexGrow: step.durationSeconds }} />
            ))}
          </div>
          <div className="weekly-prescription-scale">
            <span aria-hidden="true">0 min</span>
            <span><span className="sr-only">Total step time </span>{formatDuration(total)}</span>
          </div>
        </div>
      ) : null}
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

import {
  useId,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { smoothTrace, traceSegments } from "./trace-geometry";

export type TraceSeries = {
  kind: "recorded" | "prescribed" | "previous" | "long-run";
  values: (number | null)[];
};

type TraceStop = { label: string; caption: string; description: string };

function navigateStops(
  event: KeyboardEvent<HTMLButtonElement>,
  index: number,
  count: number,
  select: (index: number) => void,
) {
  const targets: Record<string, number> = {
    ArrowLeft: index - 1,
    ArrowRight: index + 1,
    Home: 0,
    End: count - 1,
  };
  const target = targets[event.key];
  if (!Number.isInteger(target)) return;
  event.preventDefault();
  const next = Math.max(0, Math.min(count - 1, target));
  select(next);
  event.currentTarget.parentElement?.querySelectorAll("button")[next]?.focus();
}

export function ProgressWeekButton({
  description,
  active,
  index,
  count,
  select,
  className,
  children,
}: {
  description: string;
  active: boolean;
  index: number;
  count: number;
  select: (index: number) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={className}
      aria-label={description}
      aria-pressed={active}
      tabIndex={active ? 0 : -1}
      onKeyDown={(event) => navigateStops(event, index, count, select)}
      onClick={() => select(index)}
    >
      {children}
    </button>
  );
}

export default function ProgressTrace({
  name,
  stops,
  selected,
  select,
  series,
  step,
  axisLabel,
  shadeLatest = false,
}: {
  name: string;
  stops: TraceStop[];
  selected: number;
  select: (index: number) => void;
  series: TraceSeries[];
  step: number;
  axisLabel: (value: number) => string;
  shadeLatest?: boolean;
}) {
  const gradient = useId();
  const maximum =
    Math.ceil(
      Math.max(
        step * 3,
        ...series.flatMap(({ values }) => values.map((value) => value ?? 0)),
      ) / step,
    ) * step;
  const ticks = Array.from(
    { length: maximum / step + 1 },
    (_, index) => index * step,
  );
  const position = (value: number) => `${(value / maximum) * 100}%`;
  return (
    <div
      className="progress-trace"
      style={
        {
          "--stops": stops.length,
          "--cursor": `${((selected + 0.5) / stops.length) * 100}%`,
        } as CSSProperties
      }
    >
      <div className="progress-trace-plane" aria-hidden="true">
        {shadeLatest && <div className="progress-trace-half" />}
        {ticks.map((tick) => (
          <div
            className="progress-gridline"
            key={tick}
            style={{ bottom: position(tick) }}
          >
            <span>{axisLabel(tick)}</span>
          </div>
        ))}
        <svg viewBox="0 0 800 200" preserveAspectRatio="none" fill="none">
          <defs>
            <linearGradient
              id={gradient}
              x1="0"
              x2="0"
              y1="0"
              y2="1"
              className="progress-area-shade"
            >
              <stop offset="0%" stopOpacity=".32" />
              <stop offset="64%" stopOpacity=".09" />
              <stop offset="100%" stopOpacity="0" />
            </linearGradient>
          </defs>
          {series.map(({ kind, values }) => (
            <g key={kind} className={`progress-series is-${kind}`}>
              {traceSegments(values, maximum).map((points) => {
                const [first] = points;
                const last = points[points.length - 1];
                const line = smoothTrace(points);
                return (
                  <g key={first.x}>
                    {(kind === "recorded" || kind === "long-run") &&
                      points.length > 1 && (
                        <path
                          fill={`url(#${gradient})`}
                          d={`${line} L${last.x} 200 L${first.x} 200 Z`}
                        />
                      )}
                    <path
                      d={line}
                      className="progress-trace-line"
                      vectorEffect="non-scaling-stroke"
                    />
                  </g>
                );
              })}
            </g>
          ))}
        </svg>
        <div className="progress-guide-clip">
          <i />
        </div>
      </div>
      <div className="progress-stops" role="group" aria-label={name}>
        {stops.map(({ label, caption, description }, index) => (
          <ProgressWeekButton
            className="progress-stop"
            key={index}
            description={description}
            active={selected === index}
            index={index}
            count={stops.length}
            select={select}
          >
            <span className="progress-stop-field" aria-hidden="true">
              {series.map(({ kind, values }) => {
                const value = values[index];
                if (value === null)
                  return kind === "previous" ? null : (
                    <i className={`progress-trace-gap is-${kind}`} key={kind} />
                  );
                return (
                  <i
                    className={`progress-trace-point is-${kind}`}
                    key={kind}
                    style={{ bottom: position(value) }}
                  />
                );
              })}
            </span>
            <span className="progress-stop-date" aria-hidden="true">
              <strong>{label}</strong> {caption}
            </span>
          </ProgressWeekButton>
        ))}
      </div>
    </div>
  );
}

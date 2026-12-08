import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { addDays, format } from "date-fns";
import { ArrowDownRight, ArrowRight, ChevronDown } from "lucide-react";
import RunningCoachBrand from "@/components/RunningCoachBrand";
import PerformanceDashboard from "@/components/performance/PerformanceDashboard";
import {
  applySampleScenario,
  createSampleHistory,
  weekDate,
  type SampleScenario,
} from "@/components/performance/performance-data";
import "@/components/performance/performance.css";

export default function PerformancePreviewPage() {
  const [scenario, setScenario] = useState<SampleScenario>("complete");
  const scenarioRef = useRef<HTMLDetailsElement>(null);
  const baseWeeks = useMemo(() => createSampleHistory(), []);
  const weeks = useMemo(
    () => applySampleScenario(baseWeeks, scenario),
    [baseWeeks, scenario],
  );
  const firstDate = weekDate(weeks[0].weekStartDate);
  const lastDate = addDays(weekDate(weeks[weeks.length - 1].weekStartDate), 6);
  const firstLabel = format(
    firstDate,
    firstDate.getFullYear() === lastDate.getFullYear() ? "d MMM" : "d MMM yyyy",
  );

  return (
    <div className="progress-preview">
      <a href="#progress-main" className="progress-skip">
        Skip to Progress
      </a>
      <header className="progress-header">
        <div className="progress-shell progress-header-inner">
          <RunningCoachBrand />
          <nav aria-label="Training">
            <Link to="/portal">Weekly Plan</Link>
            <Link to="/preview/performance" aria-current="page">
              Progress
            </Link>
          </nav>
        </div>
      </header>
      <main id="progress-main" className="progress-main" tabIndex={-1}>
        <div className="progress-night">
          <div className="progress-shell">
            <div className="progress-intro">
              <h1>Progress</h1>
              <p>
                {firstLabel} – {format(lastDate, "d MMM yyyy")}
                <span>8 completed weeks</span>
              </p>
              <a
                href="#progress-scenarios"
                onClick={() => {
                  if (scenarioRef.current) scenarioRef.current.open = true;
                }}
              >
                Sample data <ArrowDownRight size={14} aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
        {scenario === "loading" ? (
          <section className="progress-state progress-shell" role="status">
            <h2>Loading training history…</h2>
            <div className="progress-loading" aria-hidden="true" />
          </section>
        ) : scenario === "error" ? (
          <section className="progress-state progress-shell" role="alert">
            <h2>History couldn’t load</h2>
            <button
              type="button"
              className="progress-link"
              onClick={() => setScenario("complete")}
            >
              Reload sample <ArrowRight size={16} aria-hidden="true" />
            </button>
          </section>
        ) : (
          <PerformanceDashboard
            weeks={weeks}
            onExplore={() => setScenario("complete")}
          />
        )}
        <footer className="progress-footer progress-shell">
          <details
            id="progress-scenarios"
            className="progress-scenarios"
            ref={scenarioRef}
          >
            <summary>
              Sample data scenarios <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <div>
              <label htmlFor="sample-scenario">Sample data</label>
              <select
                id="sample-scenario"
                value={scenario}
                onChange={(event) =>
                  setScenario(event.target.value as SampleScenario)
                }
              >
                <option value="complete">Full activity coverage</option>
                <option value="history">Mixed coverage</option>
                <option value="unavailable">Source restricted</option>
                <option value="empty">No history</option>
                <option value="zero">Confirmed zero activity</option>
                <option value="loading">Loading</option>
                <option value="error">Load error</option>
              </select>
              <a href="#progress-main">Back to Progress</a>
            </div>
          </details>
        </footer>
      </main>
    </div>
  );
}

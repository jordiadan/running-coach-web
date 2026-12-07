import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { addDays, format } from "date-fns";
import { ArrowRight, ChevronDown } from "lucide-react";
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
  const [scenario, setScenario] = useState<SampleScenario>("history");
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
      <main
        id="progress-main"
        className="progress-shell progress-main"
        tabIndex={-1}
      >
        <div className="progress-intro">
          <div>
            <h1>Progress</h1>
            <p>
              Last 8 completed weeks <span>·</span>{" "}
              <span>
                {firstLabel} – {format(lastDate, "d MMM yyyy")}
              </span>
            </p>
          </div>
          <div className="progress-sample">
            <label htmlFor="sample-scenario">Sample data</label>
            <div>
              <select
                id="sample-scenario"
                value={scenario}
                onChange={(event) =>
                  setScenario(event.target.value as SampleScenario)
                }
              >
                <option value="history">Mixed coverage</option>
                <option value="complete">Full activity coverage</option>
                <option value="unavailable">Source restricted</option>
                <option value="empty">No history</option>
                <option value="zero">Confirmed zero activity</option>
                <option value="loading">Loading</option>
                <option value="error">Load error</option>
              </select>
              <ChevronDown size={16} aria-hidden="true" />
            </div>
          </div>
        </div>
        {scenario === "loading" ? (
          <section className="progress-state" role="status">
            <h2>Loading training history…</h2>
            <div className="progress-loading" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
              <i />
            </div>
          </section>
        ) : scenario === "error" ? (
          <section className="progress-state" role="alert">
            <h2>History couldn’t load</h2>
            <p>Reload the sample to view your training history.</p>
            <button
              type="button"
              className="progress-action"
              onClick={() => setScenario("history")}
            >
              Reload sample <ArrowRight size={16} aria-hidden="true" />
            </button>
          </section>
        ) : (
          <PerformanceDashboard
            weeks={weeks}
            onExplore={() => setScenario("history")}
          />
        )}
        <footer className="progress-footer">
          <p>Progress prototype · Synthetic training history</p>
        </footer>
      </main>
    </div>
  );
}

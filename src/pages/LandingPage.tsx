import { useRef, useState, type CSSProperties, type RefObject } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, ArrowUpRight, Check } from "lucide-react";
import * as Tabs from "@radix-ui/react-tabs";
import RunningCoachBrand from "@/components/RunningCoachBrand";
import LandingCourse from "./LandingCourse";
import { chartHeight, chartWidth, coursePath, minutesY, sampleSessions, weekRoute } from "./landing-sample-week";
import "./landing.css";

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

function SampleWeek({ plot }: { plot: RefObject<HTMLDivElement> }) {
  const [day, selectDay] = useState(sampleSessions[0].day);
  const selected = sampleSessions.findIndex(session => session.day === day);

  return (
    <section id="sample-plan" className="landing-sample landing-inner" tabIndex={-1} aria-labelledby="sample-title">
      <Tabs.Root value={day} onValueChange={selectDay} className="landing-week">
        <div className="landing-week-heading">
          <h2 id="sample-title">The training<br /> week.</h2>
          <p>Sample week <span>Nov 30 – Dec 6</span></p>
        </div>

        <div className="landing-chart" data-ui>
          <div className="landing-chart-key" aria-hidden="true">
            <span>Planned minutes</span>
            <span>Recorded</span>
          </div>
          <div className="landing-plot" ref={plot}>
            <svg className="landing-chart-axis" viewBox={`0 0 ${chartWidth} ${chartHeight}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
              {[0, 30, 60, 90].map(minutes => (
                <path key={minutes} d={`M0,${minutesY(minutes)} H${chartWidth}`} />
              ))}
              {sampleSessions.map((session, index) => (
                <path className="landing-chart-stem" key={session.day} d={`M${index * 100 + 50},${minutesY(session.durationMinutes)} V210`} />
              ))}
              <path className="landing-chart-still" d={coursePath(weekRoute)} />
            </svg>

            <Tabs.List className="landing-days" aria-label="Sample training days">
              {sampleSessions.map((session, index) => {
                const plannedY = minutesY(session.durationMinutes);
                const recordedY = session.syncedActivity && minutesY(session.syncedActivity.durationMinutes);
                const isRest = session.modality === "REST";
                return (
                  <Tabs.Trigger
                    className="landing-day"
                    value={session.day}
                    key={session.day}
                    aria-label={`${days[index]}, ${session.title}${isRest ? "" : `, ${session.durationMinutes} minutes planned`}`}
                    style={{
                      "--day-height": `${plannedY / chartHeight * 100}%`,
                      "--day-order": index,
                    } as CSSProperties}
                  >
                    <span className="landing-day-point" aria-hidden="true" />
                    <span className="landing-day-minutes" aria-hidden="true">{isRest ? "Rest" : `${session.durationMinutes}′`}</span>
                    {recordedY !== undefined && (
                      <span className="landing-day-recorded" aria-hidden="true" style={{ top: `${recordedY / chartHeight * 100}%` }} />
                    )}
                    <span className="landing-day-name" aria-hidden="true">{days[index].slice(0, 3)}</span>
                  </Tabs.Trigger>
                );
              })}
            </Tabs.List>
            <span className="landing-day-cursor" aria-hidden="true" style={{
              "--day-x": `${selected * 100}%`,
              "--day-y": `${minutesY(sampleSessions[selected].durationMinutes) / chartHeight * 100}%`,
            } as CSSProperties}>
              <span />
            </span>
          </div>
        </div>

        <div className="landing-workouts">
          {sampleSessions.map((session, index) => {
            const activity = session.syncedActivity;
            const guidance = session.instructions ?? session.notes;
            return (
              <Tabs.Content
                key={session.day}
                value={session.day}
                forceMount
                tabIndex={selected === index ? 0 : -1}
                className="landing-workout"
              >
                <h3>{session.title}</h3>
                <div className="landing-workout-meta">
                  <span>{days[index]}</span>
                  {session.completed && <span><Check size={16} aria-hidden="true" /> {activity ? "Synced run" : "Complete"}</span>}
                </div>
                {session.durationMinutes > 0 && (
                  <dl className="landing-workout-metrics">
                    <div><dt>Planned</dt><dd>{session.durationMinutes}<small> min</small></dd></div>
                    {activity && (
                      <>
                        <div><dt>Recorded</dt><dd>{activity.durationMinutes}<small> min</small></dd></div>
                        {activity.distanceKm !== undefined && <div><dt>Distance</dt><dd>{activity.distanceKm}<small> km</small></dd></div>}
                      </>
                    )}
                  </dl>
                )}
                {guidance && <p className="landing-workout-guidance">{guidance}</p>}
                {session.strengthFocus && (
                  <ul className="landing-workout-strength">{session.strengthFocus.map(focus => <li key={focus}>{focus}</li>)}</ul>
                )}
              </Tabs.Content>
            );
          })}
        </div>
      </Tabs.Root>
    </section>
  );
}

export default function LandingPage() {
  const film = useRef<HTMLElement>(null);
  const plot = useRef<HTMLDivElement>(null);
  const finale = useRef<HTMLElement>(null);

  return (
    <div className="landing" id="landing-top">
      <a className="landing-skip" href="#landing-main">Skip to content</a>
      <main className="landing-film" id="landing-main" tabIndex={-1} ref={film}>
        <LandingCourse film={film} plot={plot} finale={finale} />
        <div className="landing-flow">
          <section className="landing-opening" aria-labelledby="landing-title">
            <header className="landing-header">
              <RunningCoachBrand />
              <nav aria-label="Main navigation">
                <Link to="/login">Log in <ArrowUpRight size={17} aria-hidden="true" /></Link>
              </nav>
            </header>

            <div className="landing-opening-copy">
              <h1 id="landing-title"><span><span>Every run</span></span><span><span>has a point.</span></span></h1>
              <p>A weekly running plan built around you.</p>
              <Link className="landing-action" to="/login">
                Build your plan <ArrowUpRight size={20} aria-hidden="true" />
              </Link>
            </div>

            <a className="landing-explore" href="#sample-plan">
              Explore the sample week <ArrowDown size={18} aria-hidden="true" />
            </a>
          </section>

          <SampleWeek plot={plot} />

          <section className="landing-finish" ref={finale} aria-labelledby="finish-title">
            <div className="landing-finish-content">
              <h2 id="finish-title"><span><span>Your next run</span></span><span><span>starts here.</span></span></h2>
              <Link className="landing-action" to="/login">
                Build your plan <ArrowUpRight size={20} aria-hidden="true" />
              </Link>
            </div>
          </section>
        </div>
      </main>

      <footer className="landing-inner landing-footer">
        <RunningCoachBrand />
        <div>
          <Link to="/privacy">Privacy policy</Link>
          <a href="#landing-top">Back to top <ArrowUp size={16} aria-hidden="true" /></a>
        </div>
      </footer>
    </div>
  );
}

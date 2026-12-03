import { useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, ArrowUpRight, Check, MoveHorizontal, RefreshCw } from "lucide-react";
import * as Tabs from "@radix-ui/react-tabs";
import RunningCoachBrand from "@/components/RunningCoachBrand";
import LandingCourse from "./LandingCourse";
import { chartHeight, chartMinutes, chartWidth, coursePath, minutesY, sampleSessions, weekRoute } from "./landing-sample-week";
import "./landing.css";

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

const weekPath = coursePath(weekRoute);


function WorkoutReadout({ session }: { session: (typeof sampleSessions)[number] }) {
  const activity = session.syncedActivity;
  const evaluation = session.executionEvaluation;
  const guidance = session.instructions ?? session.notes;
  const scale = Math.ceil(Math.max(session.durationMinutes, activity?.durationMinutes ?? 0) / 10) * 10;

  return (
    <>
      <div className="landing-workout-copy">
        <h3>{session.title}</h3>
        <p className="landing-workout-purpose">{session.placementReason}</p>
        {guidance && <p className="landing-workout-guidance">{guidance}</p>}
        {session.strengthFocus && (
          <ul className="landing-workout-strength">
            {session.strengthFocus.map(focus => <li key={focus}>{focus}</li>)}
          </ul>
        )}
      </div>
      <div className="landing-workout-readout">
        {activity ? (
          <>
            <div className="landing-recording">
              <span><RefreshCw size={15} aria-hidden="true" /> {activity.provider === "STRAVA" ? "Synced from Strava" : "Synced activity"}</span>
              <span>{activity.distanceKm} km</span>
            </div>
            <dl className="landing-splits" style={{
              "--planned": session.durationMinutes / scale,
              "--recorded": activity.durationMinutes / scale,
            } as CSSProperties}>
              <div><dt>Planned</dt><dd>{session.durationMinutes} min</dd></div>
              <div><dt>Recorded</dt><dd>{activity.durationMinutes} min</dd></div>
            </dl>
            {evaluation?.status === "EVALUATED" && (
              <div className="landing-evaluation">
                <p><strong>{evaluation.score}</strong><span> / 100<br />Workout execution</span></p>
                <ul>
                  {evaluation.durationExecution === "ON_TARGET" && <li><Check size={15} aria-hidden="true" /> Duration on target</li>}
                  {evaluation.intensityExecution === "TOO_HIGH" && <li><ArrowUp size={15} aria-hidden="true" /> Intensity too high</li>}
                </ul>
              </div>
            )}
          </>
        ) : session.durationMinutes > 0 ? (
          <>
            <div className="landing-recording">
              <span>{session.completed ? <><Check size={15} aria-hidden="true" /> Complete</> : "Planned"}</span>
              <span>{session.intensityCategory === "HIGH" ? "High effort" : session.intensityCategory === "LOW" ? "Easy effort" : "Moderate effort"}</span>
            </div>
            <p className="landing-workout-duration">{session.durationMinutes}<small> min</small></p>
            <div className="landing-intervals" aria-hidden="true">
              {(session.intervals ?? [{ minutes: session.durationMinutes, effort: "easy" }]).map(({ minutes, effort }, index) => (
                <span key={index} data-effort={effort} style={{ flexGrow: minutes, flexBasis: 0 }} />
              ))}
            </div>
          </>
        ) : (
          <div className="landing-rest"><span aria-hidden="true" /> No workout planned</div>
        )}
      </div>
    </>
  );
}

function SampleWeek({ plot }: { plot: RefObject<HTMLDivElement> }) {
  const [day, selectDay] = useState(sampleSessions[0].day);
  const selected = sampleSessions.findIndex(session => session.day === day);
  const gesture = useRef<{ id: number; x: number; y: number; left: number; width: number; dragging: boolean } | null>(null);

  function startScrub(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left, width, dragging: false };
  }

  function scrub(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (!active || active.id !== event.pointerId) return;
    if (!active.dragging) {
      const across = Math.abs(event.clientX - active.x);
      const down = Math.abs(event.clientY - active.y);
      if (down > 8 && down >= across) gesture.current = null;
      if (across < 8 || across <= down) return;
      active.dragging = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const index = Math.floor((event.clientX - active.left) / active.width * sampleSessions.length);
    selectDay(sampleSessions[Math.max(0, Math.min(sampleSessions.length - 1, index))].day);
  }

  function finishScrub(event: PointerEvent<HTMLDivElement>) {
    const active = gesture.current;
    if (active?.id !== event.pointerId) return;
    gesture.current = null;
    if (active.dragging && event.type === "pointerup" && event.pointerType === "mouse") {
      event.currentTarget.querySelector<HTMLButtonElement>('[aria-selected="true"]')?.focus({ preventScroll: true });
    }
  }

  return (
    <section id="sample-plan" className="landing-sample landing-inner" tabIndex={-1} aria-labelledby="sample-title">
      <Tabs.Root value={day} onValueChange={selectDay} className="landing-week">
        <div className="landing-week-heading">
          <h2 id="sample-title">The training week.</h2>
          <div className="landing-week-context">
            <p>Sample week <span>Nov 30 – Dec 6</span></p>
            <p>Goal <span>Half marathon</span></p>
          </div>
        </div>

        <div className="landing-chart" data-ui>
          <div className="landing-chart-key" aria-hidden="true">
            <span>Planned minutes</span>
            <span>Recorded</span>
            <span className="landing-chart-gesture"><MoveHorizontal size={16} /> Drag to explore</span>
          </div>
          <div className="landing-plot" ref={plot}>
            <svg className="landing-chart-axis" viewBox={`0 0 ${chartWidth} ${chartHeight}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
              <path className="landing-chart-fill" d={`${weekPath} L728,210 H-28 Z`} />
              {[0, 30, 60, chartMinutes].map(minutes => (
                <path key={minutes} d={`M0,${minutesY(minutes)} H${chartWidth}`} />
              ))}
              {sampleSessions.map((session, index) => (
                <path className="landing-chart-stem" key={session.day} d={`M${index * 100 + 50},${minutesY(session.durationMinutes)} V210`} />
              ))}
              <path className="landing-chart-still" d={weekPath} />
            </svg>

            <Tabs.List
              className="landing-days"
              aria-label="Sample training days"
              onPointerDown={startScrub}
              onPointerMove={scrub}
              onPointerUp={finishScrub}
              onPointerCancel={finishScrub}
              onLostPointerCapture={event => {
                // Touch starts with implicit capture on a tab. Transferring it to the list releases the tab.
                if (event.target === event.currentTarget) finishScrub(event);
              }}
              onPointerLeave={event => {
                if (!gesture.current?.dragging) finishScrub(event);
              }}
            >
              {sampleSessions.map((session, index) => {
                const plannedY = minutesY(session.durationMinutes);
                const recordedY = session.syncedActivity && minutesY(session.syncedActivity.durationMinutes);
                const isRest = session.modality === "REST";
                return (
                  <Tabs.Trigger
                    className="landing-day"
                    value={session.day}
                    key={session.day}
                    aria-label={`${days[index]}, ${session.title}${isRest ? "" : `, ${session.durationMinutes} minutes planned`}${session.role === "KEY" ? ", key session" : ""}`}
                    style={{
                      "--day-height": `${plannedY / chartHeight * 100}%`,
                      "--day-order": index,
                    } as CSSProperties}
                  >
                    <span className="landing-day-point" data-key-session={session.role === "KEY" || undefined} aria-hidden="true" />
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
              "--day-progress": minutesY(sampleSessions[selected].durationMinutes) / chartHeight,
              "--day-y": `${minutesY(sampleSessions[selected].durationMinutes) / chartHeight * 100}%`,
            } as CSSProperties}>
              <span />
            </span>
          </div>
        </div>

        <div className="landing-workouts">
          {sampleSessions.map((session, index) => (
            <Tabs.Content
              key={session.day}
              value={session.day}
              forceMount
              aria-hidden={selected === index ? undefined : true}
              tabIndex={selected === index ? 0 : -1}
              className="landing-workout"
            >
              <WorkoutReadout session={session} />
            </Tabs.Content>
          ))}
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

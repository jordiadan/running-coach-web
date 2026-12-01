import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownRight, ArrowRight, ArrowUp, ArrowUpRight } from "lucide-react";
import RunningCoachBrand from "@/components/RunningCoachBrand";
import { SelectedWorkout, WeekMap } from "@/components/portal/WeeklyPlanScreen";
import coastalRun from "@/assets/landing/coastal-run.webp";
import coastalRunMobile from "@/assets/landing/coastal-run-mobile.webp";
import stride from "@/assets/landing/running-stride.webp";
import trail from "@/assets/hero-running.jpg";
import { sampleLongRun, sampleSessions, sampleWeekStart } from "./landing-sample-week";
import "./landing.css";

export default function LandingPage() {
  const [selectedDay, setSelectedDay] = useState("WED");
  const workout = sampleSessions.find(session => session.day === selectedDay) ?? sampleLongRun;

  function showWorkout(day: string) {
    setSelectedDay(day);
    requestAnimationFrame(() => {
      const tab = document.getElementById(`week-day-${day}`);
      tab?.focus({ preventScroll: true });
      tab?.scrollIntoView({ block: "nearest" });
    });
  }

  return (
    <div className="landing" id="landing-top">
      <a className="landing-skip" href="#landing-main">Skip to content</a>
      <header className="landing-header">
        <RunningCoachBrand />
        <nav aria-label="Main navigation">
          <a href="#sample-plan">Sample week</a>
          <a className="landing-nav-setup" href="#how-it-works">How it works</a>
          <Link to="/login">Log in <ArrowUpRight size={15} aria-hidden="true" /></Link>
        </nav>
      </header>

      <main id="landing-main" tabIndex={-1}>
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-hero-copy">
            <h1 id="landing-title">Know what<br /> to run.</h1>
            <p>Get a weekly running plan shaped by your goal, your schedule and the miles you already run.</p>
            <Link className="landing-action" to="/login">
              Build your plan <ArrowRight size={19} aria-hidden="true" />
            </Link>
          </div>
          <div className="landing-hero-scene">
            <picture className="landing-hero-image">
              <source media="(max-width: 700px)" srcSet={coastalRunMobile} width={660} height={782} />
              <img src={coastalRun} width={1536} height={1024} fetchPriority="high" alt="A runner following a coastal road at dawn" />
            </picture>
            <a className="landing-workout-link" href="#sample-plan" onClick={() => showWorkout(sampleLongRun.day)}>
              <div>
                <strong>{sampleLongRun.title}</strong>
                <span>Sunday · Sample workout</span>
              </div>
              <span className="landing-workout-minutes"><strong>{sampleLongRun.durationMinutes}</strong> min</span>
              <ArrowDownRight size={18} aria-hidden="true" />
            </a>
          </div>
        </section>

        <section id="sample-plan" className="landing-showcase" aria-labelledby="sample-title">
          <div className="landing-showcase-inner">
            <header className="landing-showcase-head">
              <h2 id="sample-title">Inside a<br /> training week.</h2>
              <p>See how easy miles, harder efforts, strength and rest fit together. Pick any day to open the workout.</p>
            </header>
            <div className="landing-demo weekly-plan" data-ui>
              <div className="landing-demo-caption">
                <strong>Sample week</strong>
                <span>Nov 30 – Dec 6</span>
              </div>
              <WeekMap
                sessions={sampleSessions}
                selectedDay={selectedDay}
                weekStartDate={sampleWeekStart}
                onSelect={setSelectedDay}
              />
              <SelectedWorkout
                session={workout}
                mobile={false}
                isCurrentWeek={false}
                isPending={false}
                saveMessage=""
                onComplete={() => {}}
                onSelectNext={setSelectedDay}
              />
            </div>
            <div className="landing-proof">
              <figure className="landing-stride">
                <img src={stride} width={960} height={640} loading="lazy" alt="" />
              </figure>
              <h3>From planned to recorded.</h3>
              <p>When an activity matches a workout, its distance and duration appear alongside the original plan.</p>
              <button type="button" className="landing-text-action" onClick={() => showWorkout("MON")}>
                See Monday’s recorded run <ArrowUpRight size={17} aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="landing-setup" aria-labelledby="setup-title">
          <figure className="landing-trail">
            <img src={trail} width={1920} height={1080} loading="lazy" alt="" />
          </figure>
          <div className="landing-setup-content">
            <h2 id="setup-title">Make it your week.</h2>
            <ol>
              <li><strong>Connect your training history.</strong><p>Sign in with Google and connect Strava or Intervals.icu.</p></li>
              <li><strong>Set your schedule and goal.</strong><p>Choose your running days and long-run day. Add a race target or train without a race date.</p></li>
              <li><strong>Open your plan.</strong><p>See the week’s focus and your running, strength and recovery sessions.</p></li>
            </ol>
          </div>
        </section>

        <section className="landing-close" aria-labelledby="close-title">
          <h2 id="close-title">Ready for your next run?</h2>
          <Link className="landing-action" to="/login">
            Build your plan <ArrowRight size={19} aria-hidden="true" />
          </Link>
        </section>
      </main>

      <footer className="landing-footer">
        <RunningCoachBrand />
        <div>
          <Link to="/privacy">Privacy policy</Link>
          <a href="#landing-top">Back to top <ArrowUp size={16} aria-hidden="true" /></a>
        </div>
      </footer>
    </div>
  );
}

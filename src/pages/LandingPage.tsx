import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUp, ArrowUpRight } from "lucide-react";
import RunningCoachBrand from "@/components/RunningCoachBrand";
import { SelectedWorkout, WeekMap } from "@/components/portal/WeeklyPlanScreen";
import finish from "@/assets/landing/course-finish.webp";
import LandingCourse from "./LandingCourse";
import { sampleSessions, sampleWeekStart } from "./landing-sample-week";
import "./landing.css";

export default function LandingPage() {
  const [selectedDay, setSelectedDay] = useState("MON");
  const workout = sampleSessions.find(session => session.day === selectedDay) ?? sampleSessions[0];

  return (
    <div className="landing" id="landing-top">
      <a className="landing-skip" href="#landing-main">Skip to content</a>
      <main id="landing-main" tabIndex={-1}>
        <LandingCourse />

        <section id="sample-plan" className="landing-sample" tabIndex={-1} aria-labelledby="sample-title">
          <div className="landing-inner">
            <div className="landing-sample-heading">
              <h2 id="sample-title">A week in motion.</h2>
              <p>Pick a day. See the workout and, when there’s a match, the run you recorded.</p>
            </div>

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
          </div>
        </section>

        <section className="landing-finish" aria-labelledby="finish-title">
          <img src={finish} width={1550} height={1034} loading="lazy" decoding="async" alt="" />
          <div className="landing-inner landing-finish-content">
            <ArrowDown className="landing-finish-mark" size={32} aria-hidden="true" />
            <h2 id="finish-title">Your next run<br /> starts here.</h2>
            <p>Connect Strava or Intervals.icu. Set your schedule and goal. Get your week.</p>
            <Link className="landing-action" to="/login">
              Build your plan <ArrowUpRight size={20} aria-hidden="true" />
            </Link>
          </div>
        </section>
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

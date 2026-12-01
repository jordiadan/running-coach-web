import { useLayoutEffect, useRef, useState } from "react";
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
  const workoutFrame = useRef<HTMLDivElement>(null);
  const workoutContent = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const frame = workoutFrame.current;
    const content = workoutContent.current;
    if (!frame || !content) return;

    let previousWidth = 0;
    let reservedHeight = 0;

    const reserveHeight = () => {
      const { width, height } = content.getBoundingClientRect();
      // Keep the closing scene in place as visitors switch to shorter workouts.
      reservedHeight = width === previousWidth ? Math.max(reservedHeight, height) : height;
      previousWidth = width;
      frame.style.minBlockSize = `${reservedHeight}px`;
    };

    reserveHeight();
    const observer = new ResizeObserver(reserveHeight);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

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
              <div className="landing-demo-workout" ref={workoutFrame}>
                <div ref={workoutContent}>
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

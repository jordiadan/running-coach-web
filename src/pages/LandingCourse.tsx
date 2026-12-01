import { useEffect, useRef } from "react";
import { useScroll } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowUpRight } from "lucide-react";
import RunningCoachBrand from "@/components/RunningCoachBrand";
import start from "@/assets/landing/course-start.webp";
import startMobile from "@/assets/landing/course-start-mobile.webp";
import { sampleSessions } from "./landing-sample-week";

const desktopCourse = [50, 704, 235, 692, 370, 735, 594, 671, 755, 625, 932, 581, 920, 489, 909, 400, 771, 452, 812, 359];
const mobileCourse = [50, 457, 267, 428, 546, 502, 744, 437, 862, 398, 986, 382, 927, 323, 878, 268, 906, 259, 951, 219];
const baseline = [50, 610, 150, 610, 250, 610, 350, 610, 450, 610, 550, 610, 650, 610, 750, 610, 850, 610, 950, 610];
const maximumMinutes = Math.max(...sampleSessions.map(session => session.durationMinutes));
const monday = sampleSessions[0];

function interpolate(from: number, to: number, amount: number) {
  return from + (to - from) * amount;
}

function between(value: number, from: number, to: number) {
  return Math.max(0, Math.min(1, (value - from) / (to - from)));
}

function coursePath(points: number[]) {
  return `M${points.slice(0, 2).join(" ")} C${points.slice(2, 8).join(" ")} C${points.slice(8, 14).join(" ")} C${points.slice(14).join(" ")}`;
}

export default function LandingCourse() {
  const film = useRef<HTMLElement>(null);
  const course = useRef<SVGPathElement>(null);
  const trace = useRef<SVGPathElement>(null);
  const { scrollYProgress } = useScroll({ target: film, offset: ["start start", "end end"] });

  useEffect(() => {
    const mobile = window.matchMedia("(max-width: 700px)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

    let lastFrame: number | undefined;
    let lastMobile: boolean | undefined;

    function draw(progress: number) {
      if (!film.current || !course.current || !trace.current) return;
      const frame = reduced.matches ? 0 : progress;
      const isMobile = mobile.matches;
      if (frame === lastFrame && isMobile === lastMobile) return;
      lastFrame = frame;
      lastMobile = isMobile;

      const shape = isMobile ? mobileCourse : desktopCourse;
      const flatten = between(frame, 0.21, 0.69);
      const points = shape.map((point, index) => interpolate(point, baseline[index], flatten));
      const path = coursePath(points);
      course.current.setAttribute("d", path);
      trace.current.setAttribute("d", path);

      const travelled = interpolate(0.13, 1, between(frame, 0, 0.78));
      const waypoint = trace.current.getPointAtLength(trace.current.getTotalLength() * travelled);
      const style = film.current.style;
      style.setProperty("--course-marker-x", `${waypoint.x / 10}%`);
      style.setProperty("--course-marker-y", `${waypoint.y / 8}%`);
      const wipe = between(frame, 0.10, 0.45);
      const bottom = interpolate(124, -35, wipe);
      style.setProperty("--course-wipe-left", `${bottom + 32}%`);
      style.setProperty("--course-wipe-right", `${bottom}%`);
      style.setProperty("--course-zoom", String(interpolate(1, 1.16, wipe)));
      style.setProperty("--course-photo", wipe === 1 ? "hidden" : "visible");
      style.setProperty("--course-type-travel", `${between(frame, 0, 0.25) * 7}vw`);
      const opening = 1 - between(frame, 0.15, 0.34);
      style.setProperty("--course-opening", String(opening));
      style.setProperty("--course-opening-links", opening > 0 ? "auto" : "none");
      const title = between(frame, 0.45, 0.59);
      style.setProperty("--course-title", String(title));
      style.setProperty("--course-title-visibility", title > 0 ? "visible" : "hidden");
      style.setProperty("--course-plot", String(between(frame, 0.51, 0.77)));
      style.setProperty("--course-bars", String(between(frame, 0.55, 0.87)));
      style.setProperty("--course-actual", String(between(frame, 0.75, 0.88)));
      style.setProperty("--course-drawn", String(travelled * 100));
    }

    function redraw() {
      draw(scrollYProgress.get());
    }

    redraw();
    const unsubscribe = scrollYProgress.on("change", draw);
    mobile.addEventListener("change", redraw);
    reduced.addEventListener("change", redraw);
    return () => {
      unsubscribe();
      mobile.removeEventListener("change", redraw);
      reduced.removeEventListener("change", redraw);
    };
  }, [scrollYProgress]);

  return (
    <section className="landing-course" ref={film} aria-labelledby="landing-title">
      <div className="landing-stage" aria-hidden="true">
        <picture className="landing-opening-photo">
          <source media="(max-width: 700px)" srcSet={startMobile} width={780} height={1170} />
          <img src={start} width={1800} height={1200} fetchPriority="high" alt="" />
        </picture>

        <div className="landing-board-heading">
          <strong><span>The week</span><span>takes shape.</span></strong>
          <p>Sample week · Planned and recorded minutes</p>
        </div>

        <div className="landing-board-plot">
          <div className="landing-board-days">
            {sampleSessions.map(session => (
              <div className="landing-board-day" key={session.day}>
                <div className="landing-board-bars">
                  {session.durationMinutes > 0 && (
                    <span className="landing-board-bar" style={{ height: `${session.durationMinutes / maximumMinutes * 100}%` }} />
                  )}
                  {session.syncedActivity && (
                    <span className="landing-board-bar is-actual" style={{ height: `${session.syncedActivity.durationMinutes / maximumMinutes * 100}%` }} />
                  )}
                </div>
                <span className="landing-board-day-name">{session.day}</span>
                <span>{session.durationMinutes ? `${session.durationMinutes}′` : "Rest"}</span>
              </div>
            ))}
          </div>
          <p className="landing-board-result">
            <span className="landing-board-key" />
            Monday <strong>{monday.durationMinutes} min planned</strong>
            <ArrowUpRight size={16} />
            <strong>{monday.syncedActivity?.durationMinutes} min recorded</strong>
          </p>
        </div>

        <svg className="landing-course-line" viewBox="0 0 1000 800" preserveAspectRatio="none" focusable="false">
          <path ref={course} className="landing-course-track" d={coursePath(desktopCourse)} />
          <path ref={trace} className="landing-course-trace" d={coursePath(desktopCourse)} pathLength="100" />
        </svg>
        <span className="landing-course-marker" />
      </div>

      <div className="landing-course-flow">
        <div className="landing-opening">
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

          <div className="landing-opening-foot">
            <span>Scroll to follow the route</span>
            <a href="#sample-plan">Explore the sample week <ArrowDown size={17} aria-hidden="true" /></a>
          </div>
        </div>
        <div className="landing-course-spacer" aria-hidden="true" />
      </div>
    </section>
  );
}

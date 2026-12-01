import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowRight, Check, Dumbbell, Footprints } from "lucide-react";
import RunningCoachBrand from "@/components/RunningCoachBrand";
import ThemeSwitcher from "@/components/ThemeSwitcher";
import heroImage from "@/assets/hero-running.jpg";
import scheduleImage from "@/assets/sample-schedule.webp";
import recordedImage from "@/assets/sample-recorded.webp";
import "./public.css";

const sampleSessions = [
  {
    label: "Easy run",
    title: "Easy aerobic run",
    prescription: "42 min planned · Low intensity",
    notes: "Keep the effort conversational from start to finish.",
    icon: Footprints,
  },
  {
    label: "Strength",
    title: "Single-leg strength",
    prescription: "30 min planned · Moderate intensity",
    notes: "Focus on single-leg stability, calves and glutes.",
    icon: Dumbbell,
  },
  {
    label: "Recorded run",
    title: "Easy aerobic run",
    prescription: "8.4 km recorded · 43.2 min",
    notes: "View the synced activity alongside the original 42-minute prescription.",
    icon: Check,
  },
] as const;

export default function LandingPage() {
  const [selected, setSelected] = useState(0);
  const session = sampleSessions[selected];
  const SessionIcon = session.icon;

  return (
    <div className="public-site">
      <header className="public-header">
        <RunningCoachBrand />
        <nav aria-label="Main navigation">
          <Link className="public-privacy-link" to="/privacy">Privacy</Link>
          <ThemeSwitcher />
          <Link className="public-login-link" to="/login">Log in</Link>
        </nav>
      </header>

      <main className="public-stage">
        <div className="public-first">
          <section className="public-intro">
            <h1>A week built<br />to run.</h1>
            <p>A personalized running plan shaped by your goal, your schedule and the training you already do.</p>
            <div className="public-intro-actions">
              <Link className="public-action" to="/login">Start training <ArrowRight size={18} aria-hidden="true" /></Link>
              <a className="public-text-link" href="#sample-plan">See a sample <ArrowDown size={16} aria-hidden="true" /></a>
            </div>
          </section>
        </div>

        <figure className="public-photo">
          <img src={heroImage} alt="A runner following a trail across an open mountainside" fetchPriority="high" />
        </figure>

        <div className="public-reading">
          <section id="sample-plan" className="public-section">
            <h2>Inside a training week</h2>
            <p>See what’s planned, open the prescription and compare it with a synced activity when one is available.</p>
            <fieldset className="public-sample-options">
              <legend className="sr-only">Sample session</legend>
              {sampleSessions.map((item, index) => (
                <label key={item.label}>
                  <input
                    type="radio"
                    className="sr-only"
                    name="sample-session"
                    checked={selected === index}
                    onChange={() => setSelected(index)}
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </fieldset>
            <div className="public-sample" data-ui aria-live="polite">
              <div className="public-sample-meta">
                <SessionIcon size={20} aria-hidden="true" />
                <span>Illustrative session</span>
              </div>
              <h3>{session.title}</h3>
              <p>{session.prescription}</p>
              <p>{session.notes}</p>
            </div>
            <div className="public-examples">
              <figure>
                <img
                  src={scheduleImage}
                  alt="The mobile week schedule with running, strength, mobility and rest days, plus planned and recorded durations and completion checks"
                  width={780}
                  height={1226}
                  loading="lazy"
                />
                <figcaption>Sample week and completion status</figcaption>
              </figure>
              <figure>
                <img
                  src={recordedImage}
                  alt="Mobile workout detail comparing a 42-minute plan with an 8.4-kilometre run recorded in 43.2 minutes"
                  width={780}
                  height={1150}
                  loading="lazy"
                />
                <figcaption>Sample activity compared with its prescription</figcaption>
              </figure>
            </div>
          </section>

          <section id="how-it-works" className="public-section">
            <h2>Set up your plan</h2>
            <ol className="public-steps">
              <li><h3>Connect a source</h3><p>Bring your training history from Strava or Intervals.icu.</p></li>
              <li><h3>Set your running goals</h3><p>Choose your running days, preferred long-run day and race target if you have one.</p></li>
              <li><h3>Open your week</h3><p>Read your coach’s focus and see the running, strength and recovery sessions on your schedule.</p></li>
            </ol>
          </section>

          <section className="public-section public-close">
            <h2>Get your first plan</h2>
            <Link className="public-action" to="/login">Start training <ArrowRight size={18} aria-hidden="true" /></Link>
          </section>
        </div>
      </main>

      <footer className="public-footer">
        <RunningCoachBrand />
        <Link to="/privacy">Privacy policy</Link>
      </footer>
    </div>
  );
}

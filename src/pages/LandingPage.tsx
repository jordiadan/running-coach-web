import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import RunningCoachBrand from "@/components/RunningCoachBrand";
import coastalRun from "@/assets/landing/coastal-run.webp";
import coastalRunMobile from "@/assets/landing/coastal-run-mobile.webp";
import stride from "@/assets/landing/running-stride.webp";
import trail from "@/assets/hero-running.jpg";
import schedule from "@/assets/sample-schedule.webp";
import recorded from "@/assets/sample-recorded.webp";
import "./landing.css";

const previews = [
  {
    label: "Week schedule",
    image: schedule,
    height: 1226,
    description: "See how easy miles, harder efforts, strength and rest fit together across seven days.",
    alt: "The Running Coach week schedule, with completed Monday and Tuesday sessions, threshold intervals on Wednesday, and an 85-minute Sunday long run.",
  },
  {
    label: "Recorded run",
    image: recorded,
    height: 1150,
    description: "See what you ran alongside what was planned. This easy run was planned for 42 minutes and covered 8.4 km in 43.2 minutes.",
    alt: "The Running Coach workout detail showing a synced 8.4-kilometre run, its planned and recorded durations, and the original plan.",
  },
] as const;

export default function LandingPage() {
  const [selected, setSelected] = useState(0);
  const preview = previews[selected];

  return (
    <div className="landing" id="landing-top">
      <a className="landing-skip" href="#landing-main">Skip to content</a>
      <header className="landing-header">
        <RunningCoachBrand />
        <nav aria-label="Main navigation">
          <a href="#sample-plan">The plan</a>
          <a className="landing-nav-setup" href="#how-it-works">How it works</a>
          <Link to="/login">Log in <ArrowUpRight size={15} aria-hidden="true" /></Link>
        </nav>
      </header>

      <main id="landing-main" tabIndex={-1}>
        <section className="landing-hero" aria-labelledby="landing-title">
          <div className="landing-poster">
            <picture className="landing-hero-image">
              <source media="(max-width: 700px)" srcSet={coastalRunMobile} width={660} height={782} />
              <img src={coastalRun} width={1536} height={1024} fetchPriority="high" alt="A distance runner on an open coastal road at dawn" />
            </picture>
            <h1 id="landing-title" className="landing-title">
              <span><span>Running</span></span>{" "}
              <span><span>Coach</span></span>
            </h1>
          </div>
          <div className="landing-hero-note">
            <p>A weekly running plan built around your goal, your schedule and the miles you already run.</p>
            <Link className="landing-action" to="/login">
              Build your plan <ArrowRight size={20} aria-hidden="true" />
            </Link>
          </div>
        </section>

        <section id="sample-plan" className="landing-showcase" aria-labelledby="sample-title">
          <div className="landing-showcase-head">
            <h2 id="sample-title">Inside a<br /> training week</h2>
            <p>Explore a sample week, then compare a recorded run with its original plan.</p>
          </div>
          <div className="landing-contact-sheet">
            <figure className="landing-stride">
              <img src={stride} width={960} height={640} loading="lazy" alt="" />
            </figure>
            <div className="landing-demo">
              <div className="landing-demo-info">
                <fieldset className="landing-preview-options">
                  <legend className="sr-only">Choose a sample view</legend>
                  {previews.map(({ label }, index) => (
                    <label key={label}>
                      <input
                        className="sr-only"
                        type="radio"
                        name="landing-preview"
                        checked={selected === index}
                        onChange={() => setSelected(index)}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </fieldset>
                <p className="landing-preview-copy" aria-live="polite">{preview.description}</p>
                <p className="landing-preview-note">App screenshot with sample data</p>
              </div>
              <figure className="landing-app-frame" data-ui>
                <img
                  key={preview.image}
                  src={preview.image}
                  width={780}
                  height={preview.height}
                  loading="lazy"
                  alt={preview.alt}
                />
              </figure>
            </div>
          </div>
        </section>

        <section id="how-it-works" className="landing-setup" aria-labelledby="setup-title">
          <div className="landing-setup-content">
            <h2 id="setup-title">Make it<br /> your week</h2>
            <ol>
              <li><strong>Connect your training history.</strong> Sign in with Google and connect Strava or Intervals.icu.</li>
              <li><strong>Set the days and the goal.</strong> Choose when you run and when to go long. Add a race target or train without a race date.</li>
              <li><strong>Open your plan.</strong> See the week’s focus and the running, strength and recovery sessions on your schedule.</li>
            </ol>
          </div>
          <figure className="landing-trail">
            <img src={trail} width={1920} height={1080} loading="lazy" alt="" />
          </figure>
        </section>

        <section className="landing-close" aria-labelledby="close-title">
          <h2 id="close-title">Your next<br /> run starts here</h2>
          <Link className="landing-action" to="/login">
            Build your plan <ArrowRight size={20} aria-hidden="true" />
          </Link>
        </section>
      </main>

      <footer className="landing-footer">
        <RunningCoachBrand />
        <div>
          <Link to="/privacy">Privacy policy</Link>
          <a href="#landing-top">Back to top <ArrowDown className="landing-up" size={16} aria-hidden="true" /></a>
        </div>
      </footer>
    </div>
  );
}

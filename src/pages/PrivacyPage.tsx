import RunningCoachBrand from "@/components/RunningCoachBrand";
import "./public.css";

export default function PrivacyPage() {
  return (
    <div className="public-site min-h-svh">
      <header className="public-header">
        <RunningCoachBrand />
      </header>

      <main>
        <article className="privacy-article">
          <h1>Privacy policy</h1>
          <p className="privacy-updated">Last updated: March 2026</p>

          <section>
            <h2>What we collect</h2>
            <p>
              We collect the minimum information needed to generate your training plan:
              your running goals, fitness level, available days, and any preferences you share.
              If you create an account, we store your email address.
            </p>
          </section>

          <section>
            <h2>How we use it</h2>
            <p>
              Your data is used solely to generate and refine your weekly running plan.
              We do not sell, share, or monetize your personal information in any way.
            </p>
          </section>

          <section>
            <h2>Data storage</h2>
            <p>
              Your information is stored securely and encrypted at rest.
              You can request deletion of all your data at any time by contacting us.
            </p>
          </section>

          <section>
            <h2>Cookies</h2>
            <p>
              We use only essential cookies required for authentication and session management.
              No tracking or advertising cookies are used.
            </p>
          </section>

          <section>
            <h2>Contact</h2>
            <p>
              Questions about your privacy? Reach out at{" "}
              <a href="mailto:privacy@runningcoach.app">privacy@runningcoach.app</a>
            </p>
          </section>
        </article>
      </main>
    </div>
  );
}

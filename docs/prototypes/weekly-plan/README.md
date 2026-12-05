# Course Trace weekly plan prototype

Open [index.html](index.html) directly in a browser from this checkout. The prototype uses an illustrative week and needs no account or API. It opens on Friday, December 4.

On desktop, the course follows the week beside the selected workout. The solid line reaches Today and the dotted line continues ahead. Today remains labeled when another workout is selected. On a phone, a compact course above the workout shows every date and its status, with planned minutes for today and the days ahead. Select any day to update the briefing in place. **Full schedule** expands the same course to show titles, comparisons, key sessions, and execution feedback. Selecting a day in the full schedule returns to the compact view.

The overview labels each state in words. Planned and recorded durations share a 0–90 minute scale, with exact values beside each bar. Monday shows 42 minutes planned, 43.2 recorded, and the fixture’s execution score and intensity verdict. Tuesday’s manual completion, Wednesday’s unconfirmed key session, Thursday’s scheduled rest, and the remaining workouts are visible without opening them.

The selected workout uses the same composition across the week. Planned time leads beside the title until a result is available. The recorded result brings distance, duration and execution quality forward. The original prescription and coaching context sit together below. The prototype uses Barlow Condensed, DM Sans, and the existing Course Trace color tokens. Selection motion follows the course and respects reduced-motion preferences.

## Review flow

1. Read Friday’s workout and use **Up next** to open Saturday. Continue to Sunday, then use **Today** to return.
2. Open Monday from the week and compare the overview with its recorded result. Use the arrow keys to browse days and Enter to move focus to the selected workout.
3. Mark Friday complete, check the revised week summary, and undo. Open **Prototype data and edge cases** to try recorded without completion, insufficient evidence, a missing session, an empty week, and an unavailable week.

## Data

The fixture mirrors the repository’s [illustrative week](../../../src/pages/landing-sample-week.ts). Instructions retain their wording and line breaks. Coaching context comes from the fixture’s placement reasons and notes. Execution feedback follows the portal’s eligibility rules, using the supplied score and verdicts. The simulated completion toggle resets on reload. Live week navigation, provider actions, goal and week review, data fetches, and persistent completion remain in the portal.

## Reproduce the review

From the repository root, using the installed Playwright dependency and Chrome:

```sh
node docs/prototypes/weekly-plan/capture.mjs /private/tmp/running-coach-pr35-course-trace
```

The script verifies keyboard and touch navigation, completion and undo, scenario states, common duration baselines, original instructions, reduced motion and layout at six widths. It captures the running prototype at desktop and phone sizes. Captures stay outside the repository.

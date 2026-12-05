# Weekly Plan prototype review

Open `index.html` in a browser and switch concepts in the header. Each concept opens on Friday’s workout. Changing concepts keeps the selected day. The prototype runs locally without a server or credentials.

The review task is to open the plan as a runner, recognize today and the next session, then check whether Monday’s easy run matched its plan. On desktop and phone, also check whether Wednesday’s unconfirmed key workout reads differently from Tuesday’s manual completion and Thursday’s rest.

| Concept | How the week and workout work together | What to weigh in review |
| --- | --- | --- |
| **Briefing** | The week is a ruled agenda beside one juniper workout surface. The selected day becomes a prescription and coach’s note. On phones the week becomes a date strip above the same reading surface. | The closest to opening a note from a coach. The desktop agenda makes pending and confirmed outcomes easy to distinguish. On phones, the week’s status vocabulary depends on symbols and the day-symbol key. |
| **Week in minutes** | Seven common-scale columns compare planned and recorded time. The selected day opens onto a detailed comparison using the same two measures. Today remains tinted when another day is selected. | The clearest view of the week’s distribution and Monday’s recorded effort. The plot occupies prime space on a phone, especially when the runner came to read one simple workout. The chart depicts time, with importance shown separately by the key-session diamond. |
| **Session card** | The selected workout leads in one oxblood field. The plan, coach’s focus and following session sit together, with earlier work and upcoming training in two bands beneath. | The fastest path from opening the app to reading today’s instructions. On a phone, Sunday’s key run is below the fold. A runner scanning the whole week reaches the full schedule later here than in the other two concepts. |

## Data and states

- All three use the repository’s existing [illustrative week](../../../src/pages/landing-sample-week.ts), with Friday, December 4 as the fixed reference day. Monday’s evaluation, distance and durations are copied verbatim. Wednesday’s workout is elapsed with completion unconfirmed. The week counts two completed and three still scheduled, including today.
- The recorded-only scenario keeps Monday’s activity and removes confirmed completion and evaluation. The insufficient-evidence scenario uses the existing backend `INSUFFICIENT_EVIDENCE` contract. The missing-session scenario removes Saturday’s plan entry. Empty and unavailable weeks are also available under **Prototype data and edge cases**.
- Planned and recorded lengths are read from the fixture. The 90-minute axis is a chart scale. Workout instructions retain the source wording. The only new coaching sentence carries Monday’s existing conversational-effort cue forward from the fixture’s `TOO_HIGH` intensity verdict.
- The fixed week and local completion toggle are for review. The portal’s date navigation, provider actions, goal and week review, data fetches and persistent completion still live in the production implementation.

## Design assessment

Course Trace contributes four things to all three designs: today is prominent independently of selection, the key diamond survives, completion and recorded time are separate, and the original plan stays available alongside the result. The duration chart in Measures carries the shared-scale comparison furthest. No direction uses a route or draws interval timings from prose.

| Review criterion | Briefing | Week in minutes | Session card |
| --- | --- | --- | --- |
| Athlete orientation | Chronological agenda gives the selected session context. | Today tint and selected underline answer different questions. | Today is dominant immediately. When a past workout is open, the return action matters more. |
| Plan versus execution | Plain enough to read as part of the coach’s note. | Paired stems expose the existing recording before selection. | The duration figures feel integral to the session. Weekly context drops lower when the result panel grows. |
| Phone scan | Seven days fit at once. The day-symbol key carries detail beyond the icon. | It preserves the chart on a phone, with smaller labels and an extra decoding step. | Full text labels survive. The athlete has to scroll further to see what remains. |

All three update through arrow keys or touch. Enter or Space takes keyboard focus to the selected workout. The short workout and bar transitions respect reduced motion.

Taste’s artifact, chapter and subject-specific composition prompts shaped the three directions. The desktop comps supplied the main geometry, typography mood and color proportions. The browser builds use the confirmed fixture values, phone layouts derived from each composition, and time visualizations backed by the portal’s fields. Generated comp values and interval diagrams were excluded from the evidence.

Taste’s public-site checks flagged functional day labels, grid rules, compact app sections and the absence of photography and load choreography. Both public-site checkers returned open findings. The app-specific review tightened chart and date legibility, corrected a 320px overflow and rebalanced the palettes. Impeccable’s final browser scan retained one intentional palette finding for the Session card’s bone ground at both widths. The project's design-system hook also flagged Georgia and Helvetica Neue, two intentional prototype typefaces. No rule suppressions were added. This is a designer review with automated evidence, with user review still pending.

## Reproduce the review evidence

From the repository root, with the existing Playwright dependency and Chrome installed:

```sh
node docs/prototypes/weekly-plan/capture.mjs /private/tmp/running-coach-pr35-review
```

The script records desktop (1440×900) and phone (390×844) for each concept, with arrival and comparison screenshots. It also checks 320, 390, 768, 1024 and 1440 widths, keyboard selection and the 44px date targets, reduced motion, and the shared missing-data scenarios. The recordings and screenshots stay outside the repository.

Review all three against the same week before deciding which progression model to carry into production.

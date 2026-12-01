---
name: Running Coach
description: "Training fieldbook. Today leads, the week stays close, and training evidence stays tied to the prescription."
colors:
  background: "hsl(40 20% 97%)"
  foreground: "hsl(30 10% 12%)"
  primary: "hsl(160 30% 28%)"
  field-ground: "#202b23"
  field-ink: "#f4f6e9"
  field-muted: "#c0cdbb"
  field-accent: "#dceda2"
  strava: "#fc5200"
typography:
  display:
    fontFamily: "Barlow Condensed"
    fontWeight: 600
  body:
    fontFamily: "DM Sans"
    fontWeight: 400
rounded:
  focus: "4px"
  control: "6px"
  small-surface: "8px"
  provider-mark: "12px"
  status-surface: "16px"
  pill: "9999px"
---

# Running Coach

Training fieldbook is the shared visual direction. The portal uses condensed
headlines, open schedules, compact labels and one pine-green field for today's
prescription. Lime identifies the primary completion action on that field.
DM Sans carries reading text, controls and tabular data. The four saved theme
choices use the semantic tokens in `src/index.css`; the pine and lime roles
create a consistent focal point across those themes.

## Weekly plan

Today's prescription leads on the current week, followed by the next session and
the chronological schedule. A missing day is left unplanned. The seven-day strip
opens and focuses its matching schedule row. Past and future weeks use the same
schedule and backend-controlled week navigation.

Each schedule row states its date, modality, intensity, planned minutes and
completion state. The duration bars use the longest planned training session in
the displayed week as their scale. Expanded rows show the prescription and
strength focus. When a synced activity is available, a paired bar comparison uses
the longer of planned and recorded duration, with both values labeled. Recorded
distance, provenance, execution feedback and manual completion retain their
distinct meanings.

The week's focus, available summary metrics and race timeline form one
supporting column from 900px. On phones the same information follows the
schedule. The fixed mobile destination bar gives Plan, Connect and Profile
thumb-sized targets. From 900px those destinations move into the top bar.

Session details reveal in place, with visible focus on the trigger. Completion
checks and duration bars animate changes to real data, and reduced motion skips
spatial transitions. Loading, unavailable, empty, retry and pending save states
remain explicit. Goal outcomes and next-goal navigation retain their eligibility
and focus rules.

## Setup and settings

Setup uses a labeled three-step strip, a single task and a primary action per
step. The current task and real readiness drive the state. Provider selection
keeps the existing native radio controls and authorization flow. Connect uses
stacked provider rows with separate status, capabilities and actions. Profile
places editable sections on the page and groups identity and heart-rate zones
as supporting context. Save feedback, form constraints and discard confirmation
use the existing workflow.

## Public pages

The landing page uses Taste's split stage. The existing trail photograph stays
in view alongside the reading column on desktop. On mobile the introduction and
sign-in action precede the photograph. Visitors can switch between labeled
sample prescriptions and a recorded run using native radio controls. Login
shares the split composition. Privacy and the fallback route use the reading
layout.

`src/assets/hero-running.jpg` is the incumbent project asset. The two WebP
product examples come from local Chromium captures of the redesigned portal
with a synthetic athlete and intercepted API responses. They show illustrative
sessions and carry no athlete, account or provider connection data. Production
page motion consists of a restrained photo entrance and staged content reveals,
with a reduced-motion fallback.

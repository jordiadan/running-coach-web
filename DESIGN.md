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
headlines, compact labels and a pine-green field for the weekly schedule. Lime
connects the selected date, confirmed completion marks and the primary action.
DM Sans carries reading text, controls and tabular data. The four saved theme
choices use the semantic tokens in `src/index.css`; the pine and lime roles
create a consistent focal point across those themes.

## Weekly plan

A seven-day map and a single workout panel share one surface. The map defaults
to today on the current week, then the next session or first available session.
Selecting a day updates the panel in place. Seven chronological positions stay
visible at 320px with 44px targets for available days. Missing dates and rest
days remain distinct. Arrow keys move among available days and Home and End
jump to the first and last. Backend week navigation retains its existing rules.

Outlined bars show planned time and solid bars show recorded activity on the
same zero-to-maximum scale. Each check represents completion independently of
the recorded bar. The workout panel shows canonical instructions, approved
coaching notes and strength focus when supplied. Recorded results lead on mobile
when present. Desktop places the prescription and recorded result side by side.
The result shows exact durations, distance, the provider link and eligible
execution feedback.

Focus, metrics and race outcomes form a separate Week review below the
workout. Week review follows the same order on desktop and mobile. The fixed
mobile destination bar gives Plan, Connect and Profile thumb-sized targets.
From 900px those destinations move into the top bar.

The map's selection surface springs between dates. The new workout content
settles into place and completion marks animate changes to the saved state.
Reduced motion updates immediately. Loading, unavailable, empty, retry and
pending save states remain explicit. Goal outcomes and next-goal navigation
retain their eligibility and focus rules.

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

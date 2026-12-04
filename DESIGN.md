---
name: Running Coach
description: "Course Trace. The week is a course, each workout is a station, and training evidence stays tied to the prescription."
colors:
  background: "hsl(40 20% 97%)"
  foreground: "hsl(30 10% 12%)"
  primary: "hsl(160 30% 28%)"
  field-ground: "#202b23"
  field-ink: "#f4f6e9"
  field-muted: "#c0cdbb"
  field-accent: "#dceda2"
  course-night: "#09172d"
  course-board: "#132d5d"
  course-paper: "#f6f7ed"
  course-muted: "#c1d0ed"
  course-signal: "#e4fa62"
  course-recorded: "#a4d8ff"
  course-error: "#ffb6a8"
  course-rule: "#547098"
  strava: "#fc5200"
  landing-night: "#09172d"
  landing-board: "#132d5d"
  landing-white: "#f6f7ed"
  landing-muted: "#c1d0ed"
  landing-signal: "#e4fa62"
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

Course Trace carries a runner’s route from the public site into the training
week. On the landing it follows the road. In the app, the selected day guides
the athlete to the prescription and its recorded result.

## Foundations

- `src/course-tokens.css` defines the app’s course roles. Night frames
  navigation and sign-in. Cobalt holds plotted data and setup progress.
  Lime marks the current day, the selection and planned time. Sky blue is reserved for
  recorded activity on the plot. A check confirms completion independently.
- Reading surfaces and controls follow the athlete’s saved theme. Branded
  plot, navigation and setup surfaces keep their own high-contrast palette
  across themes. Provider marks and heart-rate bands keep their meanings.
- Barlow Condensed carries editorial headings and large measures. DM Sans
  carries instructions, forms and controls. Dates and comparisons use
  tabular figures. Use lines and spacing to group content and keep the
  prescription in a readable measure.
- The app shares fluid gutters and 4px control corners. Plot fields use
  straight edges. Independent objects such as provider marks and the
  draggable schedule retain their own shape.

## Training week

Today leads, with the next or first available session as fallback. Phones use a
compact date strip above the workout. The Schedule sheet gives exact titles,
statuses and durations at both sizes. Today stays labeled as the selected day moves. The
current week shows confirmed completions and workouts still scheduled for today
or later. Rest, missing days and workouts with recorded activity are excluded
from the remaining count.

The desktop plot places planned and recorded durations side by side on one
scale. Circles mark planned sessions, diamonds identify key workouts and a muted
circle at zero marks prescribed rest. A blank date indicates missing plan data.
A check confirms completion independently of recorded duration. An elapsed
workout without a result has unconfirmed completion. Date tabs support arrow
keys, Home and End and announce the status and durations.

Workout instructions use the canonical backend text verbatim. Keep modality,
intensity and completion beside the title, with planned minutes for workouts
without recorded activity. Coaching notes sit beside the prescription on wide
screens. On phones they open on demand when instructions are available and stay
visible when they are the only guidance. Recorded sessions lead with distance and the paired
planned and recorded durations. Eligible feedback groups the score with its
duration, intensity and structure verdicts. The source link follows the
comparison. On phones the original prescription opens beneath the result.
Draw interval segments only when structured timing is available from the backend.

Week review holds the objective, metrics and race goal. On phones it starts
expanded when the race goal has an available action. Navigation moves from the
bottom bar to the header at 900px. Loading, unavailable, empty and error states
retain week navigation and expose a retry where the existing workflow allows it.

## Setup and settings

Setup uses a labeled checkpoint line above the task on phones and to its left
on desktop. The line and completed checkpoints reflect server progression.
The desktop index includes the selected source and saved profile status.
The current task owns its heading and primary action. Source selection uses one
set of native radios and one
authorization action. First-plan preparation, failure and readiness show the
next available action and keep the saved setup available on demand.

Connections put the active provider in a Course Trace field and give the
available provider a separate action row. Switching guidance opens on demand.
Profile uses a sticky desktop index and a compact mobile index to jump to
personal details, training days, the race goal when present and heart-rate zones.
A flag in the editable week follows the preferred long run day. Keep save
feedback adjacent to the submit action and preserve draft protection and
source replacement confirmation.

## Authentication and motion

Sign-in uses the existing Course Trace road photograph. A diagonal cut
separates photograph and sign-in on wide screens. On phones the form comes
first and the photograph follows. Privacy and the fallback route use the
same header with a focused reading layout.

Motion explains selection or progress. A shared spring moves the guide
between workout dates. The selected workout settles over 220ms and the
execution rail fills once over 360ms. Recorded duration bars fill over 260ms.
Destination changes swap the content immediately. The setup heading and action
communicate readiness immediately,
as the check draws in once. Reduced motion keeps the guide, check and rail in
their final position and suppresses spatial transitions.

## Public landing page

Course Trace uses full-bleed running photography, Barlow Condensed display
type, and a yellow course line on a cobalt stage. As the opening photograph
shutters away, the line bends into the planned durations for seven selectable
days. The local sample uses the same session data shape as the portal. The
full-width plot is a scrubber with labeled day tabs, a moving crosshair and
diamond markers for key runs. The selected workout pairs its place in the
week with a session readout. Planned and synced durations share a scale,
interval segments reflect time and effort, and the synced example shows
execution feedback. On phones the workout stacks beneath the plot. Vertical
scroll and pinch zoom remain available over the touch surface.

The line leaves the plot as the road photograph opens and the closing title
emerges. Opening and closing paths follow separate screen-specific geometry.
The photographs are existing ImageGen campaign imagery. Reduced motion keeps
both photographs and the fully formed chart in the normal scroll flow. The
primary action leads to the existing sign-in flow.

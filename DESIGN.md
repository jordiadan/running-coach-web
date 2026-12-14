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
  Lime marks the current day, selection and planned time. Sky blue identifies
  activity evidence and completion states. A check confirms completion independently.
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

Today leads, with the next or first available session as fallback. The cobalt
course sits beside the workout on wide screens and above it on phones. The same
day tabs expand in place on phones to show session titles, duration comparisons
and eligible execution scores. The compact course fits seven touch targets
on one row when space allows. Its markers and short labels show workout types,
status, upcoming minutes and key sessions. Detailed execution verdicts sit with
the recorded workout.

The solid trace reaches Today and the dashed trace continues ahead. Today keeps
its label when the selection moves. Past weeks use a solid trace and future weeks
use a dashed one. The summary distinguishes confirmed completions, unconfirmed
workouts, recordings awaiting confirmation and workouts still scheduled. A check
means the workout is confirmed complete. A recorded activity can have a result
without a check. Scheduled rest and unavailable days have separate markers.
Arrow keys, Home and End move between days. Enter or Space focuses the workout.
The side guide follows the selection and updates immediately with reduced motion.

Workout instructions use the canonical backend text verbatim. Planned minutes
sit beside the title until a recorded result is available. The result leads with
distance and the activity source, then compares planned and recorded durations
on the same scale as the course. Eligible feedback retains the execution score
and duration, intensity and structure verdicts. The original prescription
follows the result. Coaching context sits beside the prescription on wide
screens. On phones it opens on demand when instructions are available and stays
visible when it is the only guidance. Workout surfaces use the active theme's
colors and the course retains the shared cobalt palette.

Week review holds the objective, metrics and race goal. On phones it starts
expanded when the race goal has an available action. Navigation moves from the
bottom bar to the header at 900px. A dated skeleton covers the first read.
Preparation, unavailable plans and read errors sit directly below the week
navigator, with one recovery action when available. Ready sessions replace the
status in place and the selected destination stays put.

## Setup and settings

Setup uses a labeled checkpoint line above the task on phones and to its left
on desktop. The line and completed checkpoints reflect server progression.
The desktop index includes the selected source and saved profile status.
The current task owns its heading and primary action. Source selection uses one
set of native radios and one authorization action. After the profile is saved
and setup is complete, the portal opens the requested destination.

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
Destination changes swap the content immediately. Setup advances when a
checkpoint completes. Reduced motion keeps the guide, check and rail in their
final position and suppresses spatial transitions.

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

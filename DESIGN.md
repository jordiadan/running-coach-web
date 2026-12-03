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

Training fieldbook is the shared visual direction. The portal uses condensed
headlines, compact labels and a pine-green field for the workout or schedule. Lime
connects the selected date, confirmed completion marks and the primary action.
DM Sans carries reading text, controls and tabular data. The four saved theme
choices use the semantic tokens in `src/index.css`; the pine and lime roles
create a consistent focal point across those themes.

## Weekly plan

The current week opens on today, then falls back to the next session or the
first available session. At wider widths, a seven-day map and workout panel
share one surface. Arrow keys move among available days and Home and End jump
to the first and last. The selection surface springs between dates.

On phones, the workout takes the full width. Its pine header carries the date,
title, status and prescribed duration. The week navigator shows the training
week and a completion count when available. The Today action returns to today's
session from another day or week. The reading area leads with the
instructions, strength focus or recovery notes. When an activity is recorded,
exact durations, distance, the provider link and eligible execution feedback
lead instead. The original prescription and secondary coaching notes open on
demand. Completion follows the workout content.

The Schedule button opens a bottom sheet with full-width chronological rows.
Titles lead, with modality and intensity below. Planned and recorded durations
align at the trailing edge beside explicit completion checks. The desktop map
keeps its shared duration scale. Rest and unscheduled dates
remain distinct. Picking a session closes the sheet and focuses its title.
Close, Escape and a downward drag dismiss the sheet.

Week review groups the week's focus, metrics and race goals. On phones it
opens on demand and starts expanded when a race action is available. The
fixed mobile destination bar gives Plan, Connect and Profile thumb-sized
targets. From 900px those destinations move into the top bar.

Workout content settles into place between selections. Reduced motion removes
the selection and sheet transitions. Loading, unavailable, empty, retry and
pending save states remain explicit. Backend week navigation, completion
eligibility and goal outcomes keep their existing rules.

## Setup and settings

Setup uses a labeled three-step strip, a single task and a primary action per
step. The current task and real readiness drive the state. Provider selection
keeps the existing native radio controls and authorization flow. Connect uses
stacked provider rows with separate status, capabilities and actions. Profile
places editable sections on the page and groups identity and heart-rate zones
as supporting context. Save feedback, form constraints and discard confirmation
use the existing workflow.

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

Login uses the existing split composition. Privacy and the fallback route use
the reading layout. These surfaces use the shared system above.

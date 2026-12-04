---
version: 1
slug: "src-components-portal-weeklyplanscreen-tsx"
primary_target: "src/components/portal/WeeklyPlanScreen.tsx"
related_targets:
  [
    "src/components/portal/WeekNavigator.tsx",
    "src/components/portal/weekly-plan.css",
    "src/components/portal/weekly-plan-mobile.css",
  ]
---

# Weekly training view

Mode: Operate. The runner arrives to read a workout, inspect their week, or
understand a recorded result. The first selection follows today, then the
next or first available session.

## Direction

The week is a course. Seven stations trace a continuous route across the
screen. On phones the course turns back in a hairpin so the full week stays
within reach. Selecting a station opens its workout directly below the route.

- The brighter trace marks days passed. Today stays marked when the runner
  inspects a different station. The completion count and bar use confirmed
  workout completions. Route geometry carries no training measurements.
- Key sessions use a diamond. Completed, missed, planned, rest, unavailable
  and recorded sessions each have a visible state. Past sessions with unknown
  completion show “No result.”
- The selection ring moves between stations. Arrow keys move through available
  stations in chronological order. Schedule compares planned and recorded
  durations on a shared scale. Choosing a day there focuses its workout title.
- The backend’s canonical instructions remain exact. The reading area keeps
  instructions prominent and puts coaching notes in the margin or a disclosure.
  Results lead with distance and planned versus recorded duration, then eligible
  execution feedback. The original plan stays available.
- The review gathers the week objective, training snapshot and race goal.
  Loading, empty, retry and pending save states preserve the existing server
  behavior. Reduced motion keeps all selection and status indicators visible.

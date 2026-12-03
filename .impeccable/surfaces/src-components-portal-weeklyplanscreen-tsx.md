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

The route from Course Trace becomes an interactive duration plot. An agenda
made exact titles easy to scan but pushed today below preceding sessions.
An adjacent-day deck made the workout prominent but buried non-adjacent days.
The selected direction keeps the whole week within reach and preserves a
single reading surface. The phone shows a short trace and offers the full
agenda in the existing Schedule sheet.

- Planned points and recorded stems share a duration scale. Key sessions use
  diamonds. Rest and no plan remain distinct. Completion has its own check.
- Selecting a date moves the crosshair and updates the prescription or result
  below it. Arrow keys, Home and End work at both sizes. Choosing a day from
  the sheet focuses its workout heading.
- The backend’s canonical instructions remain exact. Results lead with
  distance and planned versus recorded duration, then eligible execution
  feedback. The original plan stays available.
- Loading, empty, retry and pending save states preserve the existing server
  behavior. Reduced motion keeps all selection and status indicators visible.

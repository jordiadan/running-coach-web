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

The workout is the primary reading surface. The phone keeps a compact date strip
and uses the Schedule sheet for detailed comparisons. Desktop retains the
cobalt duration plot with separate planned and recorded stems on a shared scale.

- The progress summary counts confirmed completions and workouts still scheduled
  for today or later. Today keeps its text label when selection moves.
- Rest, unavailable sessions, recorded activity and confirmed completion have
  separate meanings. Past workouts without a recording or confirmed completion
  show “Completion unconfirmed.” Key sessions keep their diamond.
- Arrow keys, Home and End move between available days. Choosing a workout from
  the Schedule sheet focuses its heading. The selection guide and workout
  transition respect reduced motion.
- Keep canonical workout instructions verbatim. Coaching notes sit in a margin
  on wide screens and a disclosure on phones when instructions are available.
  Results lead with distance and planned versus recorded duration, then eligible
  feedback. The original plan stays available.
- Week review gathers the objective, training snapshot and race goal. Loading,
  empty, retry and pending save states preserve existing server behavior.

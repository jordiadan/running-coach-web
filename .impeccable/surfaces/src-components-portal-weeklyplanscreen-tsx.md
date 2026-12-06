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

The workout is the primary reading surface. The dated cobalt course sits next
to it on desktop and becomes a compact, expandable overview above it on phones.

- Today stays labeled as the selected day moves. The solid course reaches Today
  and a dashed course continues ahead. Workout status and key sessions are
  readable in the compact overview. The full schedule adds titles, a shared
  duration scale and eligible execution feedback.
- Weekly progress distinguishes confirmed completions, recordings awaiting
  confirmation, unconfirmed past workouts and sessions still scheduled. Rest
  and unavailable days keep their own markers.
- Arrow keys, Home and End move between days. Enter or Space goes from the
  selected day to the workout. Choosing a day by touch or mouse in the full
  mobile schedule returns to the compact view. Reduced motion updates the
  selected-day guide and workout immediately.
- Keep canonical workout instructions verbatim. Recorded activity compares
  planned and recorded durations with the course scale and shows eligible
  feedback. The original prescription stays visible. Coaching context sits in
  a margin on wide screens and opens on demand on phones when instructions
  are available.
- Week review gathers the objective, training snapshot and race goal. Loading,
  empty, retry and pending save states preserve existing server behavior.

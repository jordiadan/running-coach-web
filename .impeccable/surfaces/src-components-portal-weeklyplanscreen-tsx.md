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

Seven aligned days separate elapsed training, today and the days ahead. The
week fits across a phone, with the selected workout immediately below it.

- The rule above the days marks calendar progression. Today keeps its accent
  when the selection moves. The summary shows confirmed completions and planned
  training still ahead, including today's session if it's still planned.
- Shape and text distinguish completed, recorded, missed, planned, rest and
  unavailable days. Past sessions with unknown completion show “No result.”
  A diamond marks key workouts independently of their status.
- Paired bars compare planned and recorded minutes on one scale across the
  week. A manual completion without a recording shows the planned bar alone.
  The overview shows modality on phones and workout titles on wider screens.
- Arrow keys move through available dates in order. Schedule gives full titles
  and exact durations, and choosing a workout there focuses its title.
- The backend’s canonical instructions remain exact. The reading area keeps
  instructions prominent and puts coaching notes in the margin or a disclosure.
  Results lead with distance and planned versus recorded duration, then eligible
  execution feedback. The original plan stays available.
- Week review gathers the objective, training snapshot and race goal. Loading,
  empty, retry and pending save states preserve existing server behavior.
  Reduced motion keeps all selection and status indicators visible.

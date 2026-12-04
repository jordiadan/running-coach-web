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

The week is a roadbook. A dated index lets the runner pick a station, and the
workout opens beside it on wide screens. On phones the index compresses to a
date strip, and the Schedule sheet supplies the full week on demand. The
workout title leads in a Course Trace field. Track markings identify the
brand and carry no training measurements.

- Planned and recorded lengths share a duration scale. Key sessions use a
  diamond. Rest, missing data and completion each have a visible state.
- Moving between dates updates the workout and date labels immediately.
  The selection mark follows the direction of the index. Choosing a day from
  Schedule focuses its workout heading.
- The backend’s canonical instructions remain exact. The reading area keeps
  instructions prominent and puts coaching notes in the margin or a disclosure.
  Results lead with distance and planned versus recorded duration, then eligible
  execution feedback. The original plan stays available.
- The review gathers the week objective, training snapshot and race goal.
  Loading, empty, retry and pending save states preserve the existing server
  behavior. Reduced motion keeps all selection and status indicators visible.

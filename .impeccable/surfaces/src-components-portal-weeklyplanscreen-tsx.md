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

Scope: authenticated weekly plan. Mode: Operate. Runners need to see the shape
of the week, read the right prescription and review recorded workouts in place.

## Mobile directions

The seven-column map concentrated labels, data and controls above the content
runners need on arrival. The 390px baseline fit the map but pushed the
prescription below the completion action and partly beneath the fixed navigation.

Taste's composition prompts produced three mobile interaction models.

| Direction | Arrival and navigation | Impeccable critique |
| --- | --- | --- |
| Workout first | Treat the selected session as a printed workout card. Open the full week from a bottom sheet. | A runner can start reading immediately and jump to any date in two taps. The weekly shape moves behind a clearly labeled control. |
| Vertical agenda | Scan the week chronologically. Expand a session in its own row for instructions or results. | Good for planning and comparison. Rows above the expanded workout use the first viewport and push the prescription down as the week progresses. |
| Day deck | Open one workout per page. Swipe or use adjacent-day buttons to move through the week. | Good for browsing consecutive workouts. Non-adjacent days cost several steps, and the deck hides weekly load without a separate index. |

The workout-first direction puts the task first. The sheet uses the agenda's
readable chronology and aligns exact durations for quick scanning. The desktop
map uses a shared scale for comparisons. This is an app surface, so it uses
training content and typography in place of Taste's landing-page photography,
decorative stationery edges and reveal sequences.

## Direction

**Task:** Find today's prescription before training or understand the recorded
result afterward. Keep the date, training type, intensity and status beside the
session title. Make the current plan, another date and Week review predictable
to find from one screen.

**Composition:** A full-width pine workout header, large condensed title and
single reading column. Recorded sessions lead with measured results and
comparison. Coaching notes and the original plan disclose when relevant.

**Interaction:** The mobile week navigator carries the week type and completion
count. Today returns directly from another session or week. The schedule is a
scrollable bottom sheet. Selecting a day or returning to Today focuses the
workout title. The close button, Escape and dragging the handle dismiss the
sheet and restore trigger focus. Week review opens for actionable race states.
Week controls stay in the same position for unavailable plans.

**States:** Prescriptions, manual completion, recorded activity, strength,
mobility, recovery and missing days all have a readable place in the flow.
Loading, empty, retry and completion failures use the existing server states.

## Visual review

Reviewed the real portal in Chromium at 375px, 390px and 430px with an isolated
synthetic training week, plus the 1440px desktop map. Refined the schedule
button alignment across short and long titles and made the mobile onward link
point forward when inspecting a later workout. Reviewed the recorded result,
schedule, strength, mobility, rest and empty states. The change is ready for
user visual review in PR #32.

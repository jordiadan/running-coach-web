---
version: 1
slug: "src-components-portal-weeklyplanscreen-tsx"
primary_target: "src/components/portal/WeeklyPlanScreen.tsx"
related_targets:
  [
    "src/components/portal/WeekNavigator.tsx",
    "src/components/portal/weekly-plan.css",
  ]
---

# Weekly training view

Scope: the signed-in runner's weekly plan. Mode: Operate. The runner needs to
identify what to do next, understand the prescription and acknowledge completed
work. The plan, provider link, execution eligibility and race outcome rules come
from existing backend contracts.

## Direction contract

**THESIS:** Open on today's training decision and keep the week within reach.

**OWN-WORLD:** Condensed sports typography for headings, legible sans-serif
prescriptions, a pine field and a lime primary action. Open schedule rows, compact
date controls and small-radius surfaces.

**STORY:** Read today's prescription, check what's next and move into the
chronological schedule. Expand a session to see strength focus or compare
planned and recorded time where the data supports it.

**FIRST VIEWPORT:** Week title and date controls, today's prescription and the
next session. The schedule follows on mobile. Week focus, metrics and race goal
sit in the supporting column on desktop.

**FORM:** Training fieldbook, selected from calendar board, training journal
and fieldbook. seed: none (unavailable)

**FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Finish review

The independent screenshot review identified a focus outline crossing the activity
link and weak focus contrast on the selected date. The implementation separates
the evidence row from the outline and uses the field accent on the selected
date. A follow-up Chromium capture verified the focused workout remains visible
below the sticky header. Local fixtures exercised date selection, workout
details and the mobile hit targets. Existing onboarding browser tests cover
all four themes, setup transitions and error recovery.

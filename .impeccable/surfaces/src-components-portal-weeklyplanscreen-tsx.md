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

Scope: authenticated weekly plan. Mode: Operate. Runners need to see the shape
of the week, read the right prescription and review recorded workouts in place.

## Baseline critique

The desktop view had a clear Today action and legible workout instructions, but the
week navigator sat under that large field and beside an independent context stack.
On phones the calendar fell below the first viewport. Opening another workout
moved focus and scroll into the agenda, where activity provenance and feedback
appeared inside a list item. The athlete had to reorient to compare another day.
The Impeccable source scan returned no findings on the incumbent screen. The
rendered hierarchy and traversal cost drove the redesign.

The grid alternative made adjacent day comparison easy on desktop but required
horizontal movement or a second layout on a phone. A swipe-first deck brought
the workout close to the thumb but hid the week's distribution. The map retains
every day while giving the current workout a stable reading position.

## Direction contract

**THESIS:** See the week as a whole and work on one session at a time.

**OWN-WORLD:** Pine field, outlined and filled duration columns, a lime selection
surface and condensed dates. A paper-like workout area carries real guidance,
results and completion controls. Week review follows as its own section.

**STORY:** Scan the relative load, pick a day, act on the prescription or review
its recorded evidence. Use the same control to move between running, strength
and recovery. Missing days remain unplanned.

**FIRST VIEWPORT:** Week title and navigation lead a seven-day map with paired
durations on a shared scale. Today's selected workout starts directly below it.
The chart stays intact on the phone without sideways scrolling.

**FORM:** Week map and persistent workout, selected over a day matrix and a
swipe-first deck. seed: none (unavailable)

**FINISH:** unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Finish review

Independent review identified two issues after the first visual pass. The
completion action pushed recorded values below the mobile fold and a dash
left unplanned dates ambiguous. The final pass places recorded evidence before
completion controls, labels unplanned dates visibly and retains the current date
marker even when there is no session. The 390px capture shows exact recorded
minutes beside the prescription before scrolling. The bundled public examples
come from final local app renders with synthetic data.

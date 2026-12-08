---
version: 1
slug: src-pages-performancepreviewpage-tsx
primary_target: src/pages/PerformancePreviewPage.tsx
related_targets:
  - src/components/performance/PerformanceDashboard.tsx
  - src/components/performance/ProgressTrace.tsx
  - src/components/performance/ProgressAnalysis.tsx
  - src/components/performance/performance.css
---

# Progress V1 prototype

For a runner reviewing how their training has changed over the last eight
completed weeks. The first action is to compare the two four-week blocks or
select a week to see the training behind the trend.
[Backend PR #388](https://github.com/jordiadan/springboot-running-coach/pull/388)
defines the evidence. The preview uses synthetic history throughout.

## Direction

Lead with a plain-language comparison of recorded training across the two
four-week blocks. Put the overview beside the Course Trace plot on desktop and
above it on mobile. Show recorded and prescribed time on the same axis. Compare
mode aligns blocks week by week. Keep the selected-week readout below the plot
with session evidence on demand. Support Time, Distance and Runs. Compare only
when all eight values for the selected metric are available and comparable.
When coverage is incomplete, show the number of available weeks.

Move to the athlete’s reading theme for the long run. Show the difference
between the first and latest matched prescribed long runs and plot each
available run on the same scale. The main and long-run plots share selection.
Gaps break the trace. The overview describes what was recorded. Pace, fitness
and race results require their own evidence. Pair the long-run trace with an
easy-run observation when enough relevant verdicts exist. Link each cited date
to its session evidence.

Put the selectable eight-week composition and execution charts side by side
where space allows. The training composition chart stacks prescribed minutes
by canonical workout type, including threshold tests. Execution charts count
on-target, outside-target, and unknown verdicts for eligible matched sessions
in the selected dimension. Threshold tests are excluded from execution
verdicts. A week with no applicable evidence is a gap. All charts share
selection. Keep the confirmation total visible and disclose the weekly rhythm
on demand. Confirmation source stays independent from activity matching, so a
manual confirmation can coexist with a match.

Draw curves through the measured points with shape-preserving interpolation.
Split each trace at a data gap. Use a restrained sky fade to anchor recorded
time to zero, softened corners for the plot and rounded caps on the stacks.
Selection moves a guide rather than moving the page. A quick trace transition
marks a change of metric or view. Make all week stops selectable with a mouse,
touch and keyboard. Reduced motion keeps the same values and focus states.

Timed performance results remain a future concept that requires comparable
results. Distinguish missing plan, unavailable evidence, and confirmed zero.
Sample scenarios also cover source restriction, empty, loading and error.

## Authenticated Progress

The portal reuses the approved charts with the response from
[backend PR #431](https://github.com/jordiadan/springboot-running-coach/pull/431).
The mobile reading order and synchronized week stops remain. Four-week blocks
show observed subtotals with coverage and use gaps for unknown weekly metrics.
The source cannot verify complete training history, so the authenticated
dashboard omits directional volume comparisons. Long-run deltas use the
backend's matched comparison. Execution charts count dated historical
assessments and omit rate comparisons and recurring intensity observations.
Sessions link to the corresponding week and date in Weekly Plan. Garmin
attribution appears beside the dashboard title and in expanded week evidence.

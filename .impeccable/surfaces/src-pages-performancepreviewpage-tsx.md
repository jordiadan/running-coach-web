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

Lead with the trajectory and the difference between the two blocks. Draw one
large Course Trace plot on a full-width night section. Show recorded and
prescribed time on the same axis. Compare mode aligns the two blocks week by
week. Keep one selected-week readout under the plot on both phone and desktop.
Show Time, Distance and Runs. Compare only when all eight values for the
selected metric are available and comparable.

Move to the athlete’s reading theme for the long run. Show the difference
between the first and latest matched prescribed long runs and plot each
available run on the same scale. The main and long-run plots share selection.
Gaps break the trace and never appear as zero. The top story is training
development. Pace, fitness and race results require their own evidence.

Pair an evidence-linked easy-run observation with the weekly rhythm. Put two
selectable eight-week charts on the reading surface. The training composition
chart stacks prescribed minutes by canonical workout type. Execution charts
the count of on-target, outside-target, and unknown verdicts for the selected
dimension. A week with no applicable evidence is a gap. Use the same selection
as the volume and long-run charts. Disclose selected-week training mix and
individual verdicts on demand. Confirmation source stays independent from
activity matching, so a manual confirmation can coexist with a match.

Draw curves through the measured points with shape-preserving interpolation.
Split each trace at a data gap. Use a restrained sky fade to anchor recorded
time to zero, softened corners for the plot and rounded caps on the stacks.
Selection moves a guide rather than moving the page. A quick trace transition
marks a change of metric or view. Make all week stops selectable with a mouse,
touch and keyboard. Reduced motion keeps the same values and focus states.

Timed performance results remain a future concept that requires comparable
results. Distinguish missing plan, unavailable evidence, and confirmed zero.
Sample scenarios also cover source restriction, empty, loading and error.

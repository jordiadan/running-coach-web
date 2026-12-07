---
version: 1
slug: src-pages-performancepreviewpage-tsx
primary_target: src/pages/PerformancePreviewPage.tsx
related_targets:
  - src/components/performance/PerformanceDashboard.tsx
  - src/components/performance/ProgressTrace.tsx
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

Pair a short, evidence-linked easy-run observation with the weekly rhythm and
execution verdict visuals. Keep workout details and prescribed composition
behind the week disclosure. Use a short future concept for comparable timed
results and identify what evidence it needs. Keep sample scenario controls off
the main training view, with a clear sample label at the top.

Selection moves a guide rather than moving the page. A quick trace transition
marks a change of metric or view. Make all week stops selectable with a mouse,
touch and keyboard. Reduced motion keeps the same values and focus states.
Empty, partial, source-restricted, zero, loading and error states use the
same underlying evidence rules.

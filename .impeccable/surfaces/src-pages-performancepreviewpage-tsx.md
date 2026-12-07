---
version: 1
slug: src-pages-performancepreviewpage-tsx
primary_target: src/pages/PerformancePreviewPage.tsx
related_targets:
  - src/components/performance/PerformanceDashboard.tsx
  - src/components/performance/performance.css
---

# Progress V1 prototype

A runner reviews the last eight completed Monday–Sunday weeks. The primary
action is to select a week and inspect the plan alongside its recorded evidence.
[Backend PR #388](https://github.com/jordiadan/springboot-running-coach/pull/388)
defines the product semantics. This route uses a synthetic history in the
existing public preview, with example session evidence shown inline for review.

## Direction

Use the incumbent Course Trace system from `DESIGN.md`. Place one cobalt
time-first plot beside the selected-week readout on desktop. Stack them on
phones. Use lime for prescribed time and the selected date, and sky for
recorded time. Hatch only the known additional portion of a recorded bar. An
unavailable value has a small baseline mark to avoid implying a magnitude.

Link the volume chart, completion pattern, long-run trace and week readout.
Time uses a shared scale for prescribed and recorded volume. Distance and Runs
show recorded values. Each week exposes its selection and values to assistive
technology. Arrow keys, Home and End move through the eight weeks. On-target
counts use comparable verdicts for each dimension and report unknowns separately.

Keep the remaining readings on the athlete’s theme. Use rules to group
consistency, prescribed long runs, execution, composition and observations.
The session disclosure shows the selected week. Observation evidence opens it
and focuses the relevant workout. Selection and bar changes transition
briefly, with immediate updates on reduced motion.

The sample selector covers mixed and full activity coverage, source
restriction, no history, confirmed zero, loading and error. Comparison
requires complete recorded time in both four-week blocks. The view gives
training evidence and describes the need for comparable results to establish
performance improvement.

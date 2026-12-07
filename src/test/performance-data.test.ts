import { describe, expect, it } from "vitest";
import {
  applySampleScenario,
  compareFourWeeks,
  completionForWeek,
  createSampleHistory,
  executionForWeeks,
  matchedLongRun,
  runVerdict,
  summarizeHistory,
  weekRange,
} from "@/components/performance/performance-data";

describe("performance preview history", () => {
  it.each([new Date(2026, 9, 12), new Date(2026, 9, 18, 23, 59)])(
    "includes exactly eight completed Monday–Sunday weeks for %s",
    (today) => {
      const weeks = createSampleHistory(today);
      expect(weeks).toHaveLength(8);
      expect(weeks[0].weekStartDate).toBe("2026-08-17");
      expect(weeks[7].weekStartDate).toBe("2026-10-05");
      expect(weekRange(weeks[7].weekStartDate)).toBe("5–11 Oct");
    },
  );

  it("preserves confirmation and excludes unknown match status from factual counts", () => {
    const weeks = applySampleScenario(createSampleHistory(), "history");
    expect(summarizeHistory(weeks)).toMatchObject({
      planned: 30,
      confirmed: 26,
      unknown: 4,
    });
    expect(weeks[0].plan).toBeNull();
    expect(weeks[0].recorded).toMatchObject({
      availability: "available",
      matchedMinutes: null,
    });
    expect(weeks[1].recorded).toMatchObject({
      distanceKm: null,
      durationMinutes: 174,
    });
    expect(weeks[3].recorded.availability).toBe("partial");
    expect(completionForWeek(weeks[3])).toMatchObject({
      confirmed: 3,
      unknown: 4,
      matched: 0,
      manual: 0,
    });
    expect(completionForWeek(weeks[6])).toMatchObject({
      confirmed: 4,
      matched: 3,
      manual: 1,
      unconfirmed: 1,
    });
    expect(matchedLongRun(weeks[6])).toMatchObject({
      confirmed: false,
      recordedMinutes: 110,
    });
    expect(matchedLongRun(weeks[3])).toBeUndefined();
  });

  it("removes recording-derived history for a restricted source", () => {
    const weeks = applySampleScenario(createSampleHistory(), "unavailable");
    expect(
      weeks.every((week) => week.recorded.availability === "restricted"),
    ).toBe(true);
    expect(summarizeHistory(weeks)).toMatchObject({
      planned: 30,
      confirmed: 26,
      unknown: 30,
    });
    expect(executionForWeeks(weeks).eligible).toHaveLength(0);
    expect(weeks.some(matchedLongRun)).toBe(false);
  });

  it("distinguishes no history from confirmed zero activity", () => {
    const base = createSampleHistory();
    const empty = applySampleScenario(base, "empty");
    const zero = applySampleScenario(base, "zero");
    expect(summarizeHistory(empty)).toMatchObject({ planned: 0, confirmed: 0 });
    expect(empty[0].recorded.availability).toBe("missing");
    expect(zero[0].recorded).toMatchObject({
      availability: "available",
      distanceKm: 0,
    });
    expect(summarizeHistory(zero)).toMatchObject({
      planned: 34,
      confirmed: 0,
      neither: 34,
    });
    expect(base[0].plan).toBeNull();
  });

  it("counts dimension-specific known verdicts, including explicit unknowns and missing evaluations", () => {
    const weeks = applySampleScenario(createSampleHistory(), "history");
    const { eligible, evaluated, verdicts } = executionForWeeks(weeks);
    expect(eligible.length).toBe(evaluated.length + 1);
    expect(
      verdicts.find(({ dimension }) => dimension === "Intensity")?.unknown,
    ).toBe(2);
    expect(
      verdicts.find(({ dimension }) => dimension === "Structure")?.known,
    ).toBe(6);
    expect(weeks[7].recorded).toMatchObject({
      runCount: 5,
      matchedMinutes: 228,
      additionalMinutes: 24,
    });
  });

  it("requires complete comparable time in both four-week blocks", () => {
    const weeks = createSampleHistory();
    expect(compareFourWeeks(applySampleScenario(weeks, "history"))).toBeNull();
    expect(compareFourWeeks(applySampleScenario(weeks, "complete"))).toEqual({
      previous: 694,
      latest: 876,
    });
  });

  it("only withholds the comparison for the metric with a coverage gap", () => {
    const weeks = createSampleHistory();
    const first = weeks[0].recorded;
    if (first.availability !== "available")
      throw new Error("Expected a complete sample");
    first.distanceKm = null;
    expect(compareFourWeeks(weeks, "distanceKm")).toBeNull();
    expect(compareFourWeeks(weeks, "durationMinutes")).toEqual({
      previous: 694,
      latest: 876,
    });
    expect(compareFourWeeks(weeks, "runCount")).toEqual({
      previous: 13,
      latest: 16,
    });
  });

  it("keeps unavailable structure verdicts distinct from inapplicable structure", () => {
    const weeks = createSampleHistory();
    const tempo = weeks[7].plan.find(({ type }) => type === "Tempo");
    const longRun = matchedLongRun(weeks[7]);
    tempo.evaluation = { Duration: "As planned" };
    expect(runVerdict(tempo, "Structure")).toBe("Not enough data");
    expect(runVerdict(longRun, "Structure")).toBe("Not applicable");
    expect(
      executionForWeeks(weeks).verdicts.find(
        ({ dimension }) => dimension === "Structure",
      )?.unknown,
    ).toBe(1);
    tempo.evaluation.Structure = "Not applicable";
    expect(
      executionForWeeks(weeks).verdicts.find(
        ({ dimension }) => dimension === "Structure",
      )?.unknown,
    ).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import {
  smoothTrace,
  traceSegments,
} from "@/components/performance/trace-geometry";

describe("progress trace geometry", () => {
  it("splits unavailable weeks without changing the horizontal positions or turning zero into a gap", () => {
    const segments = traceSegments([10, null, 0, 15], 20);
    expect(segments).toEqual([
      [{ x: 100, y: 100 }],
      [
        { x: 500, y: 200 },
        { x: 700, y: 50 },
      ],
    ]);
  });

  it("interpolates actual values with monotone control points at peaks, plateaus, and troughs", () => {
    const [points] = traceSegments([4, 9, 10, 4, 4, 7], 10);
    const [start, ...curves] = smoothTrace(points).split(" C");
    expect(start).toBe(`M${points[0].x} ${points[0].y}`);
    expect(curves).toHaveLength(points.length - 1);
    curves.forEach((curve, index) => {
      const [x1, y1, x2, y2, x, y] = curve.split(/[,\s]+/).map(Number);
      expect([x, y]).toEqual([points[index + 1].x, points[index + 1].y]);
      const low = points[index].y;
      const controls = [low, y1, y2, y];
      expect(controls).toEqual(
        controls.slice().sort((a, b) => (y >= low ? a - b : b - a)),
      );
      expect(x1).toBeLessThan(x2);
    });
  });
});

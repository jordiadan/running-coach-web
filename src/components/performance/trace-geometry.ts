type Point = { x: number; y: number };

export function traceSegments(values: (number | null)[], maximum: number) {
  const segments: Point[][] = [];
  let active: Point[] = [];
  for (const [index, value] of values.entries()) {
    if (value === null) {
      active = [];
      continue;
    }
    if (!active.length) segments.push(active);
    active.push({
      x: ((index + 0.5) / values.length) * 800,
      y: 200 - (value / maximum) * 200,
    });
  }
  return segments;
}

export function smoothTrace(points: Point[]) {
  const slopes = points
    .slice(1)
    .map(
      (point, index) =>
        (point.y - points[index].y) / (point.x - points[index].x),
    );
  // Limit tangents so both control points stay ordered between adjacent values.
  // At a turn or plateau, a horizontal tangent preserves the actual extremum.
  const tangents = points.map((_, index) => {
    const before = slopes[index - 1];
    const after = slopes[index];
    if (before === undefined || after === undefined)
      return before ?? after ?? 0;
    return before * after > 0
      ? Math.sign(before) * 1.5 * Math.min(Math.abs(before), Math.abs(after))
      : 0;
  });
  const [first] = points;
  return points.slice(1).reduce((path, point, index) => {
    const previous = points[index];
    const width = (point.x - previous.x) / 3;
    return `${path} C${previous.x + width} ${previous.y + tangents[index] * width}, ${point.x - width} ${point.y - tangents[index + 1] * width}, ${point.x} ${point.y}`;
  }, `M${first.x} ${first.y}`);
}

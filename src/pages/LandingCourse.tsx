import { useEffect, useRef, type RefObject } from "react";
import start from "@/assets/landing/course-start.webp";
import startMobile from "@/assets/landing/course-start-mobile.webp";
import finish from "@/assets/landing/course-finish.webp";
import { chartHeight, chartWidth, coursePath, weekRoute, type Point } from "./landing-sample-week";

const openingWide: Point[] = [[-0.04, .94], [.11, .87], [.23, .88], [.37, .82], [.54, .83], [.68, .75], [.84, .74], [.95, .65], [1.04, .64]];
const openingPortrait: Point[] = [[-.07, .5], [.09, .49], [.23, .51], [.38, .48], [.55, .49], [.65, .45], [.81, .46], [.92, .4], [1.06, .39]];
const finishWide: Point[] = [[.38, 1.05], [.47, .94], [.55, .86], [.61, .8], [.65, .75], [.66, .72], [.65, .694], [.62, .676], [.58, .66]];
const finishPortrait: Point[] = [[.94, 1.06], [.93, .95], [.92, .86], [.90, .80], [.85, .745], [.74, .70], [.59, .675], [.39, .659], [.20, .655]];

function mix(from: number, to: number, amount: number) {
  return from + (to - from) * amount;
}

function cue(value: number, start: number, end: number) {
  const progress = Math.max(0, Math.min(1, (value - start) / (end - start)));
  return progress * progress * (3 - 2 * progress);
}

export default function LandingCourse({
  film,
  plot,
  finale,
}: {
  film: RefObject<HTMLElement>;
  plot: RefObject<HTMLDivElement>;
  finale: RefObject<HTMLElement>;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const route = useRef<SVGPathElement>(null);
  const trace = useRef<SVGPathElement>(null);
  const marker = useRef<SVGCircleElement>(null);
  const bridge = useRef<SVGPathElement>(null);
  const finishRoute = useRef<SVGPathElement>(null);
  const finishMarker = useRef<SVGCircleElement>(null);

  useEffect(() => {
    const root = film.current;
    const frame = stage.current;
    const chart = plot.current;
    const closing = finale.current;
    if (!root || !frame || !chart || !closing || !route.current || !trace.current ||
      !marker.current || !bridge.current || !finishRoute.current || !finishMarker.current) return;
    const routePath = route.current;
    const tracePath = trace.current;
    const waypoint = marker.current;
    const connection = bridge.current;
    const closingPath = finishRoute.current;
    const closingWaypoint = finishMarker.current;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const portrait = window.matchMedia("(max-width: 700px) and (max-aspect-ratio: 1/1)");
    let animation = 0;
    let draw = () => {};
    let lastFrame: number | undefined;

    function measure() {
      if (!root || !frame || !chart || !closing) return;
      root.classList.toggle("is-directed", !reduced.matches);
      if (reduced.matches) return;
      const { width, height } = frame.getBoundingClientRect();
      const bounds = root.getBoundingClientRect();
      const graph = chart.getBoundingClientRect();
      const start = bounds.top + window.scrollY;
      const graphTop = graph.top + window.scrollY;
      lastFrame = undefined;
      const finishTop = closing.getBoundingClientRect().top + window.scrollY;
      const lastScroll = bounds.bottom + window.scrollY - height;
      const inPortrait = portrait.matches;
      const road = (inPortrait ? openingPortrait : openingWide).map(([x, y]): Point => [x * width, y * height]);
      const exit = (inPortrait ? finishPortrait : finishWide).map(([x, y]): Point => [x * width, y * height]);
      closingPath.setAttribute("d", coursePath(exit, 1));
      const closingLength = closingPath.getTotalLength();
      const [finishX, finishY] = exit[exit.length - 1];
      closingWaypoint.setAttribute("cx", String(finishX));
      closingWaypoint.setAttribute("cy", String(finishY));
      const graphPoints = weekRoute.map(([x, y]): Point => [
        graph.left - bounds.left + x / chartWidth * graph.width,
        graphTop + y / chartHeight * graph.height,
      ]);

      const openingPath = coursePath(road, 1);
      const closingStart = .89;
      let previousPath = "";
      let openingLength = 0;

      draw = () => {
        const scroll = Math.max(start, Math.min(window.scrollY, lastScroll));
        if (scroll === lastFrame) return;
        lastFrame = scroll;
        const travel = (scroll - start) / height;
        const arrival = (graphTop - scroll) / height;
        const departure = (finishTop - scroll) / height;
        const turnIntoWeek = 1 - cue(arrival, .63, 1.28);
        const openingCut = cue(travel, .14, .77);
        const daylight = 1 - cue(departure, .06, closingStart);
        const bridgeIn = 1 - cue(departure, .60, .85);
        const bridgeOut = cue(departure, .08, .42);
        const finishDraw = 1 - cue(departure, .17, .7);

        // Let the line pass below the heading while the street tilts into the plot.
        const shutterLift = Math.sin(Math.PI * turnIntoWeek) * Math.min(height * .13, 108);
        const points = graphPoints.map(([x, y], index): Point => {
          const [roadX, roadY] = road[index];
          return [
            mix(roadX, x, turnIntoWeek),
            mix(roadY, y - scroll, turnIntoWeek) + shutterLift,
          ];
        });

        const path = turnIntoWeek === 0 ? openingPath : coursePath(points, 1 - turnIntoWeek);
        if (path !== previousPath) {
          routePath.setAttribute("d", path);
          tracePath.setAttribute("d", path);
          previousPath = path;
        }
        const [endX, endY] = points[points.length - 1];
        const bendX = width <= 700 ? width * .988 : endX + Math.min(width * .01, 12);
        // Keep the extension attached to Sunday's trace and to the visible tip of the road.
        if (bridgeIn > 0 && bridgeOut > 0) {
          const tip = closingPath.getPointAtLength(closingLength * finishDraw);
          const middleY = mix(endY, tip.y, .58);
          connection.setAttribute("d", `M${endX},${endY}
            C${bendX},${endY} ${bendX},${middleY} ${bendX},${middleY}
            S${bendX},${tip.y} ${tip.x},${tip.y}`);
        }
        const drawn = mix(.34, 1, cue(travel, 0, .86));
        const markerOpacity = 1 - turnIntoWeek;
        if (markerOpacity > 0) {
          const end = points[points.length - 1];
          if (path === openingPath && !openingLength) openingLength = tracePath.getTotalLength();
          const length = path === openingPath ? openingLength : tracePath.getTotalLength();
          const position = drawn < 1 ? tracePath.getPointAtLength(length * drawn) : null;
          waypoint.setAttribute("cx", String(position?.x ?? end[0]));
          waypoint.setAttribute("cy", String(position?.y ?? end[1]));
        }
        frame.style.setProperty("--trace", String(drawn * 100));
        frame.style.setProperty("--waypoint", String(markerOpacity));
        chart.style.setProperty("--plot-set", String(turnIntoWeek));
        chart.style.setProperty("--recording-entry", String(1 - cue(arrival, .48, .65)));
        root.style.setProperty("--plot-approach", String(cue(arrival, .6, 1.3)));
        frame.style.setProperty("--bridge-trace", String(bridgeIn * 100));
        frame.style.setProperty("--bridge-opacity", String(bridgeOut));
        frame.style.setProperty("--finish-trace", String(finishDraw * 100));
        frame.style.setProperty("--finish-waypoint", String(1 - cue(departure, .05, .2)));
        frame.style.setProperty("--opening-edge", `${mix(114, -30, openingCut)}%`);
        frame.style.setProperty("--opening-shift", String(mix(1, 1.12, openingCut)));
        frame.style.setProperty("--opening-visibility", openingCut === 1 ? "hidden" : "visible");
        frame.style.setProperty("--finish-edge", `${mix(129, -28, daylight)}%`);
        frame.style.setProperty("--finish-shift", String(mix(1.17, 1, daylight)));
        frame.style.setProperty("--finish-visibility", daylight === 0 ? "hidden" : "visible");
        closing.style.setProperty("--finish-entry", String(1 - cue(departure, 0, .58)));
      };

      draw();
    }

    function onScroll() {
      if (animation || reduced.matches) return;
      animation = window.requestAnimationFrame(() => {
        animation = 0;
        draw();
      });
    }

    const observer = new ResizeObserver(measure);
    observer.observe(root);
    observer.observe(frame);
    observer.observe(chart);
    // The plot can move as type or workout content resolves while its own box stays the same size.
    const week = chart.closest(".landing-week");
    if (week) observer.observe(week);
    observer.observe(closing);
    reduced.addEventListener("change", measure);
    portrait.addEventListener("change", measure);
    window.addEventListener("scroll", onScroll, { passive: true });
    measure();

    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(animation);
      reduced.removeEventListener("change", measure);
      portrait.removeEventListener("change", measure);
      window.removeEventListener("scroll", onScroll);
      root.classList.remove("is-directed");
    };
  }, [film, plot, finale]);

  return (
    <div className="landing-stage" ref={stage} aria-hidden="true">
      <picture className="landing-shot landing-shot-start">
        <source media="(max-width: 700px) and (max-aspect-ratio: 1/1)" srcSet={startMobile} width={780} height={1170} />
        <img src={start} width={1800} height={1200} {...{ fetchpriority: "high" }} alt="" />
      </picture>

      <div className="landing-shot landing-shot-finish">
        <img src={finish} width={1550} height={1034} loading="lazy" decoding="async" alt="" />
      </div>

      <svg className="landing-route" width="100%" height="100%" focusable="false">
        <path ref={route} className="landing-track" />
        <path ref={trace} className="landing-trace" pathLength="100" />
        <circle ref={marker} className="landing-waypoint" r="5" />
        <path ref={bridge} className="landing-bridge" pathLength="100" />
      </svg>

      <svg className="landing-route landing-route-finish" width="100%" height="100%" focusable="false">
        <path ref={finishRoute} className="landing-finish-trace" pathLength="100" />
        <circle ref={finishMarker} className="landing-finish-waypoint" r="5" />
      </svg>
    </div>
  );
}

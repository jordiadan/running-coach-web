import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import LandingPage from "@/pages/LandingPage";
import { chartWidth, minutesY, sampleSessions, weekRoute } from "@/pages/landing-sample-week";

function openLanding() {
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><LandingPage /></MemoryRouter>);
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", class {
    observe() {}
    disconnect() {}
  });
  vi.spyOn(window, "matchMedia").mockImplementation(query => ({
    onchange: null,
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
    media: query,
    matches: query === "(prefers-reduced-motion: reduce)",
    addEventListener() {},
    removeEventListener() {},
  }));
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Course Trace sample", () => {
  it("compares the synced run and limits evaluation to the recorded day", () => {
    openLanding();
    const recorded = screen.getByRole("tabpanel", { name: /Monday/ });
    expect(within(recorded).getByText("Synced from Strava")).toBeVisible();
    expect(within(recorded).getByText("42 min")).toBeVisible();
    expect(within(recorded).getByText("43.2 min")).toBeVisible();
    expect(within(recorded).getByText("Duration on target")).toBeVisible();
    expect(within(recorded).getByText("Intensity too high")).toBeVisible();

    fireEvent.mouseDown(screen.getByRole("tab", { name: /Tuesday/ }), { button: 0 });
    const strength = screen.getByRole("tabpanel", { name: /Tuesday/ });
    expect(within(strength).getByText("Complete")).toBeVisible();
    expect(within(strength).queryByText("Workout execution")).not.toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole("tab", { name: /Thursday/ }), { button: 0 });
    expect(screen.getAllByRole("tabpanel")).toHaveLength(1);
    expect(within(screen.getByRole("tabpanel")).getByText("No workout planned")).toBeVisible();
  });

  it("continues scrubbing after touch capture transfers from a tab to the day list", () => {
    openLanding();
    const list = screen.getByRole("tablist");
    const monday = screen.getByRole("tab", { name: /Monday/ });
    const bounds = list.getBoundingClientRect();
    vi.spyOn(list, "getBoundingClientRect").mockReturnValue({ ...bounds, width: 350, right: 350 });
    const setPointerCapture = vi.fn();
    Object.defineProperty(list, "setPointerCapture", { value: setPointerCapture });

    function pointer(target: Element, type: string, clientX: number) {
      fireEvent(target, Object.assign(new Event(type, { bubbles: true }), {
        isPrimary: true, button: 0, pointerId: 7, pointerType: "touch", clientX, clientY: 100,
      }));
    }

    pointer(monday, "pointerdown", 25);
    pointer(monday, "pointermove", 38);
    expect(setPointerCapture).toHaveBeenCalledWith(7);
    pointer(monday, "lostpointercapture", 38);
    pointer(list, "pointermove", 125);
    expect(screen.getByRole("tab", { name: /Wednesday/ })).toHaveAttribute("aria-selected", "true");
    pointer(list, "pointercancel", 125);
    pointer(list, "pointermove", 275);
    expect(screen.getByRole("tab", { name: /Wednesday/ })).toHaveAttribute("aria-selected", "true");
  });

  it("keeps all seven tabs available in the static experience", () => {
    openLanding();
    expect(screen.getByRole("main")).not.toHaveClass("is-directed");
    expect(screen.getAllByRole("tab")).toHaveLength(7);
    expect(screen.getByRole("link", { name: /Explore the sample week/ })).toHaveAttribute("href", "#sample-plan");
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Wednesday.*key session/ }), { button: 0 });
    expect(screen.getByRole("tab", { name: /Wednesday/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("4 × 6 min at threshold");
  });

  it("keeps the planned route and interval graphic tied to the sample durations", () => {
    expect(weekRoute.slice(1, -1)).toEqual(sampleSessions.map((session, index) => [
      (index + 0.5) * chartWidth / sampleSessions.length,
      minutesY(session.durationMinutes),
    ]));
    const intervals = sampleSessions.find(session => session.day === "WED");
    expect(intervals?.intervals?.filter(interval => interval.effort === "threshold")).toHaveLength(4);
    expect(intervals?.intervals?.reduce((total, interval) => total + interval.minutes, 0)).toBe(intervals?.durationMinutes);
  });
});

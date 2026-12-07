import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";
import PerformancePreviewPage from "@/pages/PerformancePreviewPage";

function renderPreview() {
  render(
    <MemoryRouter>
      <PerformancePreviewPage />
    </MemoryRouter>,
  );
}

function selectSample(value: string) {
  fireEvent.change(screen.getByLabelText("Sample data"), { target: { value } });
}

function timeline() {
  return screen.getByRole("group", {
    name: "Select a week in the volume chart",
  });
}

function openWeek() {
  fireEvent.click(screen.getByText("Week details"));
}

describe("performance preview", () => {
  it("leads with the eight-week timeline and aligns the two blocks in Compare", () => {
    renderPreview();
    expect(screen.getByText("11h 34m")).toBeVisible();
    expect(screen.getByText("14h 36m")).toBeVisible();
    expect(screen.getByText("+26%")).toBeVisible();
    expect(screen.getByText("More time running")).toBeVisible();
    expect(
      within(timeline()).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/4h 12m recorded.*4h 30m prescribed/);

    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    const paired = screen.getByRole("group", {
      name: "Select a week in both blocks",
    });
    expect(within(paired).getAllByRole("button")).toHaveLength(4);
    expect(
      within(paired).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/Week 4.*Latest.*4h 12m.*Previous.*2h 57m/);
    fireEvent.keyDown(within(paired).getByRole("button", { pressed: true }), {
      key: "Home",
    });
    expect(within(paired).getByRole("button", { pressed: true })).toHaveFocus();
    expect(
      within(paired).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/Week 1.*3h 31m.*2h 31m/);
    fireEvent.click(screen.getByRole("button", { name: "Distance" }));
    expect(
      within(
        screen.getByRole("group", { name: "Select a week in both blocks" }),
      ).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/34.8 km.*24.6 km/);
  });

  it("links week selection to long runs, confirmation, and disclosed evidence", () => {
    renderPreview();
    selectSample("history");
    const rhythmSection = screen.getByRole("region", {
      name: "Training rhythm",
    });
    fireEvent.click(within(rhythmSection).getByText("Training rhythm"));
    const rhythm = within(rhythmSection).getByRole("group", {
      name: "Weekly plan completion",
    });
    const longRuns = screen.getByRole("group", {
      name: "Select a week in long-run progression",
    });
    expect(screen.getByText(/^\+29m/)).toBeVisible();
    fireEvent.keyDown(
      within(timeline()).getByRole("button", { pressed: true }),
      { key: "ArrowLeft" },
    );
    expect(
      within(rhythm).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/4 of 5 confirmed.*unconfirmed match/);
    expect(
      within(longRuns).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/1h 50m/);
    openWeek();
    expect(screen.getByText("Prescribed training mix")).toBeVisible();
    expect(screen.getByText("0/1 confirmed · 1 matched")).toBeVisible();

    fireEvent.keyDown(
      within(timeline()).getByRole("button", { pressed: true }),
      { key: "Home" },
    );
    expect(
      within(timeline()).getByRole("button", { pressed: true }),
    ).toHaveFocus();
    expect(
      within(longRuns).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/no plan/i);
    expect(
      within(longRuns).getAllByRole("button", {
        name: /match evidence unavailable/i,
      }),
    ).toHaveLength(1);
    expect(screen.getByText("No plan for the selected week.")).toBeVisible();
  });

  it("gates comparisons and preserves per-metric gaps", () => {
    renderPreview();
    selectSample("history");
    expect(screen.getByText("A partial training picture")).toBeVisible();
    expect(screen.queryByText("+26%")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    expect(
      screen.getByText("Some weeks are missing recorded time."),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "View timeline" }));
    expect(screen.getByRole("button", { name: /^Timeline$/ })).toHaveFocus();
    expect(
      within(timeline()).getByRole("button", {
        name: /no plan for this week/i,
      }),
    ).toHaveAccessibleName(/2h 31m recorded/);
    expect(screen.getByText("Recorded unavailable")).toBeVisible();
    expect(
      within(
        screen.getByRole("region", { name: "Training progression" }),
      ).getByText("No plan", { exact: true }),
    ).toBeVisible();
    expect(
      within(timeline()).getAllByRole("button", {
        name: /recorded data unavailable/i,
      }),
    ).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Distance" }));
    expect(
      within(timeline()).getAllByRole("button", {
        name: /recorded data unavailable/i,
      }),
    ).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: /^Runs$/ }));
    expect(
      within(timeline()).getAllByRole("button", {
        name: /recorded data unavailable/i,
      }),
    ).toHaveLength(1);
  });

  it("retains safe plan evidence when the source is restricted and recovers from errors", () => {
    renderPreview();
    selectSample("unavailable");
    openWeek();
    expect(
      screen.getByText("Recorded evidence is unavailable for this source."),
    ).toBeVisible();
    expect(
      screen.getByRole("region", { name: "Training rhythm" }),
    ).toHaveTextContent("7 / 30 runs confirmed");
    expect(
      screen.getByRole("region", { name: "Workout execution" }),
    ).toHaveTextContent("Activity evidence unavailable");
    expect(
      screen.getByRole("region", { name: "Long-run development" }),
    ).toHaveTextContent("No matched long-run evidence");
    selectSample("error");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "History couldn’t load",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reload sample" }));
    expect(
      screen.getByRole("heading", { name: "Training progression" }),
    ).toBeVisible();
  });

  it("keeps empty, known zero and loading states distinct", () => {
    renderPreview();
    selectSample("empty");
    expect(screen.getByText("Your history starts here")).toBeVisible();
    fireEvent.click(
      screen.getByRole("button", { name: /Explore sample history/ }),
    );
    selectSample("zero");
    expect(screen.getByText("No change")).toBeVisible();
    expect(screen.getByText("Zero running time recorded")).toBeVisible();
    expect(
      screen.getByRole("region", { name: "Training rhythm" }),
    ).toHaveTextContent("0 / 34 runs confirmed");
    openWeek();
    expect(
      screen.getByText("Coverage confirmed. No runs recorded this week."),
    ).toBeVisible();
    selectSample("loading");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading training history…",
    );
  });

  it("shows aligned eight-week composition and dimension-specific execution", async () => {
    renderPreview();
    const mix = screen.getByRole("group", {
      name: "Select a week in training composition",
    });
    const intensity = screen.getByRole("group", {
      name: "Select a week in intensity execution",
    });
    expect(within(mix).getAllByRole("button")).toHaveLength(8);
    expect(within(intensity).getAllByRole("button")).toHaveLength(8);
    expect(
      within(mix).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/4h 30m prescribed.*Recovery 35m.*VO₂ max 50m/);
    expect(
      within(intensity).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/3 of 4 on target/);
    fireEvent.click(screen.getByRole("button", { name: /^Structure$/ }));
    const structure = screen.getByRole("group", {
      name: "Select a week in structure execution",
    });
    expect(
      within(structure).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(
      /1 of 2 on target.*2 of 2 applicable verdicts known/,
    );
    expect(screen.getByText("2/2 verdicts known")).toBeVisible();
    expect(
      within(
        screen.getByRole("region", { name: "Long-run development" }),
      ).getByText("No long-run evidence"),
    ).toBeVisible();
    const rhythm = screen.getByRole("region", { name: "Training rhythm" });
    fireEvent.click(within(rhythm).getByText("Training rhythm"));
    expect(within(rhythm).getByText("No plan", { exact: true })).toBeVisible();
    fireEvent.keyDown(
      within(structure).getByRole("button", { pressed: true }),
      { key: "Home" },
    );
    expect(
      within(mix).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/No plan/);
    fireEvent.keyDown(
      within(structure).getByRole("button", { pressed: true }),
      { key: "End" },
    );
    fireEvent.click(screen.getByRole("button", { name: "Week mix" }));
    await waitFor(() =>
      expect(
        screen.getByRole("heading", { name: "Prescribed training mix" }),
      ).toHaveFocus(),
    );
  });

  it("shows manual confirmation independently of an available recorded match", () => {
    renderPreview();
    fireEvent.keyDown(
      within(timeline()).getByRole("button", { pressed: true }),
      { key: "ArrowLeft" },
    );
    openWeek();
    const matches = screen
      .getAllByText("Confirmed manually")
      .map((label) => label.closest("li"));
    expect(
      matches.some((run) => run?.textContent?.includes("36m matched")),
    ).toBe(true);
    expect(matches.some((run) => run?.textContent?.includes("No match"))).toBe(
      true,
    );
  });

  it("opens and focuses the exact sample run behind an observation from Compare", async () => {
    renderPreview();
    fireEvent.click(screen.getByRole("button", { name: "Compare" }));
    const observation = screen.getByRole("region", {
      name: "Easy runs above target",
    });
    const firstEvidence = within(observation).getAllByRole("button")[0];
    const date = firstEvidence.textContent.trim();
    fireEvent.click(firstEvidence);
    await waitFor(() => expect(document.activeElement).toHaveTextContent(date));
    expect(document.activeElement).toHaveTextContent("Higher than planned");
    expect(timeline()).toBeVisible();
  });
});

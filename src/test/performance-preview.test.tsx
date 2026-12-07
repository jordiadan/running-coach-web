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

describe("performance preview", () => {
  it("links week selection across volume, long runs, completion and composition", () => {
    renderPreview();
    const plot = screen.getByRole("group", {
      name: /select a week in the volume chart/i,
    });
    const tape = screen.getByRole("group", { name: "Weekly plan completion" });
    const longRuns = screen.getByRole("group", {
      name: "Select a week in long-run progression",
    });
    const composition = screen.getByRole("region", {
      name: "Training composition",
    });
    expect(
      within(plot).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/4h 12m recorded.*4h 30m prescribed/);
    fireEvent.click(screen.getByRole("button", { name: "Previous week" }));
    expect(
      within(tape).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/4 of 5 confirmed.*matched, unconfirmed/);
    expect(
      within(longRuns).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/1h 50m/);
    expect(composition).toHaveTextContent("0/1 confirmed · 1 matched");

    fireEvent.keyDown(within(plot).getByRole("button", { pressed: true }), {
      key: "Home",
    });
    expect(within(plot).getByRole("button", { pressed: true })).toHaveFocus();
    expect(
      within(longRuns).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/no plan/i);
    expect(
      within(longRuns).getAllByRole("button", {
        name: /match evidence unavailable/i,
      }),
    ).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Previous week" }),
    ).toBeDisabled();
    expect(composition).toHaveTextContent("No plan for the selected week.");
    fireEvent.click(screen.getByRole("button", { name: "Distance" }));
    expect(
      within(plot).getByRole("button", { pressed: true }),
    ).toHaveAccessibleName(/24.6 km recorded/);
    expect(
      within(plot).getAllByRole("button", {
        name: /recorded data unavailable/i,
      }),
    ).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: /^Runs$/ }));
    expect(
      within(plot).getAllByRole("button", {
        name: /recorded data unavailable/i,
      }),
    ).toHaveLength(1);
  });

  it("shows source restriction while retaining the safe plan and recovers from errors", () => {
    renderPreview();
    selectSample("unavailable");
    expect(
      screen.getByText("Recorded evidence is unavailable for this source."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("region", { name: "Training consistency" }),
    ).toHaveTextContent("26 / 30 confirmed");
    expect(
      screen.getByRole("region", { name: "Workout execution" }),
    ).toHaveTextContent("Execution feedback is unavailable");
    expect(
      screen.getByRole("region", { name: "Long-run progression" }),
    ).toHaveTextContent("No matched long-run evidence");
    selectSample("error");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "History couldn’t load",
    );
    fireEvent.click(screen.getByRole("button", { name: "Reload sample" }));
    expect(
      screen.getByRole("heading", { name: "Weekly running" }),
    ).toBeInTheDocument();
  });

  it("keeps empty, known zero and loading states distinct", () => {
    renderPreview();
    selectSample("empty");
    expect(screen.getByText("Your history starts here")).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Explore sample history" }),
    );
    selectSample("zero");
    expect(
      screen.getByRole("region", { name: "Training consistency" }),
    ).toHaveTextContent("0 / 34 confirmed");
    expect(
      screen.getByText("Coverage confirmed. No runs recorded this week."),
    ).toBeInTheDocument();
    selectSample("loading");
    expect(screen.getByRole("status")).toHaveTextContent(
      "Loading training history…",
    );
  });

  it("opens and focuses the exact sample session behind an observation", async () => {
    renderPreview();
    const observations = screen.getByRole("region", { name: "Observations" });
    const firstEvidence = within(observations).getAllByRole("button")[0];
    const date = firstEvidence.textContent;
    fireEvent.click(firstEvidence);
    await waitFor(() => expect(document.activeElement).toHaveTextContent(date));
    expect(document.activeElement).toHaveTextContent("Higher than planned");
    expect(
      screen.getByText(
        "A four-week comparison needs complete recorded time in both blocks.",
      ),
    ).toBeVisible();
    selectSample("complete");
    expect(
      screen.getByText(
        "14h 36m in the latest four weeks · 11h 34m in the previous four.",
      ),
    ).toBeVisible();
  });
});

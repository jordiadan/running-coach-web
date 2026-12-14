import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import OnboardingScreen from "@/components/portal/OnboardingScreen";
import type { PortalBootstrapResponse } from "@/lib/portal-api";

// Exercise journey orchestration independently of the shared settings forms,
// whose validation, persistence and provider contracts have their own tests.
vi.mock("@/components/portal/ConnectScreen", () => ({ default: ({ onComplete }: { onComplete: () => void; }) => <button onClick={() => void onComplete()}>Provider connected</button> }));
vi.mock("@/components/portal/ProfileScreen", () => ({ default: ({ onComplete }: { onComplete: () => void; }) => <button onClick={() => void onComplete()}>Profile saved</button> }));

function bootstrap(nextStep: PortalBootstrapResponse["nextStep"] = "connect_training_source"): PortalBootstrapResponse {
  return {
    athleteId: "athlete-1",
    user: { userId: "user-1", displayName: "Alex" },
    profile: { isComplete: false },
    trainingProvider: { connected: nextStep === "complete_profile", activeProvider: "intervals", readinessCapability: "full" },
    nextStep,
  };
}

function mount(initial = bootstrap(), onRefresh = vi.fn<() => Promise<PortalBootstrapResponse | undefined>>().mockResolvedValue(initial)) {
  const client = new QueryClient();
  const tree = (data: PortalBootstrapResponse, refreshFailed?: boolean) => (
    <QueryClientProvider client={client}>
      <OnboardingScreen bootstrap={data} onRefresh={onRefresh} refreshFailed={refreshFailed} />
    </QueryClientProvider>
  );
  const { rerender } = render(tree(initial));
  return { onRefresh, update: (data: PortalBootstrapResponse, refreshFailed?: boolean) => rerender(tree(data, refreshFailed)) };
}

beforeEach(() => vi.clearAllMocks());

describe("onboarding journey", () => {
  it("waits for the saved connection and focuses the profile setup", async () => {
    const { onRefresh, update } = mount();
    fireEvent.click(screen.getByRole("button", { name: "Provider connected" }));
    await waitFor(() => expect(onRefresh).toHaveBeenCalledOnce());
    expect(screen.getByRole("heading", { name: "Connect your training source" })).toBeVisible();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);

    update(bootstrap("complete_profile"));
    expect(screen.getByRole("heading", { name: "Set up your athlete profile" })).toHaveFocus();
  });

  it("retains the profile task and offers recovery after a setup refresh fails", async () => {
    const data = bootstrap("complete_profile");
    const onRefresh = vi.fn<() => Promise<PortalBootstrapResponse | undefined>>()
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce(data);
    const { update } = mount(data, onRefresh);
    fireEvent.click(screen.getByRole("button", { name: "Profile saved" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Your last loaded step is still here.");
    expect(screen.getByRole("heading", { name: "Set up your athlete profile" })).toBeVisible();

    update(data, true);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(2));
    update(data, false);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

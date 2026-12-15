import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import ConnectScreen from "@/components/portal/ConnectScreen";
import {
  connectTrainingProvider,
  disconnectTrainingProvider,
  getTrainingProviderIntegrationStatus,
  type TrainingProviderId,
} from "@/lib/portal-api";

vi.mock("@/lib/portal-api", async () => {
  const actual = await vi.importActual<typeof import("@/lib/portal-api")>("@/lib/portal-api");

  return {
    ...actual,
    connectTrainingProvider: vi.fn(),
    disconnectTrainingProvider: vi.fn(),
    getTrainingProviderIntegrationStatus: vi.fn(),
  };
});

const connectTrainingProviderMock = vi.mocked(connectTrainingProvider);
const disconnectTrainingProviderMock = vi.mocked(disconnectTrainingProvider);
const getTrainingProviderIntegrationStatusMock = vi.mocked(getTrainingProviderIntegrationStatus);

function renderWithQueryClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
      },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      {ui}
    </QueryClientProvider>,
  );
}

describe("ConnectScreen", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    getTrainingProviderIntegrationStatusMock.mockImplementation((provider: TrainingProviderId) =>
      Promise.resolve({
        provider,
        status: provider === "strava" ? "connected" : "absent",
        connected: provider === "strava",
        providerAccountRef: provider === "strava" ? "strava-athlete-42" : undefined,
        authorizationStateExpiresAt: undefined,
      }),
    );
    connectTrainingProviderMock.mockResolvedValue({ redirectUrl: undefined });
    disconnectTrainingProviderMock.mockResolvedValue(undefined);
  });

  it("requires explicit replacement when another training source is connected", async () => {
    renderWithQueryClient(
      <ConnectScreen
        athleteId="athlete-1"
        trainingProvider={{
          activeProvider: "strava",
          connected: true,
          activeProviderAccountRef: "strava-athlete-42",
          readinessCapability: "limited",
        }}
      />,
    );

    expect(screen.getByText("Only one activity source (Strava or Intervals.icu) can be active at a time.")).toBeInTheDocument();
    expect(await screen.findByText("Connected as strava-athlete-42.")).toBeInTheDocument();

    const replaceButton = screen.getByRole("button", { name: /replace/i });
    await waitFor(() => expect(replaceButton).toBeEnabled());
    fireEvent.click(replaceButton);

    expect(screen.getByText("Replace active source?")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /replace with intervals\.icu/i }));

    await waitFor(() => {
      expect(connectTrainingProviderMock).toHaveBeenCalledWith("intervals", "athlete-1", true);
    });
  });

  it.each([
    { provider: "strava", name: "Strava", description: "Sync your runs and core activity history from Strava.", index: 0 },
    { provider: "intervals", name: "Intervals.icu", description: "Sync structured workouts, fitness, fatigue, and readiness context from Intervals.icu.", index: 1 },
  ] as const)("shows $name branding and connects through generic API", async ({ provider, name, description, index }) => {
    renderWithQueryClient(
      <ConnectScreen athleteId="athlete-1" trainingProvider={{ connected: false, readinessCapability: "limited" }} />,
    );

    expect(screen.getByText(name)).toBeInTheDocument();
    expect(screen.getByText(description)).toBeInTheDocument();
    const connectButtons = screen.getAllByRole("button", { name: /^connect$/i });
    expect(connectButtons).toHaveLength(2);
    const connectButton = connectButtons[index];
    await waitFor(() => expect(connectButton).toBeEnabled());
    fireEvent.click(connectButton);

    await waitFor(() => expect(connectTrainingProviderMock).toHaveBeenCalledWith(provider, "athlete-1", false));
    expect(getTrainingProviderIntegrationStatusMock).toHaveBeenCalledWith(provider, "athlete-1", expect.any(AbortSignal));
  });

  it.each(["strava", "intervals"] as const)("shows %s connection status and disconnects it", async (provider) => {
    getTrainingProviderIntegrationStatusMock.mockImplementation((requestedProvider: TrainingProviderId) =>
      Promise.resolve({
        provider: requestedProvider,
        status: requestedProvider === provider ? "connected" : "absent",
        connected: requestedProvider === provider,
        providerAccountRef: requestedProvider === provider ? "account-42" : undefined,
        authorizationStateExpiresAt: undefined,
      }),
    );
    renderWithQueryClient(
      <ConnectScreen athleteId="athlete-1" trainingProvider={{
        activeProvider: provider,
        connected: true,
        activeProviderAccountRef: "account-42",
        readinessCapability: "full",
      }} />,
    );

    expect(await screen.findByText("Connected as account-42.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^disconnect$/i }));
    expect(disconnectTrainingProviderMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Disconnect source" }));
    await waitFor(() => expect(disconnectTrainingProviderMock).toHaveBeenCalledWith(provider, "athlete-1"));
  });

  it("offers recovery when provider status cannot load", async () => {
    getTrainingProviderIntegrationStatusMock.mockRejectedValue(new Error("Unavailable"));
    renderWithQueryClient(<ConnectScreen athleteId="athlete-1" trainingProvider={{ connected: false, readinessCapability: "limited" }} />);
    const retries = await screen.findAllByRole("button", { name: "Check again" });
    const callsBeforeRetry = getTrainingProviderIntegrationStatusMock.mock.calls.length;
    fireEvent.click(retries[0]);
    await waitFor(() => expect(getTrainingProviderIntegrationStatusMock.mock.calls.length).toBeGreaterThan(callsBeforeRetry));
  });

  it("makes failed authorization retryable and reports connection failure", async () => {
    getTrainingProviderIntegrationStatusMock.mockResolvedValue({ provider: "strava", status: "auth_failed", connected: false, providerAccountRef: undefined, authorizationStateExpiresAt: undefined });
    connectTrainingProviderMock.mockRejectedValue(new Error("Unavailable"));
    renderWithQueryClient(<ConnectScreen athleteId="athlete-1" trainingProvider={{ connected: false, readinessCapability: "limited" }} />);
    fireEvent.click((await screen.findAllByRole("button", { name: "Reconnect" }))[0]);
    expect(await screen.findByRole("alert")).toHaveTextContent("We couldn't connect this source. Try again.");
    await waitFor(() => expect(screen.getAllByRole("button", { name: "Reconnect" })[0]).toBeEnabled());
  });

  it("finishes onboarding once with the latest callback after a parent rerender", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const first = vi.fn(), latest = vi.fn();
    const tree = (onComplete: () => void) => (
      <QueryClientProvider client={queryClient}>
        <ConnectScreen athleteId="athlete-1" trainingProvider={{ connected: false, readinessCapability: "limited" }} variant="onboarding" onComplete={onComplete} />
      </QueryClientProvider>
    );
    const { rerender } = render(tree(first));
    expect(await screen.findByText("Training source connected")).toBeInTheDocument();
    rerender(tree(latest));
    await waitFor(() => expect(latest).toHaveBeenCalledOnce(), { timeout: 1500 });
    expect(first).not.toHaveBeenCalled();
  });

});

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/concierge/client", async importOriginal => {
  const actual = await importOriginal<typeof import("@/lib/concierge/client")>();
  return {
    ...actual,
    checkConciergeEnabled: vi.fn(),
    sendConciergeMessage: vi.fn(),
  };
});

import { checkConciergeEnabled, ConciergeApiError, sendConciergeMessage } from "@/lib/concierge/client";

import { GET, POST } from "../route";

describe("concierge API proxy route", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 404 when disabled and 200 when enabled on GET", async () => {
    vi.mocked(checkConciergeEnabled).mockResolvedValueOnce(false);
    expect((await GET()).status).toBe(404);

    vi.mocked(checkConciergeEnabled).mockResolvedValueOnce(true);
    expect((await GET()).status).toBe(200);
  });

  it("validates payload, forwards Pro metadata, and handles upstream or network errors on POST", async () => {
    const malformed = await POST(
      new Request("http://localhost/api/concierge", {
        method: "POST",
        body: "{bad-json",
      }),
    );
    expect(malformed.status).toBe(400);

    const bad = await POST(
      new Request("http://localhost/api/concierge", {
        method: "POST",
        body: JSON.stringify({ message: "" }),
      }),
    );
    expect(bad.status).toBe(400);

    vi.mocked(sendConciergeMessage).mockResolvedValueOnce({
      answer: "We offer furnished stays across NYC.",
      buildingsReferenced: ["The Mercer"],
      leadCaptured: true,
      modelUsed: "gemini-2.5-flash",
      proEnabled: true,
      leadId: "lead-123",
      availabilityWindows: [
        { buildingName: "The Mercer", availableUnits: 2, earliestMoveInDate: "2026-12-01" },
      ],
    });
    const ok = await POST(
      new Request("http://localhost/api/concierge", {
        method: "POST",
        body: JSON.stringify({ message: "Where are your buildings?", lead: { email: "lead@example.com" } }),
      }),
    );
    expect(ok.status).toBe(200);
    const okBody = (await ok.json()) as { data: { proEnabled: boolean; leadId: string; availabilityWindows: unknown[] } };
    expect(okBody.data.proEnabled).toBe(true);
    expect(okBody.data.leadId).toBe("lead-123");
    expect(okBody.data.availabilityWindows).toHaveLength(1);

    vi.mocked(sendConciergeMessage).mockRejectedValueOnce(new ConciergeApiError("Rate limited", 429));
    const limited = await POST(
      new Request("http://localhost/api/concierge", {
        method: "POST",
        body: JSON.stringify({ message: "Hello" }),
      }),
    );
    expect(limited.status).toBe(429);

    vi.mocked(sendConciergeMessage).mockRejectedValueOnce(new Error("ECONNREFUSED"));
    const upstreamDown = await POST(
      new Request("http://localhost/api/concierge", {
        method: "POST",
        body: JSON.stringify({ message: "Hello" }),
      }),
    );
    expect(upstreamDown.status).toBe(502);
  });
});

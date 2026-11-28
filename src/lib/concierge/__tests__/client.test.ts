import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({
  env: { CMS_API_URL: "https://emmut.example.com/" },
}));

import { checkConciergeEnabled, ConciergeApiError, sendConciergeMessage } from "../client";

describe("concierge client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("checks whether AI concierge is enabled and fails closed when disabled or offline", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ data: { enabled: true } }) }),
    );
    expect(await checkConciergeEnabled()).toBe(true);

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({ ok: true, json: async () => { throw new Error("bad json"); } }),
    );
    expect(await checkConciergeEnabled()).toBe(false);

    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ ok: false, status: 404 }));
    expect(await checkConciergeEnabled()).toBe(false);

    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("timeout")));
    expect(await checkConciergeEnabled()).toBe(false);
  });

  it("forwards questions cleanly, parses Pro fields, and throws ConciergeApiError on upstream error", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            data: {
              answer: "The Mercer has 4 furnished units.",
              buildingsReferenced: ["The Mercer"],
              leadCaptured: true,
              modelUsed: "gemini-2.5-flash",
              proEnabled: true,
              leadId: "lead-uuid-1",
              availabilityWindows: [
                {
                  buildingName: "The Mercer",
                  availableUnits: 2,
                  earliestMoveInDate: "2026-12-01",
                },
              ],
            },
          }),
        })
        .mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({ error: "Disabled" }) })
        .mockResolvedValueOnce({
          ok: false,
          status: 429,
          json: async () => ({ error: { message: "Daily limit reached" } }),
        })
        .mockResolvedValueOnce({
          ok: false,
          status: 500,
          json: async () => {
            throw new Error("not json");
          },
        }),
    );

    const reply = await sendConciergeMessage({
      message: "Do you have Mercer apartments?",
      lead: { email: "guest@example.com" },
    });
    expect(reply.leadCaptured).toBe(true);
    expect(reply.proEnabled).toBe(true);
    expect(reply.leadId).toBe("lead-uuid-1");
    expect(reply.availabilityWindows).toEqual([
      { buildingName: "The Mercer", availableUnits: 2, earliestMoveInDate: "2026-12-01" },
    ]);
    expect(reply.buildingsReferenced).toEqual(["The Mercer"]);

    await expect(sendConciergeMessage({ message: "Hello" })).rejects.toMatchObject({
      name: "ConciergeApiError",
      status: 404,
      message: "Disabled",
    });

    await expect(sendConciergeMessage({ message: "Hello again" })).rejects.toMatchObject({
      status: 429,
      message: "Daily limit reached",
    });

    await expect(sendConciergeMessage({ message: "Fallback status" })).rejects.toBeInstanceOf(ConciergeApiError);
  });
});

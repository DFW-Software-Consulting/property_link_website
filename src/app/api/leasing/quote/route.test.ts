import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/cms/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms/client")>(
    "@/lib/cms/client",
  );
  return {
    UpstreamLeasingError: actual.UpstreamLeasingError,
    requestPublicLeasingQuote: vi.fn(),
  };
});

import {
  requestPublicLeasingQuote,
  UpstreamLeasingError,
} from "@/lib/cms/client";
import { POST, __resetRateLimiter } from "./route";

const mockRequestQuote = vi.mocked(requestPublicLeasingQuote);

const VALID_BODY = {
  buildingSlug: "138-bowery",
  layout: "1 Bedroom",
  moveInDate: "2026-06-01",
  moveOutDate: "2026-08-30",
  occupants: 2,
};

function makeRequest(body: unknown, ip = "1.2.3.4"): Request {
  return new Request("https://propertylinknyc.com/api/leasing/quote", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  __resetRateLimiter();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("POST /api/leasing/quote", () => {
  it("returns 200 with quote on valid request", async () => {
    mockRequestQuote.mockResolvedValue({
      buildingSlug: "138-bowery",
      buildingName: "138 Bowery",
      layout: "1 Bedroom",
      moveInDate: "2026-06-01",
      moveOutDate: "2026-08-30",
      stayDays: 90,
      durationMonths: 3,
      stayTier: "furnished_30_plus",
      quotedMonthlyRate: 4500,
      quotedTotalDirect: 13500,
      estimatedOtaTotal: 15525,
      estimatedOtaSavings: 2025,
      estimatedMonthlyOtaSavings: 675,
      otaFeePercent: 15,
      securityDeposit: 4500,
    });

    const res = await POST(makeRequest(VALID_BODY));
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      quote: { estimatedOtaSavings: number };
    };
    expect(json.ok).toBe(true);
    expect(json.quote.estimatedOtaSavings).toBe(2025);
  });

  it("returns 400 on malformed JSON or < 30 day stay", async () => {
    expect((await POST(makeRequest("{bad"))).status).toBe(400);
    expect(
      (
        await POST(
          makeRequest({
            ...VALID_BODY,
            moveOutDate: "2026-06-10",
          }),
        )
      ).status,
    ).toBe(400);
    expect(mockRequestQuote).not.toHaveBeenCalled();
  });

  it("propagates 404 when feature flag is off and 502 on upstream failure", async () => {
    mockRequestQuote.mockRejectedValueOnce(
      new UpstreamLeasingError(404, "Direct leasing is not enabled"),
    );
    expect((await POST(makeRequest(VALID_BODY))).status).toBe(404);

    mockRequestQuote.mockRejectedValueOnce(
      new UpstreamLeasingError(500, "Upstream crash"),
    );
    expect((await POST(makeRequest(VALID_BODY))).status).toBe(502);

    mockRequestQuote.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    expect((await POST(makeRequest(VALID_BODY))).status).toBe(502);
  });

  it("enforces per-IP rate limit (30 req/min)", async () => {
    mockRequestQuote.mockResolvedValue({
      buildingSlug: null,
      buildingName: null,
      layout: "1 Bedroom",
      moveInDate: "2026-06-01",
      moveOutDate: "2026-08-30",
      stayDays: 90,
      durationMonths: 3,
      stayTier: "furnished_30_plus",
      quotedMonthlyRate: 4500,
      quotedTotalDirect: 13500,
      estimatedOtaTotal: 15525,
      estimatedOtaSavings: 2025,
      estimatedMonthlyOtaSavings: 675,
      otaFeePercent: 15,
      securityDeposit: 4500,
    });

    for (let i = 0; i < 30; i += 1) {
      const res = await POST(makeRequest(VALID_BODY, "9.9.9.9"));
      expect(res.status).toBe(200);
    }
    const limited = await POST(makeRequest(VALID_BODY, "9.9.9.9"));
    expect(limited.status).toBe(429);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  getPublicLeasingStatus,
  requestPublicLeasingQuote,
  submitPublicLeasingApplication,
  UpstreamLeasingError,
} from "../client";

function okJson(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("getPublicLeasingStatus", () => {
  it("returns validated status when direct_leasing_pipeline is enabled", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        okJson({
          data: {
            enabled: true,
            minimumStayDays: 30,
            otaFeePercent: 15,
            layouts: ["Studio", "1 Bedroom"],
            buildings: [
              {
                id: "b-1",
                slug: "138-bowery",
                name: "138 Bowery",
                neighborhood: "Bowery",
                address: "138 Bowery, NY",
                startingMonthlyRate: 4200,
              },
            ],
          },
        }),
      ),
    );

    const status = await getPublicLeasingStatus();
    expect(status.enabled).toBe(true);
    expect(status.buildings).toHaveLength(1);
  });

  it("fails closed on 404, bad JSON shape, and network failures", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("not found", { status: 404 })),
    );
    expect((await getPublicLeasingStatus()).enabled).toBe(false);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => okJson({ data: { enabled: "yes" } })),
    );
    expect((await getPublicLeasingStatus()).enabled).toBe(false);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("timeout");
      }),
    );
    expect((await getPublicLeasingStatus()).enabled).toBe(false);
  });
});

describe("requestPublicLeasingQuote", () => {
  const quotePayload = {
    buildingSlug: "138-bowery",
    layout: "1 Bedroom",
    moveInDate: "2026-06-01",
    moveOutDate: "2026-08-30",
    occupants: 2,
  };

  it("returns validated quote on 200", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        okJson({
          data: {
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
          },
        }),
      ),
    );

    const quote = await requestPublicLeasingQuote(quotePayload);
    expect(quote.quotedMonthlyRate).toBe(4500);
    expect(quote.estimatedOtaSavings).toBe(2025);
  });

  it("throws UpstreamLeasingError with parsed message on non-2xx", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        okJson({ error: { message: "Minimum stay is 30 days" } }, 400),
      ),
    );

    await expect(
      requestPublicLeasingQuote(quotePayload),
    ).rejects.toMatchObject({
      status: 400,
      message: "Minimum stay is 30 days",
    });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("bad gateway", { status: 502 })),
    );
    await expect(
      requestPublicLeasingQuote(quotePayload),
    ).rejects.toBeInstanceOf(UpstreamLeasingError);
  });
});

describe("submitPublicLeasingApplication", () => {
  it("posts FormData and validates 201 response", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        okJson(
          {
            data: {
              received: true,
              applicationNumber: "PL-2026-000142",
              status: "applied",
            },
          },
          201,
        ),
      ),
    );

    const formData = new FormData();
    formData.append("firstName", "Jane");
    const result = await submitPublicLeasingApplication(formData);
    expect(result.applicationNumber).toBe("PL-2026-000142");
  });

  it("throws UpstreamLeasingError with string or message fallback on error", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => okJson({ error: "Rate limited" }, 429)),
    );
    await expect(
      submitPublicLeasingApplication(new FormData()),
    ).rejects.toMatchObject({ status: 429, message: "Rate limited" });

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => okJson({ message: "Not enabled" }, 404)),
    );
    await expect(
      submitPublicLeasingApplication(new FormData()),
    ).rejects.toMatchObject({ status: 404, message: "Not enabled" });
  });
});

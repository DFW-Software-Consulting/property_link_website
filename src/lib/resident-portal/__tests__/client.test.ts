import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({
  env: { CMS_API_URL: "https://emmut.example.com/" },
}));

import {
  checkResidentPortalEnabled,
  fetchPortalOverview,
  fetchResidentDocumentDownload,
  replyMaintenanceThread,
  requestLeaseRenewal,
  requestPortalMagicLink,
  ResidentPortalApiError,
  submitResidentInspection,
  verifyPortalToken,
} from "../client";

describe("resident-portal client", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("checks whether the resident portal feature flag is enabled", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce({ ok: true, json: async () => ({ data: { enabled: true } }) }),
    );
    expect(await checkResidentPortalEnabled()).toBe(true);

    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce({ ok: false, status: 404, json: async () => ({}) }));
    expect(await checkResidentPortalEnabled()).toBe(false);

    vi.stubGlobal("fetch", vi.fn().mockRejectedValueOnce(new Error("timeout")));
    expect(await checkResidentPortalEnabled()).toBe(false);
  });

  it("sends magic link, verifies token, and loads overview including Pro capabilities", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { sent: true } }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ data: { email: "r@example.com", sessionToken: "s1", expiresAt: "2030-01-01" } }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          data: {
            residentEmail: "r@example.com",
            residentName: "Resident",
            capabilities: { proEnabled: true, dfwscBranding: true, onlinePaymentsEnabled: true },
            stays: [],
            invoices: [
              {
                id: "inv-1",
                invoiceNumber: "INV-1",
                reservationId: 10,
                issueDate: "2026-11-01",
                dueDate: "2026-11-15",
                status: "sent",
                totalAmount: 1000,
                balanceAmount: 1000,
                itemSummaries: ["Rent"],
                payUrl: "https://emmut.example.com/pay/tok-1",
              },
            ],
            maintenanceRequests: [],
            documents: [
              {
                id: "inv-1",
                kind: "invoice",
                title: "Invoice #INV-1",
                subtitle: "Status: sent",
                reservationId: 10,
                createdAt: null,
              },
            ],
            inspections: [],
          },
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    expect(await requestPortalMagicLink("r@example.com")).toEqual({ sent: true });
    expect((await verifyPortalToken("token-1234567890123456")).sessionToken).toBe("s1");
    const overview = await fetchPortalOverview("s1");
    expect(overview.residentEmail).toBe("r@example.com");
    expect(overview.capabilities?.proEnabled).toBe(true);
    expect(overview.invoices[0]?.payUrl).toBe("https://emmut.example.com/pay/tok-1");
  });

  it("forwards maintenance replies, lease renewals, inspections, document downloads, and propagates API errors", async () => {
    const okDownloadRes = {
      ok: true,
      headers: new Headers({ "content-type": "application/pdf" }),
      arrayBuffer: async () => new ArrayBuffer(4),
    };
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { id: 1 } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { reservationId: 10 } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ data: { id: "insp-1" } }) })
      .mockResolvedValueOnce(okDownloadRes)
      .mockResolvedValueOnce({ ok: false, status: 401, json: async () => ({ error: "Expired" }) })
      .mockResolvedValueOnce({
        ok: false,
        status: 403,
        json: async () => ({ error: { message: "Forbidden document" } }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 500,
        json: async () => {
          throw new Error("bad json");
        },
      });
    vi.stubGlobal("fetch", fetchMock);

    await expect(replyMaintenanceThread("s1", 5, "Hello")).resolves.toEqual({ id: 1 });
    await expect(requestLeaseRenewal("s1", { reservationId: 10 })).resolves.toEqual({ reservationId: 10 });
    await expect(
      submitResidentInspection("s1", {
        reservationId: 10,
        inspectionType: "move_in",
        checklist: [{ room: "Kitchen", condition: "good" }],
        photos: [],
      }),
    ).resolves.toEqual({ id: "insp-1" });
    await expect(fetchResidentDocumentDownload("s1", "invoice", "inv-1")).resolves.toBe(okDownloadRes);

    await expect(fetchPortalOverview("bad")).rejects.toMatchObject({
      message: "Expired",
      status: 401,
    });
    await expect(fetchResidentDocumentDownload("s1", "lease", "lease-9")).rejects.toMatchObject({
      message: "Forbidden document",
      status: 403,
    });
    await expect(fetchPortalOverview("bad")).rejects.toBeInstanceOf(ResidentPortalApiError);
  });
});

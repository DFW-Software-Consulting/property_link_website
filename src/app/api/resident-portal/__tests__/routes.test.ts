import { beforeEach, describe, expect, it, vi } from "vitest";

const cookieGetMock = vi.fn();

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({ get: cookieGetMock })),
}));

vi.mock("@/lib/resident-portal/client", async importOriginal => {
  const actual = await importOriginal<typeof import("@/lib/resident-portal/client")>();
  return {
    ...actual,
    requestPortalMagicLink: vi.fn(),
    verifyPortalToken: vi.fn(),
    fetchPortalOverview: vi.fn(),
    replyMaintenanceThread: vi.fn(),
    requestLeaseRenewal: vi.fn(),
    fetchResidentDocumentDownload: vi.fn(),
    submitResidentInspection: vi.fn(),
  };
});

import {
  fetchPortalOverview,
  fetchResidentDocumentDownload,
  replyMaintenanceThread,
  requestLeaseRenewal,
  requestPortalMagicLink,
  ResidentPortalApiError,
  submitResidentInspection,
  verifyPortalToken,
} from "@/lib/resident-portal/client";

import { GET as DOC_DOWNLOAD_GET } from "../documents/[kind]/[id]/route";
import { POST as INSPECTIONS_POST } from "../inspections/route";
import { POST as LOGOUT_POST } from "../logout/route";
import { POST as REPLY_POST } from "../maintenance/[id]/reply/route";
import { GET as OVERVIEW_GET } from "../overview/route";
import { POST as RENEWAL_POST } from "../renewal-request/route";
import { POST as REQUEST_LINK_POST } from "../request-link/route";
import { POST as VERIFY_POST } from "../verify/route";

describe("resident portal proxy API routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("validates request-link payload and forwards requests and errors", async () => {
    const bad = await REQUEST_LINK_POST(
      new Request("http://localhost/api/resident-portal/request-link", {
        method: "POST",
        body: "not-json",
      }),
    );
    expect(bad.status).toBe(400);

    vi.mocked(requestPortalMagicLink).mockResolvedValueOnce({ sent: true });
    const ok = await REQUEST_LINK_POST(
      new Request("http://localhost/api/resident-portal/request-link", {
        method: "POST",
        body: JSON.stringify({ email: "jane@example.com" }),
      }),
    );
    expect(ok.status).toBe(200);

    vi.mocked(requestPortalMagicLink).mockRejectedValueOnce(new ResidentPortalApiError("Rate limited", 429));
    const rateErr = await REQUEST_LINK_POST(
      new Request("http://localhost/api/resident-portal/request-link", {
        method: "POST",
        body: JSON.stringify({ email: "jane@example.com" }),
      }),
    );
    expect(rateErr.status).toBe(429);

    vi.mocked(requestPortalMagicLink).mockRejectedValueOnce(new Error("network"));
    const netErr = await REQUEST_LINK_POST(
      new Request("http://localhost/api/resident-portal/request-link", {
        method: "POST",
        body: JSON.stringify({ email: "jane@example.com" }),
      }),
    );
    expect(netErr.status).toBe(502);
  });

  it("validates verify token, sets httpOnly session cookie, handles errors, and clears cookie on logout", async () => {
    const badVerify = await VERIFY_POST(
      new Request("http://localhost/api/resident-portal/verify", {
        method: "POST",
        body: JSON.stringify({ token: "short" }),
      }),
    );
    expect(badVerify.status).toBe(400);

    vi.mocked(verifyPortalToken).mockResolvedValueOnce({
      email: "jane@example.com",
      sessionToken: "sess-1",
      expiresAt: "2030-01-01",
    });

    const res = await VERIFY_POST(
      new Request("http://localhost/api/resident-portal/verify", {
        method: "POST",
        body: JSON.stringify({ token: "valid-token-123456789" }),
      }),
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("plw_resident_session=sess-1");

    vi.mocked(verifyPortalToken).mockRejectedValueOnce(new ResidentPortalApiError("Expired", 400));
    const apiErr = await VERIFY_POST(
      new Request("http://localhost/api/resident-portal/verify", {
        method: "POST",
        body: JSON.stringify({ token: "valid-token-123456789" }),
      }),
    );
    expect(apiErr.status).toBe(400);

    vi.mocked(verifyPortalToken).mockRejectedValueOnce(new Error("timeout"));
    const fallbackErr = await VERIFY_POST(
      new Request("http://localhost/api/resident-portal/verify", {
        method: "POST",
        body: JSON.stringify({ token: "valid-token-123456789" }),
      }),
    );
    expect(fallbackErr.status).toBe(502);

    const logout = await LOGOUT_POST();
    expect(logout.status).toBe(200);
    expect(logout.headers.get("set-cookie")).toContain("plw_resident_session=");
  });

  it("requires session cookie on overview, reply, renewal, documents, and inspections", async () => {
    cookieGetMock.mockReturnValue(undefined);
    expect((await OVERVIEW_GET()).status).toBe(401);
    expect(
      (
        await REPLY_POST(
          new Request("http://localhost/api/resident-portal/maintenance/5/reply", {
            method: "POST",
            body: JSON.stringify({ body: "hi" }),
          }),
          { params: Promise.resolve({ id: "5" }) },
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await RENEWAL_POST(
          new Request("http://localhost/api/resident-portal/renewal-request", {
            method: "POST",
            body: JSON.stringify({ reservationId: 10 }),
          }),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await DOC_DOWNLOAD_GET(new Request("http://localhost/api/resident-portal/documents/invoice/inv-1"), {
          params: Promise.resolve({ kind: "invoice", id: "inv-1" }),
        })
      ).status,
    ).toBe(401);
    expect(
      (
        await INSPECTIONS_POST(
          new Request("http://localhost/api/resident-portal/inspections", {
            method: "POST",
            body: JSON.stringify({}),
          }),
        )
      ).status,
    ).toBe(401);
  });

  it("handles overview, reply, renewal validation and upstream error propagation", async () => {
    cookieGetMock.mockReturnValue({ value: "sess-1" });

    vi.mocked(fetchPortalOverview).mockResolvedValueOnce({
      residentEmail: "jane@example.com",
      residentName: "Jane",
      stays: [],
      invoices: [],
      maintenanceRequests: [],
    });
    expect((await OVERVIEW_GET()).status).toBe(200);

    vi.mocked(fetchPortalOverview).mockRejectedValueOnce(new ResidentPortalApiError("Not found", 404));
    expect((await OVERVIEW_GET()).status).toBe(404);

    vi.mocked(fetchPortalOverview).mockRejectedValueOnce(new Error("boom"));
    expect((await OVERVIEW_GET()).status).toBe(502);

    // Maintenance reply branches
    expect(
      (
        await REPLY_POST(
          new Request("http://localhost/api/resident-portal/maintenance/bad/reply", {
            method: "POST",
            body: JSON.stringify({ body: "hi" }),
          }),
          { params: Promise.resolve({ id: "bad" }) },
        )
      ).status,
    ).toBe(400);

    expect(
      (
        await REPLY_POST(
          new Request("http://localhost/api/resident-portal/maintenance/5/reply", {
            method: "POST",
            body: "not-json",
          }),
          { params: Promise.resolve({ id: "5" }) },
        )
      ).status,
    ).toBe(400);

    vi.mocked(replyMaintenanceThread).mockResolvedValueOnce({ id: 2 });
    const replyRes = await REPLY_POST(
      new Request("http://localhost/api/resident-portal/maintenance/5/reply", {
        method: "POST",
        body: JSON.stringify({ body: "Please ring bell" }),
      }),
      { params: Promise.resolve({ id: "5" }) },
    );
    expect(replyRes.status).toBe(201);

    vi.mocked(replyMaintenanceThread).mockRejectedValueOnce(new ResidentPortalApiError("Forbidden", 403));
    expect(
      (
        await REPLY_POST(
          new Request("http://localhost/api/resident-portal/maintenance/5/reply", {
            method: "POST",
            body: JSON.stringify({ body: "hi" }),
          }),
          { params: Promise.resolve({ id: "5" }) },
        )
      ).status,
    ).toBe(403);

    vi.mocked(replyMaintenanceThread).mockRejectedValueOnce(new Error("boom"));
    expect(
      (
        await REPLY_POST(
          new Request("http://localhost/api/resident-portal/maintenance/5/reply", {
            method: "POST",
            body: JSON.stringify({ body: "hi" }),
          }),
          { params: Promise.resolve({ id: "5" }) },
        )
      ).status,
    ).toBe(502);

    // Renewal branches
    expect(
      (
        await RENEWAL_POST(
          new Request("http://localhost/api/resident-portal/renewal-request", {
            method: "POST",
            body: JSON.stringify({ reservationId: -1 }),
          }),
        )
      ).status,
    ).toBe(400);

    vi.mocked(requestLeaseRenewal).mockResolvedValueOnce({ reservationId: 10 });
    expect(
      (
        await RENEWAL_POST(
          new Request("http://localhost/api/resident-portal/renewal-request", {
            method: "POST",
            body: JSON.stringify({ reservationId: 10 }),
          }),
        )
      ).status,
    ).toBe(201);

    vi.mocked(requestLeaseRenewal).mockRejectedValueOnce(new ResidentPortalApiError("Forbidden", 403));
    expect(
      (
        await RENEWAL_POST(
          new Request("http://localhost/api/resident-portal/renewal-request", {
            method: "POST",
            body: JSON.stringify({ reservationId: 10 }),
          }),
        )
      ).status,
    ).toBe(403);

    vi.mocked(requestLeaseRenewal).mockRejectedValueOnce(new Error("boom"));
    expect(
      (
        await RENEWAL_POST(
          new Request("http://localhost/api/resident-portal/renewal-request", {
            method: "POST",
            body: JSON.stringify({ reservationId: 10 }),
          }),
        )
      ).status,
    ).toBe(502);
  });

  it("proxies Pro document downloads and condition inspections with validation and error handling", async () => {
    cookieGetMock.mockReturnValue({ value: "sess-1" });

    // Invalid document kind
    const badDoc = await DOC_DOWNLOAD_GET(new Request("http://localhost/api/resident-portal/documents/other/1"), {
      params: Promise.resolve({ kind: "other", id: "1" }),
    });
    expect(badDoc.status).toBe(400);

    vi.mocked(fetchResidentDocumentDownload).mockResolvedValueOnce(
      new Response(Buffer.from("%PDF-1.4"), {
        status: 200,
        headers: {
          "content-type": "application/pdf",
          "content-disposition": 'attachment; filename="Invoice-1001.pdf"',
        },
      }),
    );
    const okDoc = await DOC_DOWNLOAD_GET(new Request("http://localhost/api/resident-portal/documents/invoice/inv-1"), {
      params: Promise.resolve({ kind: "invoice", id: "inv-1" }),
    });
    expect(okDoc.status).toBe(200);
    expect(okDoc.headers.get("Content-Type")).toBe("application/pdf");
    expect(okDoc.headers.get("Content-Disposition")).toContain("Invoice-1001.pdf");

    vi.mocked(fetchResidentDocumentDownload).mockResolvedValueOnce(new Response(Buffer.from("x"), { status: 200 }));
    const fallbackHeaderDoc = await DOC_DOWNLOAD_GET(
      new Request("http://localhost/api/resident-portal/documents/lease/lease-1"),
      { params: Promise.resolve({ kind: "lease", id: "lease-1" }) },
    );
    expect(fallbackHeaderDoc.status).toBe(200);
    expect(fallbackHeaderDoc.headers.get("Content-Disposition")).toContain("lease-lease-1.pdf");

    vi.mocked(fetchResidentDocumentDownload).mockRejectedValueOnce(new ResidentPortalApiError("Pro disabled", 404));
    expect(
      (
        await DOC_DOWNLOAD_GET(new Request("http://localhost/api/resident-portal/documents/lease/lease-1"), {
          params: Promise.resolve({ kind: "lease", id: "lease-1" }),
        })
      ).status,
    ).toBe(404);

    vi.mocked(fetchResidentDocumentDownload).mockRejectedValueOnce(new Error("timeout"));
    expect(
      (
        await DOC_DOWNLOAD_GET(new Request("http://localhost/api/resident-portal/documents/lease/lease-1"), {
          params: Promise.resolve({ kind: "lease", id: "lease-1" }),
        })
      ).status,
    ).toBe(502);

    // Inspections
    const badInsp = await INSPECTIONS_POST(
      new Request("http://localhost/api/resident-portal/inspections", {
        method: "POST",
        body: "bad-json",
      }),
    );
    expect(badInsp.status).toBe(400);

    vi.mocked(submitResidentInspection).mockResolvedValueOnce({ id: "insp-1", reservationId: 101 });
    const okInsp = await INSPECTIONS_POST(
      new Request("http://localhost/api/resident-portal/inspections", {
        method: "POST",
        body: JSON.stringify({
          reservationId: 101,
          inspectionType: "move_in",
          checklist: [{ room: "Kitchen", condition: "good" }],
        }),
      }),
    );
    expect(okInsp.status).toBe(201);

    vi.mocked(submitResidentInspection).mockRejectedValueOnce(new ResidentPortalApiError("Not allowed", 403));
    expect(
      (
        await INSPECTIONS_POST(
          new Request("http://localhost/api/resident-portal/inspections", {
            method: "POST",
            body: JSON.stringify({
              reservationId: 101,
              inspectionType: "move_in",
              checklist: [{ room: "Kitchen", condition: "good" }],
            }),
          }),
        )
      ).status,
    ).toBe(403);

    vi.mocked(submitResidentInspection).mockRejectedValueOnce(new Error("network"));
    expect(
      (
        await INSPECTIONS_POST(
          new Request("http://localhost/api/resident-portal/inspections", {
            method: "POST",
            body: JSON.stringify({
              reservationId: 101,
              inspectionType: "move_in",
              checklist: [{ room: "Kitchen", condition: "good" }],
            }),
          }),
        )
      ).status,
    ).toBe(502);
  });
});

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/maintenance/captcha", () => ({
  verifyCaptcha: vi.fn(),
}));

vi.mock("@/lib/cms/client", async () => {
  const actual = await vi.importActual<typeof import("@/lib/cms/client")>(
    "@/lib/cms/client",
  );
  return {
    UpstreamLeasingError: actual.UpstreamLeasingError,
    submitPublicLeasingApplication: vi.fn(),
  };
});

import {
  submitPublicLeasingApplication,
  UpstreamLeasingError,
} from "@/lib/cms/client";
import { verifyCaptcha } from "@/lib/maintenance/captcha";
import { POST, __resetRateLimiter } from "./route";

const mockVerifyCaptcha = vi.mocked(verifyCaptcha);
const mockSubmitApp = vi.mocked(submitPublicLeasingApplication);

function makeValidForm(overrides: Record<string, string | File | null> = {}) {
  const form = new FormData();
  form.append("firstName", (overrides.firstName as string) ?? "Jane");
  form.append("lastName", (overrides.lastName as string) ?? "Doe");
  form.append("email", (overrides.email as string) ?? "jane@example.com");
  form.append("phone", "212-555-0100");
  form.append("occupants", "2");
  form.append("buildingSlug", "138-bowery");
  form.append("layout", "1 Bedroom");
  form.append("moveInDate", (overrides.moveInDate as string) ?? "2026-06-01");
  form.append("moveOutDate", (overrides.moveOutDate as string) ?? "2026-08-30");
  form.append("isCorporate", (overrides.isCorporate as string) ?? "false");
  form.append("companyName", (overrides.companyName as string) ?? "");
  form.append("captchaToken", "tok-valid");
  form.append("website", (overrides.website as string) ?? "");

  if (overrides.passportOrId !== null) {
    form.append(
      "passportOrId",
      (overrides.passportOrId as File) ??
        new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "id.pdf", {
          type: "application/pdf",
        }),
    );
  }
  if (overrides.proofOfIncome !== null) {
    form.append(
      "proofOfIncome",
      (overrides.proofOfIncome as File) ??
        new File([new Uint8Array([0x25, 0x50, 0x44, 0x46])], "income.pdf", {
          type: "application/pdf",
        }),
    );
  }
  return form;
}

function makeRequest(form: FormData, ip = "1.2.3.4"): Request {
  return new Request("https://propertylinknyc.com/api/leasing/apply", {
    method: "POST",
    headers: { "x-forwarded-for": ip },
    body: form,
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  __resetRateLimiter();
  mockVerifyCaptcha.mockResolvedValue({ success: true });
  mockSubmitApp.mockResolvedValue({
    received: true,
    applicationNumber: "PL-2026-000142",
    status: "applied",
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("POST /api/leasing/apply", () => {
  it("returns 201 and forwards multipart payload on valid application", async () => {
    const res = await POST(makeRequest(makeValidForm()));
    expect(res.status).toBe(201);
    const json = (await res.json()) as {
      ok: boolean;
      applicationNumber: string;
    };
    expect(json.ok).toBe(true);
    expect(json.applicationNumber).toBe("PL-2026-000142");
    expect(mockSubmitApp).toHaveBeenCalledTimes(1);
  });

  it("drops honeypot submissions with 200", async () => {
    const res = await POST(
      makeRequest(makeValidForm({ website: "https://bot.test" })),
    );
    expect(res.status).toBe(200);
    expect(mockSubmitApp).not.toHaveBeenCalled();
  });

  it("enforces CAPTCHA, required documents, and file type checks", async () => {
    mockVerifyCaptcha.mockResolvedValueOnce({ success: false });
    expect((await POST(makeRequest(makeValidForm()))).status).toBe(403);

    expect(
      (await POST(makeRequest(makeValidForm({ passportOrId: null })))).status,
    ).toBe(400);

    const badFile = new File([new Uint8Array([1, 2, 3])], "virus.exe", {
      type: "application/x-msdownload",
    });
    expect(
      (await POST(makeRequest(makeValidForm({ proofOfIncome: badFile }))))
        .status,
    ).toBe(400);

    expect(
      (
        await POST(
          new Request("https://propertylinknyc.com/api/leasing/apply", {
            method: "POST",
            body: "not-multipart",
          }),
        )
      ).status,
    ).toBe(400);

    expect(
      (
        await POST(
          makeRequest(makeValidForm({ firstName: "", email: "bad" })),
        )
      ).status,
    ).toBe(400);
  });

  it("propagates 404 when flag is off, 502 on upstream failure, and enforces rate limit", async () => {
    mockSubmitApp.mockRejectedValueOnce(
      new UpstreamLeasingError(404, "Direct leasing is not enabled"),
    );
    expect((await POST(makeRequest(makeValidForm(), "2.2.2.2"))).status).toBe(
      404,
    );

    mockSubmitApp.mockRejectedValueOnce(new Error("network down"));
    expect((await POST(makeRequest(makeValidForm(), "2.2.2.2"))).status).toBe(
      502,
    );

    for (let i = 0; i < 5; i += 1) {
      const ok = await POST(makeRequest(makeValidForm(), "8.8.8.8"));
      expect(ok.status).toBe(201);
    }
    const blocked = await POST(makeRequest(makeValidForm(), "8.8.8.8"));
    expect(blocked.status).toBe(429);
  });
});

import { describe, expect, it } from "vitest";
import {
  DIRECT_LEASING_MAX_FILE_BYTES,
  directLeasingApplicationSchema,
  directQuoteRequestSchema,
  validateLeasingDocumentFile,
} from "../direct-leasing";

describe("directQuoteRequestSchema", () => {
  it("accepts a valid 30+ day stay quote request", () => {
    const parsed = directQuoteRequestSchema.safeParse({
      buildingSlug: "138-bowery",
      layout: "1 Bedroom",
      moveInDate: "2026-06-01",
      moveOutDate: "2026-08-30",
      occupants: 2,
    });
    expect(parsed.success).toBe(true);
  });

  it("rejects stays under 30 days and inverted dates", () => {
    const shortStay = directQuoteRequestSchema.safeParse({
      layout: "Studio",
      moveInDate: "2026-06-01",
      moveOutDate: "2026-06-15",
    });
    expect(shortStay.success).toBe(false);

    const inverted = directQuoteRequestSchema.safeParse({
      layout: "Studio",
      moveInDate: "2026-06-15",
      moveOutDate: "2026-06-01",
    });
    expect(inverted.success).toBe(false);
  });
});

describe("directLeasingApplicationSchema", () => {
  const validPayload = {
    firstName: "Jane",
    lastName: "Doe",
    email: "JANE@Example.com",
    phone: "212-555-0100",
    occupants: 1,
    buildingSlug: "138-bowery",
    layout: "1 Bedroom",
    moveInDate: "2026-06-01",
    moveOutDate: "2026-08-30",
    isCorporate: false,
  };

  it("normalizes email and validates standard applications", () => {
    const parsed = directLeasingApplicationSchema.safeParse(validPayload);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("jane@example.com");
    }
  });

  it("requires companyName when isCorporate is true", () => {
    const missingCompany = directLeasingApplicationSchema.safeParse({
      ...validPayload,
      isCorporate: true,
      companyName: "",
    });
    expect(missingCompany.success).toBe(false);

    const withCompany = directLeasingApplicationSchema.safeParse({
      ...validPayload,
      isCorporate: true,
      companyName: "Acme Corp",
    });
    expect(withCompany.success).toBe(true);
  });
});

describe("validateLeasingDocumentFile", () => {
  it("accepts PDF, JPG, PNG, and WEBP up to 8 MB", () => {
    expect(
      validateLeasingDocumentFile(
        { name: "passport.pdf", type: "application/pdf", size: 1024 },
        "Government ID",
      ),
    ).toBeNull();
    expect(
      validateLeasingDocumentFile(
        { name: "id.webp", type: "image/webp", size: 2048 },
        "Government ID",
      ),
    ).toBeNull();
  });

  it("rejects empty, oversized, or unsupported MIME files", () => {
    expect(
      validateLeasingDocumentFile(
        { name: "empty.pdf", type: "application/pdf", size: 0 },
        "Government ID",
      ),
    ).toContain("cannot be empty");

    expect(
      validateLeasingDocumentFile(
        {
          name: "huge.pdf",
          type: "application/pdf",
          size: DIRECT_LEASING_MAX_FILE_BYTES + 1,
        },
        "Government ID",
      ),
    ).toContain("exceeds the 8 MB");

    expect(
      validateLeasingDocumentFile(
        { name: "script.exe", type: "application/x-msdownload", size: 512 },
        "Government ID",
      ),
    ).toContain("must be a PDF, JPG, PNG, or WEBP");
  });
});

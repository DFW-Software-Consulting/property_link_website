import { NextResponse } from "next/server";
import {
  submitPublicLeasingApplication,
  UpstreamLeasingError,
} from "@/lib/cms/client";
import { verifyCaptcha } from "@/lib/maintenance/captcha";
import { createIpRateLimiter } from "@/lib/rate-limit";
import {
  directLeasingApplicationSchema,
  validateLeasingDocumentFile,
  type DirectLeasingApplicationInput,
} from "@/lib/schemas/direct-leasing";

export const runtime = "nodejs";

const applyLimiter = createIpRateLimiter(5, 10 * 60 * 1000);

export function __resetRateLimiter(): void {
  applyLimiter.reset();
}

const FILE_FIELDS = [
  { key: "passportOrId", label: "Government ID / Passport", required: true },
  { key: "proofOfIncome", label: "Proof of Income", required: true },
  {
    key: "corporateLetter",
    label: "Corporate Sponsor Letter",
    required: false,
  },
] as const;

function appendApplicationFields(
  target: FormData,
  data: DirectLeasingApplicationInput,
): void {
  const entries: Array<[string, string]> = [
    ["firstName", data.firstName],
    ["lastName", data.lastName],
    ["email", data.email],
    ["phone", data.phone ?? ""],
    ["occupants", String(data.occupants)],
    ["buildingSlug", data.buildingSlug ?? ""],
    ["layout", data.layout],
    ["moveInDate", data.moveInDate],
    ["moveOutDate", data.moveOutDate],
    ["isCorporate", String(data.isCorporate)],
    ["companyName", data.companyName ?? ""],
    ["corporateContact", data.corporateContact ?? ""],
    ["message", data.message ?? ""],
    ["source", data.isCorporate ? "corporate" : "website_apply"],
  ];
  for (const [key, value] of entries) {
    target.append(key, value);
  }
}

function readFormText(form: FormData, key: string): string {
  const value = form.get(key);
  return typeof value === "string" ? value : "";
}

function attachValidatedFiles(form: FormData, target: FormData): string | null {
  for (const spec of FILE_FIELDS) {
    const entry = form.get(spec.key);
    const hasFile = entry instanceof File && entry.size > 0;
    if (!hasFile) {
      if (spec.required) return `${spec.label} is required.`;
      continue;
    }
    const fileError = validateLeasingDocumentFile(entry, spec.label);
    if (fileError) return fileError;
    target.append(spec.key, entry, entry.name);
  }
  return null;
}

function mapUpstreamApplyError(error: unknown): NextResponse {
  if (error instanceof UpstreamLeasingError) {
    const status =
      error.status === 404 || error.status === 400 || error.status === 429
        ? error.status
        : 502;
    return NextResponse.json({ error: error.message }, { status });
  }
  return NextResponse.json(
    { error: "Unable to submit your application right now." },
    { status: 502 },
  );
}

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Expected multipart/form-data." },
      { status: 400 },
    );
  }

  if (readFormText(form, "website").trim() !== "") {
    return NextResponse.json({ ok: true }, { status: 200 });
  }
  if (applyLimiter.isLimited(ip)) {
    return NextResponse.json(
      { error: "Too many submissions. Please try again later." },
      { status: 429 },
    );
  }

  const parsed = directLeasingApplicationSchema.safeParse({
    firstName: readFormText(form, "firstName"),
    lastName: readFormText(form, "lastName"),
    email: readFormText(form, "email"),
    phone: readFormText(form, "phone"),
    occupants: Number(readFormText(form, "occupants") || "1"),
    buildingSlug: readFormText(form, "buildingSlug"),
    layout: readFormText(form, "layout") || "1 Bedroom",
    moveInDate: readFormText(form, "moveInDate"),
    moveOutDate: readFormText(form, "moveOutDate"),
    isCorporate: readFormText(form, "isCorporate") === "true",
    companyName: readFormText(form, "companyName"),
    corporateContact: readFormText(form, "corporateContact"),
    message: readFormText(form, "message"),
    captchaToken: readFormText(form, "captchaToken"),
    website: readFormText(form, "website"),
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const captcha = await verifyCaptcha(parsed.data.captchaToken || null, ip);
  if (!captcha.success) {
    return NextResponse.json(
      { error: "CAPTCHA verification failed. Please try again." },
      { status: 403 },
    );
  }

  const upstreamForm = new FormData();
  appendApplicationFields(upstreamForm, parsed.data);
  const fileError = attachValidatedFiles(form, upstreamForm);
  if (fileError) {
    return NextResponse.json({ error: fileError }, { status: 400 });
  }

  try {
    const result = await submitPublicLeasingApplication(upstreamForm);
    return NextResponse.json(
      {
        ok: true,
        applicationNumber: result.applicationNumber,
        status: result.status,
        quote: result.quote,
      },
      { status: 201 },
    );
  } catch (error) {
    return mapUpstreamApplyError(error);
  }
}

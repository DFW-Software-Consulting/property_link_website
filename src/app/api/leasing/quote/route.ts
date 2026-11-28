import { NextResponse } from "next/server";
import {
  requestPublicLeasingQuote,
  UpstreamLeasingError,
} from "@/lib/cms/client";
import { createIpRateLimiter } from "@/lib/rate-limit";
import { directQuoteRequestSchema } from "@/lib/schemas/direct-leasing";

export const runtime = "nodejs";

const quoteLimiter = createIpRateLimiter(30, 60 * 1000);

export function __resetRateLimiter(): void {
  quoteLimiter.reset();
}

export async function POST(request: Request) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";

  if (quoteLimiter.isLimited(ip)) {
    return NextResponse.json(
      { error: "Too many quote requests. Please try again in a moment." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body." },
      { status: 400 },
    );
  }

  const parsed = directQuoteRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", issues: parsed.error.issues },
      { status: 400 },
    );
  }

  try {
    const quote = await requestPublicLeasingQuote({
      buildingSlug: parsed.data.buildingSlug || undefined,
      layout: parsed.data.layout,
      moveInDate: parsed.data.moveInDate,
      moveOutDate: parsed.data.moveOutDate,
      occupants: parsed.data.occupants,
    });
    return NextResponse.json({ ok: true, quote }, { status: 200 });
  } catch (error) {
    if (error instanceof UpstreamLeasingError) {
      const status =
        error.status === 404 || error.status === 400 || error.status === 429
          ? error.status
          : 502;
      return NextResponse.json({ error: error.message }, { status });
    }
    return NextResponse.json(
      { error: "Unable to calculate direct quote right now." },
      { status: 502 },
    );
  }
}

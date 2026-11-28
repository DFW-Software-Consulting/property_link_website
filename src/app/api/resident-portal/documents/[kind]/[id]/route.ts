import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import {
  fetchResidentDocumentDownload,
  RESIDENT_SESSION_COOKIE,
  ResidentPortalApiError,
} from "@/lib/resident-portal/client";
import { residentVaultDocumentKindSchema } from "@/lib/resident-portal/schema";

export async function GET(
  _request: Request,
  context: { params: Promise<{ kind: string; id: string }> },
) {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(RESIDENT_SESSION_COOKIE)?.value;
  if (!sessionToken) {
    return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  }

  const { kind, id } = await context.params;
  const parsedKind = residentVaultDocumentKindSchema.safeParse(kind);
  const decodedId = decodeURIComponent(id).trim();
  if (!parsedKind.success || !decodedId || decodedId.length > 191) {
    return NextResponse.json({ error: "Invalid document request" }, { status: 400 });
  }

  try {
    const upstream = await fetchResidentDocumentDownload(sessionToken, parsedKind.data, decodedId);
    const bytes = await upstream.arrayBuffer();
    const contentType = upstream.headers.get("content-type") || "application/pdf";
    const disposition =
      upstream.headers.get("content-disposition") || `attachment; filename="${parsedKind.data}-${decodedId}.pdf"`;

    return new NextResponse(bytes, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": disposition,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof ResidentPortalApiError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    return NextResponse.json({ error: "Unable to download document" }, { status: 502 });
  }
}

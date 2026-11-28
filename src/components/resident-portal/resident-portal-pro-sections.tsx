"use client";

import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { ResidentPortalOverview, SubmitConditionInspectionInput } from "@/lib/resident-portal/schema";

const DEFAULT_ROOMS: Array<{ room: string; condition: "good" | "fair" | "damaged"; notes: string }> = [
  { room: "Living Area", condition: "good", notes: "" },
  { room: "Kitchen", condition: "good", notes: "" },
  { room: "Bedroom", condition: "good", notes: "" },
  { room: "Bathroom", condition: "good", notes: "" },
];

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export function formatPortalUtcDate(iso: string | null): string {
  if (!iso) return "TBD";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "TBD";
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(parsed);
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const idx = result.indexOf(",");
      resolve(idx >= 0 ? result.slice(idx + 1) : result);
    };
    reader.onerror = () => reject(new Error(`Unable to read ${file.name}`));
    reader.readAsDataURL(file);
  });
}

async function encodePhotoFiles(files: File[]) {
  const encodedPhotos = [];
  for (const file of files.slice(0, 6)) {
    if (file.size > MAX_PHOTO_BYTES) {
      throw new Error(`Photo "${file.name}" exceeds the 5MB limit`);
    }
    encodedPhotos.push({
      fileName: file.name,
      mimeType: file.type || "image/jpeg",
      dataBase64: await readFileAsBase64(file),
    });
  }
  return encodedPhotos;
}

export function ResidentPortalProUpgradeBanner() {
  return (
    <Card className="border-blue-200 bg-blue-50/70 text-blue-950" data-testid="plw-pro-upgrade-banner">
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base font-semibold">Resident Portal Pro</CardTitle>
          <Badge variant="outline" className="border-blue-300 bg-blue-100/80 text-blue-900">
            DFWSC Pro Add-On
          </Badge>
        </div>
        <CardDescription className="text-blue-800">
          Unlock the Document Vault, 1-click Pay Now links, and Digital Move-In / Move-Out Condition Inspections.
        </CardDescription>
      </CardHeader>
      <CardContent className="text-xs text-blue-900">
        <ul className="list-disc space-y-1 pl-5">
          <li>Download signed leases, invoice statements, and welcome packet PDFs</li>
          <li>Pay open balances online directly from your portal</li>
          <li>Submit room-by-room condition checklists with photo documentation</li>
        </ul>
      </CardContent>
    </Card>
  );
}

function DocumentVaultCard({ documents }: { documents: NonNullable<ResidentPortalOverview["documents"]> }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Document Vault</CardTitle>
        <CardDescription>Download your signed leases, invoice statements, and welcome packet PDFs.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-2">
        {documents.length === 0 ? (
          <p className="text-sm text-muted-foreground">No vault documents available yet.</p>
        ) : (
          documents.map(doc => (
            <div
              key={`${doc.kind}-${doc.id}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-sm"
            >
              <div>
                <p className="font-medium">{doc.title}</p>
                <p className="text-xs text-muted-foreground">
                  {doc.subtitle || doc.kind}
                  {doc.createdAt ? ` · ${formatPortalUtcDate(doc.createdAt)}` : ""}
                </p>
              </div>
              <a
                href={`/api/resident-portal/documents/${doc.kind}/${encodeURIComponent(doc.id)}`}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ size: "sm", variant: "outline" })}
              >
                Download PDF
              </a>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}

function InspectionChecklistRow({
  item,
  onChange,
}: {
  item: { room: string; condition: "good" | "fair" | "damaged"; notes: string };
  onChange: (patch: Partial<{ room: string; condition: "good" | "fair" | "damaged"; notes: string }>) => void;
}) {
  return (
    <div className="grid gap-2 rounded border p-2.5 sm:grid-cols-3">
      <Input value={item.room} onChange={e => onChange({ room: e.target.value })} placeholder="Room" />
      <select
        aria-label={`Condition for ${item.room}`}
        value={item.condition}
        onChange={e => onChange({ condition: e.target.value as "good" | "fair" | "damaged" })}
        className="h-9 rounded-md border bg-background px-3 text-sm"
      >
        <option value="good">Good</option>
        <option value="fair">Fair</option>
        <option value="damaged">Damaged</option>
      </select>
      <Input value={item.notes} onChange={e => onChange({ notes: e.target.value })} placeholder="Notes (optional)" />
    </div>
  );
}

function ConditionInspectionCard({
  stays,
  inspections,
  onSubmitInspection,
}: {
  stays: ResidentPortalOverview["stays"];
  inspections: NonNullable<ResidentPortalOverview["inspections"]>;
  onSubmitInspection: (input: SubmitConditionInspectionInput) => Promise<void>;
}) {
  const [reservationId, setReservationId] = useState<number>(stays[0]?.reservationId ?? 0);
  const [inspectionType, setInspectionType] = useState<"move_in" | "move_out">("move_in");
  const [checklist, setChecklist] = useState(DEFAULT_ROOMS);
  const [overallNotes, setOverallNotes] = useState("");
  const [photos, setPhotos] = useState<File[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  const selectedStayId = stays.some(s => s.reservationId === reservationId)
    ? reservationId
    : (stays[0]?.reservationId ?? 0);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!selectedStayId) return;

    setSubmitting(true);
    setSubmitError(null);
    setSubmitSuccess(false);

    try {
      const encodedPhotos = await encodePhotoFiles(photos);
      await onSubmitInspection({
        reservationId: selectedStayId,
        inspectionType,
        overallNotes: overallNotes.trim() || undefined,
        checklist: checklist
          .map(item => ({ room: item.room.trim(), condition: item.condition, notes: item.notes.trim() || undefined }))
          .filter(item => item.room.length > 0),
        photos: encodedPhotos,
      });

      setOverallNotes("");
      setPhotos([]);
      setSubmitSuccess(true);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Unable to submit inspection");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Move-In / Move-Out Condition Inspection</CardTitle>
        <CardDescription>Submit room-by-room unit condition notes and optional photos.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {stays.length > 0 ? (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <select
                aria-label="Inspection stay"
                value={selectedStayId}
                onChange={e => setReservationId(Number(e.target.value))}
                className="h-9 rounded-md border bg-background px-3 text-sm"
              >
                {stays.map(stay => (
                  <option key={stay.reservationId} value={stay.reservationId}>
                    {stay.propertyName}
                  </option>
                ))}
              </select>
              <select
                aria-label="Inspection type"
                value={inspectionType}
                onChange={e => setInspectionType(e.target.value as "move_in" | "move_out")}
                className="h-9 rounded-md border bg-background px-3 text-sm"
              >
                <option value="move_in">Move-In</option>
                <option value="move_out">Move-Out</option>
              </select>
            </div>

            <div className="space-y-2">
              {checklist.map((item, idx) => (
                <InspectionChecklistRow
                  key={idx}
                  item={item}
                  onChange={patch =>
                    setChecklist(prev => prev.map((row, rIdx) => (rIdx === idx ? { ...row, ...patch } : row)))
                  }
                />
              ))}
            </div>

            <Textarea
              rows={2}
              value={overallNotes}
              onChange={e => setOverallNotes(e.target.value)}
              placeholder="Overall unit condition notes..."
            />

            <Input
              type="file"
              accept="image/jpeg,image/png,image/gif"
              multiple
              onChange={e => setPhotos(Array.from(e.target.files ?? []).slice(0, 6))}
            />

            <Button type="submit" size="sm" disabled={submitting}>
              {submitting ? "Submitting..." : "Submit Inspection"}
            </Button>
            {submitSuccess ? <p className="text-sm text-emerald-700">Condition inspection submitted.</p> : null}
            {submitError ? <p className="text-sm text-destructive">{submitError}</p> : null}
          </form>
        ) : null}

        {inspections.length > 0 ? (
          <div className="space-y-2 border-t pt-3">
            <p className="text-sm font-medium">Submitted Inspections</p>
            {inspections.map(insp => (
              <div key={insp.id} className="rounded border p-3 text-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">{insp.propertyName}</span>
                  <Badge variant="secondary">{insp.inspectionType === "move_in" ? "Move-In" : "Move-Out"}</Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {formatPortalUtcDate(insp.submittedAt)} · {insp.checklist.length} room(s) · {insp.photos.length} photo(s)
                </p>
              </div>
            ))}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function ResidentPortalProSections({
  overview,
  onSubmitInspection,
}: {
  overview: ResidentPortalOverview;
  onSubmitInspection: (input: SubmitConditionInspectionInput) => Promise<void>;
}) {
  return (
    <div className="space-y-6">
      <DocumentVaultCard documents={overview.documents ?? []} />
      <ConditionInspectionCard
        stays={overview.stays}
        inspections={overview.inspections ?? []}
        onSubmitInspection={onSubmitInspection}
      />
    </div>
  );
}

"use client";

import { FileUp } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LeasingDocumentUploads({
  onPassportChange,
  onIncomeChange,
  onCorporateChange,
  fileError,
}: {
  onPassportChange: (file: File | null) => void;
  onIncomeChange: (file: File | null) => void;
  onCorporateChange: (file: File | null) => void;
  fileError: string | null;
}) {
  return (
    <>
      <div className="grid gap-4 rounded-xl border bg-muted/20 p-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="doc-passport" className="flex items-center gap-1.5">
            <FileUp className="size-4" aria-hidden />
            Government ID / Passport <span className="text-destructive">*</span>
          </Label>
          <Input
            id="doc-passport"
            type="file"
            accept=".pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => onPassportChange(e.target.files?.[0] ?? null)}
          />
          <span className="text-xs text-muted-foreground">
            PDF, JPG, PNG, WEBP up to 8 MB
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="doc-income" className="flex items-center gap-1.5">
            <FileUp className="size-4" aria-hidden />
            Proof of Income <span className="text-destructive">*</span>
          </Label>
          <Input
            id="doc-income"
            type="file"
            accept=".pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => onIncomeChange(e.target.files?.[0] ?? null)}
          />
          <span className="text-xs text-muted-foreground">
            Paystubs, offer letter, or bank statement
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="doc-corporate" className="flex items-center gap-1.5">
            <FileUp className="size-4" aria-hidden />
            Corporate Sponsor Letter
          </Label>
          <Input
            id="doc-corporate"
            type="file"
            accept=".pdf,image/jpeg,image/png,image/webp"
            onChange={(e) => onCorporateChange(e.target.files?.[0] ?? null)}
          />
          <span className="text-xs text-muted-foreground">Optional</span>
        </div>
      </div>

      {fileError && (
        <p role="alert" className="text-sm text-destructive">
          {fileError}
        </p>
      )}
    </>
  );
}

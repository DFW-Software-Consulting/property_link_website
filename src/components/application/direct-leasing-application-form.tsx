"use client";

import { useCallback, useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type {
  PublicLeasingApplyResult,
  PublicLeasingBuildingOption,
} from "@/lib/cms/types";
import {
  directLeasingApplicationSchema,
  validateLeasingDocumentFile,
  type DirectLeasingApplicationInput,
} from "@/lib/schemas/direct-leasing";
import { TurnstileWidget } from "@/components/maintenance/turnstile-widget";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { DirectLeasingFieldsGrid } from "./direct-leasing-fields-grid";
import type { QuotePrefillSelection } from "./direct-quote-calculator";
import { LeasingDocumentUploads } from "./leasing-document-uploads";

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

function defaultDateOffset(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function submitDirectApplicationForm(
  formData: FormData,
): Promise<PublicLeasingApplyResult> {
  const res = await fetch("/api/leasing/apply", {
    method: "POST",
    body: formData,
  });
  const json = (await res.json().catch(() => null)) as
    | (PublicLeasingApplyResult & { error?: string })
    | null;
  if (!res.ok || !json?.applicationNumber) {
    throw new Error(json?.error ?? "Unable to submit application");
  }
  return json;
}

function validateRequiredFiles(
  passportFile: File | null,
  incomeFile: File | null,
  corporateFile: File | null,
): string | null {
  if (!passportFile) return "Please upload your Government ID or Passport.";
  const idErr = validateLeasingDocumentFile(
    passportFile,
    "Government ID / Passport",
  );
  if (idErr) return idErr;

  if (!incomeFile) {
    return "Please upload your Proof of Income / Employment.";
  }
  const incErr = validateLeasingDocumentFile(incomeFile, "Proof of Income");
  if (incErr) return incErr;

  if (corporateFile) {
    return validateLeasingDocumentFile(
      corporateFile,
      "Corporate Sponsor Letter",
    );
  }
  return null;
}

function buildDirectApplicationFormData(
  values: DirectLeasingApplicationInput,
  captchaToken: string,
  passportFile: File,
  incomeFile: File,
  corporateFile: File | null,
): FormData {
  const formData = new FormData();
  const pairs: Array<[string, string]> = [
    ["firstName", values.firstName],
    ["lastName", values.lastName],
    ["email", values.email],
    ["phone", values.phone ?? ""],
    ["occupants", String(values.occupants)],
    ["buildingSlug", values.buildingSlug ?? ""],
    ["layout", values.layout],
    ["moveInDate", values.moveInDate],
    ["moveOutDate", values.moveOutDate],
    ["isCorporate", String(values.isCorporate)],
    ["companyName", values.companyName ?? ""],
    ["corporateContact", values.corporateContact ?? ""],
    ["message", values.message ?? ""],
    ["captchaToken", captchaToken],
    ["website", values.website ?? ""],
  ];
  for (const [k, v] of pairs) formData.append(k, v);
  formData.append("passportOrId", passportFile, passportFile.name);
  formData.append("proofOfIncome", incomeFile, incomeFile.name);
  if (corporateFile) {
    formData.append("corporateLetter", corporateFile, corporateFile.name);
  }
  return formData;
}

function ApplicationSubmittedCard({
  result,
}: {
  result: PublicLeasingApplyResult;
}) {
  return (
    <div className="flex flex-col gap-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-6 sm:p-8">
      <div className="flex items-center gap-3">
        <CheckCircle2 className="size-7 text-emerald-600" aria-hidden />
        <div>
          <h3 className="font-heading text-xl font-semibold">
            Direct Application Submitted
          </h3>
          <p className="text-sm text-muted-foreground">
            Reference{" "}
            <span className="font-mono font-semibold text-foreground">
              {result.applicationNumber}
            </span>
          </p>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Next steps: <strong>Screen</strong> (automated identity &amp; income
        verification) &rarr; <strong>Sign</strong> (direct lease agreement)
        &rarr; <strong>Move In</strong>.
        {result.quote
          ? ` Locked direct rate: $${result.quote.quotedMonthlyRate.toLocaleString()}/mo (saving ~$${result.quote.estimatedOtaSavings.toLocaleString()} in OTA fees).`
          : ""}
      </p>
    </div>
  );
}

function DirectCaptchaSection({
  onVerify,
  onExpire,
  error,
}: {
  onVerify: (token: string) => void;
  onExpire: () => void;
  error: string | null;
}) {
  if (!TURNSTILE_SITE_KEY) return null;
  return (
    <div className="flex flex-col gap-2">
      <TurnstileWidget
        siteKey={TURNSTILE_SITE_KEY}
        onVerify={onVerify}
        onExpire={onExpire}
      />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function DirectLeasingApplicationForm({
  buildings,
  prefill,
}: {
  buildings: PublicLeasingBuildingOption[];
  prefill?: QuotePrefillSelection | null;
}) {
  const [captchaToken, setCaptchaToken] = useState("");
  const [captchaError, setCaptchaError] = useState<string | null>(null);
  const [passportFile, setPassportFile] = useState<File | null>(null);
  const [incomeFile, setIncomeFile] = useState<File | null>(null);
  const [corporateFile, setCorporateFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] =
    useState<PublicLeasingApplyResult | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<DirectLeasingApplicationInput>({
    resolver: zodResolver(directLeasingApplicationSchema) as never,
    defaultValues: {
      firstName: "",
      lastName: "",
      email: "",
      phone: "",
      occupants: 1,
      buildingSlug: buildings[0]?.slug ?? "",
      layout: "1 Bedroom" as const,
      moveInDate: defaultDateOffset(14),
      moveOutDate: defaultDateOffset(104),
      isCorporate: false,
      companyName: "",
      corporateContact: "",
      message: "",
      captchaToken: "",
      website: "",
    },
  });

  useEffect(() => {
    if (!prefill) return;
    setValue("buildingSlug", prefill.buildingSlug);
    setValue("layout", prefill.layout);
    setValue("moveInDate", prefill.moveInDate);
    setValue("moveOutDate", prefill.moveOutDate);
    setValue("occupants", prefill.occupants);
  }, [prefill, setValue]);

  const isCorporate = Boolean(watch("isCorporate"));
  const handleVerify = useCallback((token: string) => {
    setCaptchaToken(token);
    setCaptchaError(null);
  }, []);
  const handleExpire = useCallback(() => setCaptchaToken(""), []);

  const mutation = useMutation({
    mutationFn: submitDirectApplicationForm,
    onSuccess: (data) => {
      setSubmittedResult(data);
      toast.success(
        `Application ${data.applicationNumber} received! Our leasing team is reviewing your documents.`,
      );
    },
    onError: (err: Error) => {
      toast.error(err.message || "Failed to submit application");
    },
  });

  function onValid(values: DirectLeasingApplicationInput) {
    const err = validateRequiredFiles(passportFile, incomeFile, corporateFile);
    setFileError(err);
    if (err || !passportFile || !incomeFile) return;

    if (TURNSTILE_SITE_KEY && !captchaToken) {
      setCaptchaError("Please complete the CAPTCHA before submitting.");
      return;
    }

    mutation.mutate(
      buildDirectApplicationFormData(
        values,
        captchaToken,
        passportFile,
        incomeFile,
        corporateFile,
      ),
    );
  }

  if (submittedResult) {
    return <ApplicationSubmittedCard result={submittedResult} />;
  }

  return (
    <form
      id="direct-leasing-form"
      onSubmit={handleSubmit(onValid)}
      noValidate
      className="flex flex-col gap-6 rounded-xl bg-card p-6 ring-1 ring-foreground/10 sm:p-8"
    >
      <div className="sr-only" aria-hidden>
        <label htmlFor="direct-website">Website</label>
        <input
          id="direct-website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          {...register("website")}
        />
      </div>

      <DirectLeasingFieldsGrid
        register={register}
        control={control}
        errors={errors}
        buildings={buildings}
        isCorporate={isCorporate}
      />

      <LeasingDocumentUploads
        onPassportChange={setPassportFile}
        onIncomeChange={setIncomeFile}
        onCorporateChange={setCorporateFile}
        fileError={fileError}
      />

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="direct-message">Additional Notes</Label>
        <Textarea
          id="direct-message"
          rows={3}
          placeholder="Tell us about your stay preferences, pets, or flexible move-in window..."
          {...register("message")}
        />
      </div>

      <DirectCaptchaSection
        onVerify={handleVerify}
        onExpire={handleExpire}
        error={captchaError}
      />

      <Button
        type="submit"
        variant="brand"
        size="xl"
        disabled={mutation.isPending}
        className="w-full sm:w-fit"
      >
        {mutation.isPending
          ? "Submitting Direct Application..."
          : "Submit Direct Application"}
        <ArrowRight aria-hidden />
      </Button>
    </form>
  );
}

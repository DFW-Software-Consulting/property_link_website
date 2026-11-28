"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ArrowDown, Calculator, CheckCircle2, Sparkles } from "lucide-react";
import type {
  PublicLeasingBuildingOption,
  PublicLeasingQuote,
} from "@/lib/cms/types";
import { DIRECT_LEASING_LAYOUTS } from "@/lib/schemas/direct-leasing";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

function formatUsd(amount: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(amount);
}

function defaultMoveInDate(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 14);
  return date.toISOString().slice(0, 10);
}

function defaultMoveOutDate(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + 104);
  return date.toISOString().slice(0, 10);
}

export type QuotePrefillSelection = {
  buildingSlug: string;
  layout: (typeof DIRECT_LEASING_LAYOUTS)[number];
  moveInDate: string;
  moveOutDate: string;
  occupants: number;
  quote: PublicLeasingQuote;
};

async function fetchDirectQuote(payload: {
  buildingSlug?: string;
  layout: string;
  moveInDate: string;
  moveOutDate: string;
  occupants: number;
}): Promise<PublicLeasingQuote> {
  const res = await fetch("/api/leasing/quote", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const json = (await res.json().catch(() => null)) as {
    quote?: PublicLeasingQuote;
    error?: string;
  } | null;
  if (!res.ok || !json?.quote) {
    throw new Error(json?.error ?? "Unable to calculate direct quote");
  }
  return json.quote;
}

function QuoteResultPanel({
  quote,
  error,
  onLockIn,
}: {
  quote: PublicLeasingQuote | undefined;
  error: Error | null;
  onLockIn?: (quote: PublicLeasingQuote) => void;
}) {
  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {error.message || "Please select a stay of at least 30 days."}
      </p>
    );
  }
  if (!quote) {
    return (
      <p className="text-sm text-muted-foreground">
        Calculating your direct quote...
      </p>
    );
  }

  return (
    <>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Badge>
            {quote.stayTier === "lease_12_month"
              ? "12-Month Direct Lease"
              : "30+ Day Furnished Stay"}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {quote.stayDays} days ({quote.durationMonths} mo)
          </span>
        </div>

        <div>
          <p className="text-xs text-muted-foreground">Direct Monthly Rate</p>
          <p className="font-heading text-3xl font-bold text-foreground">
            {formatUsd(quote.quotedMonthlyRate)}{" "}
            <span className="text-base font-normal text-muted-foreground">
              / mo
            </span>
          </p>
        </div>

        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-sm">
          <p className="flex items-center gap-1.5 font-semibold text-emerald-800 dark:text-emerald-300">
            <Sparkles className="size-4 shrink-0" aria-hidden />
            Save ~{formatUsd(quote.estimatedOtaSavings)} vs. Airbnb &amp; VRBO
            fees
          </p>
          <p className="mt-0.5 text-xs text-emerald-800/80 dark:text-emerald-300/80">
            ~{quote.otaFeePercent}% OTA markup eliminated (est.{" "}
            {formatUsd(quote.estimatedOtaTotal)} on platforms vs.{" "}
            {formatUsd(quote.quotedTotalDirect)} direct).
          </p>
        </div>

        <ul className="space-y-1 text-xs text-muted-foreground">
          <li className="flex items-center gap-1.5">
            <CheckCircle2
              className="size-3.5 text-emerald-600"
              aria-hidden
            />
            Estimated security deposit: {formatUsd(quote.securityDeposit)}
          </li>
          <li className="flex items-center gap-1.5">
            <CheckCircle2
              className="size-3.5 text-emerald-600"
              aria-hidden
            />
            Fast online ID + income review with move-in autopilot
          </li>
        </ul>
      </div>

      {onLockIn && (
        <Button
          type="button"
          variant="brand"
          size="lg"
          onClick={() => onLockIn(quote)}
        >
          Lock In This Quote &amp; Apply Below
          <ArrowDown aria-hidden className="size-4" />
        </Button>
      )}
    </>
  );
}

export function DirectQuoteCalculator({
  buildings,
  onLockInQuote,
}: {
  buildings: PublicLeasingBuildingOption[];
  onLockInQuote?: (selection: QuotePrefillSelection) => void;
}) {
  const [buildingSlug, setBuildingSlug] = useState<string>(
    buildings[0]?.slug ?? "any",
  );
  const [layout, setLayout] =
    useState<(typeof DIRECT_LEASING_LAYOUTS)[number]>("1 Bedroom");
  const [moveInDate, setMoveInDate] = useState(defaultMoveInDate);
  const [moveOutDate, setMoveOutDate] = useState(defaultMoveOutDate);
  const [occupants, setOccupants] = useState(1);

  const { mutate, data, error } = useMutation({
    mutationFn: fetchDirectQuote,
  });

  const payload = useMemo(
    () => ({
      buildingSlug: buildingSlug === "any" ? undefined : buildingSlug,
      layout,
      moveInDate,
      moveOutDate,
      occupants,
    }),
    [buildingSlug, layout, moveInDate, moveOutDate, occupants],
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      mutate(payload);
    }, 250);
    return () => clearTimeout(timer);
  }, [mutate, payload]);

  return (
    <Card className="border-brand-strong/20 bg-card shadow-sm">
      <CardHeader className="border-b">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Calculator className="size-5 text-brand-strong" aria-hidden />
            <CardTitle className="text-xl">
              Instant Direct Lease Quote
            </CardTitle>
          </div>
          <Badge variant="secondary">30+ Day Minimum · Zero OTA Fees</Badge>
        </div>
        <CardDescription>
          Book directly with PropertyLink NYC and eliminate ~15% third-party
          Airbnb &amp; VRBO booking fees.
        </CardDescription>
      </CardHeader>

      <CardContent className="grid gap-6 pt-6 lg:grid-cols-[1.25fr_1fr]">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <Label htmlFor="quote-building">Building</Label>
            <Select
              value={buildingSlug}
              onValueChange={(value) => setBuildingSlug(value ?? "any")}
            >
              <SelectTrigger id="quote-building" className="w-full">
                <SelectValue placeholder="Choose a building" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any Manhattan Building</SelectItem>
                {buildings.map((b) => (
                  <SelectItem key={b.slug} value={b.slug}>
                    {b.name}
                    {b.neighborhood ? ` (${b.neighborhood})` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="quote-layout">Apartment Layout</Label>
            <Select
              value={layout}
              onValueChange={(value) => {
                if (value) {
                  setLayout(
                    value as (typeof DIRECT_LEASING_LAYOUTS)[number],
                  );
                }
              }}
            >
              <SelectTrigger id="quote-layout" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DIRECT_LEASING_LAYOUTS.map((item) => (
                  <SelectItem key={item} value={item}>
                    {item}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="quote-occupants">Occupants</Label>
            <Input
              id="quote-occupants"
              type="number"
              min={1}
              max={8}
              value={occupants}
              onChange={(e) =>
                setOccupants(
                  Math.min(8, Math.max(1, Number(e.target.value) || 1)),
                )
              }
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="quote-move-in">Desired Move-In Date</Label>
            <Input
              id="quote-move-in"
              type="date"
              value={moveInDate}
              onChange={(e) => setMoveInDate(e.target.value)}
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="quote-move-out">Desired Move-Out Date</Label>
            <Input
              id="quote-move-out"
              type="date"
              value={moveOutDate}
              onChange={(e) => setMoveOutDate(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-col justify-between gap-4 rounded-xl bg-secondary/40 p-5 ring-1 ring-foreground/10">
          <QuoteResultPanel
            quote={data}
            error={error instanceof Error ? error : null}
            onLockIn={
              onLockInQuote
                ? (q) =>
                    onLockInQuote({
                      buildingSlug: buildingSlug === "any" ? "" : buildingSlug,
                      layout,
                      moveInDate,
                      moveOutDate,
                      occupants,
                      quote: q,
                    })
                : undefined
            }
          />
        </div>
      </CardContent>
    </Card>
  );
}

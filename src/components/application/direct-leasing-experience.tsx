"use client";

import { useState } from "react";
import type { PublicLeasingBuildingOption } from "@/lib/cms/types";
import { DirectLeasingApplicationForm } from "./direct-leasing-application-form";
import {
  DirectQuoteCalculator,
  type QuotePrefillSelection,
} from "./direct-quote-calculator";

export function DirectLeasingExperience({
  buildings,
}: {
  buildings: PublicLeasingBuildingOption[];
}) {
  const [lockedQuote, setLockedQuote] = useState<QuotePrefillSelection | null>(
    null,
  );

  return (
    <div className="flex flex-col gap-10">
      <DirectQuoteCalculator
        buildings={buildings}
        onLockInQuote={(selection) => {
          setLockedQuote(selection);
          document
            .getElementById("direct-leasing-form")
            ?.scrollIntoView({ behavior: "smooth" });
        }}
      />
      <DirectLeasingApplicationForm
        buildings={buildings}
        prefill={lockedQuote}
      />
    </div>
  );
}

import type { Metadata } from "next";
import { DirectLeasingExperience } from "@/components/application/direct-leasing-experience";
import { Container } from "@/components/layout/container";
import { Section } from "@/components/sections/section";
import { SectionHeading } from "@/components/sections/section-heading";
import { getPublicLeasingStatus } from "@/lib/cms/client";
import ApplicationPage from "../residents/application/page";

export const revalidate = 30;

export const metadata: Metadata = {
  title: "Apply Direct | Zero-Commission Leasing",
  description:
    "Calculate your direct monthly rate, eliminate ~15% OTA booking fees, and apply online for 30+ day furnished stays or 12-month leases in Manhattan.",
};

export default async function ApplyPage() {
  const leasingStatus = await getPublicLeasingStatus();

  if (!leasingStatus.enabled) {
    return <ApplicationPage />;
  }

  return (
    <>
      <Section tone="muted" spacing="sm">
        <Container className="flex max-w-4xl flex-col gap-5 py-8">
          <SectionHeading
            as="h1"
            eyebrow="Zero-Commission Direct Leasing"
            title="Apply direct and eliminate ~15% OTA fees"
            description="Lock in your direct Manhattan rate for 30+ day furnished stays or 12-month leases, upload verification documents once, and move in faster."
          />
        </Container>
      </Section>

      <Section>
        <Container className="max-w-5xl">
          <DirectLeasingExperience buildings={leasingStatus.buildings} />
        </Container>
      </Section>
    </>
  );
}

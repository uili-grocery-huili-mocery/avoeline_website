import { notFound } from "next/navigation";
import { sponsorReportByToken } from "@/src/features/organizations/server";
import { deliveredBenefits, sponsorReportRows } from "@/src/lib/sponsorReport.logic";
import { Card, CardBody } from "@/src/shared_components/ui/Card";
import { BrandMark } from "@/src/shared_components/ui/BrandMark";
import { Heading } from "@/src/shared_components/ui/Text";
import { buttonClass } from "@/src/lib/ui";
import { rateLimit } from "@/src/lib/rateLimit";

export const metadata = {
  title: "Sponsor report — Avoeline",
  robots: { index: false, follow: false },
};
export const dynamic = "force-dynamic";

/** F5: a sponsor's private report. Counts only — no attendee names, emails or phones. */
export default async function SponsorReportPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  if (!rateLimit(`sponsor-report:${token.slice(0, 12)}`, 30, 60).ok) notFound();
  const report = await sponsorReportByToken(token);
  if (!report) notFound();
  const rows = sponsorReportRows(report);
  const benefits = deliveredBenefits(report);
  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
      <div className="mb-6 flex items-center gap-2">
        <BrandMark className="h-6 w-auto" />
        <span className="text-xs font-medium text-ink-soft">Sponsor report</span>
      </div>
      <Card tone="raised">
        <CardBody className="space-y-6">
          <div>
            <p className="text-sm text-ink-soft">
              For {report.sponsorName}
              {report.sponsorTier ? ` · ${report.sponsorTier}` : ""}
            </p>
            <Heading level={1} size="xl">
              {report.eventTitle}
            </Heading>
            <p className="mt-1 text-sm text-ink-soft">
              {[report.eventDates, report.venue].filter(Boolean).join(" · ")}
            </p>
          </div>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {rows.map((r) => (
              <div key={r.label} className="rounded-lg border border-line p-3">
                <dt className="text-xs text-ink-soft">{r.label}</dt>
                <dd className="mt-1 text-2xl font-semibold tabular-nums text-ink">{r.value}</dd>
              </div>
            ))}
          </dl>
          {benefits.length ? (
            <div>
              <Heading level={2} size="base">
                Benefits delivered
              </Heading>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink">
                {benefits.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {report.photos.length ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {report.photos.map((src) => (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={src}
                  src={src}
                  alt=""
                  className="aspect-[4/3] w-full rounded-lg object-cover"
                />
              ))}
            </div>
          ) : null}
          <p className="text-xs text-ink-soft">
            Only numbers that were recorded are shown. No attendee names or contact details are
            included.
          </p>
          <a href={`/sponsor-report/${token}/pdf`} className={buttonClass("primary", "sm")}>
            Download PDF
          </a>
        </CardBody>
      </Card>
    </main>
  );
}

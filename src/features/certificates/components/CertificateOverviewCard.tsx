import { Award } from "lucide-react";
import { EventService } from "@/src/services/event.service";
import type { OverviewCardProps } from "@/src/lib/moduleShell";
import { DetailCard, InfoRow } from "@/src/shared_components/ui/DetailCard";

/** Overview card (manifest key "certificates.config"). Hidden when the event has no certificate setup. */
export async function CertificateOverviewCard({ eventId }: OverviewCardProps) {
  const event = await EventService.getEventByID(eventId);
  const config = event?.certificateConfig;
  if (!config) return null;
  return (
    <DetailCard icon={<Award size={16} />} title="Certificate">
      <div className="space-y-5">
        <InfoRow label="Issue certificates" value={config.issueCertificates ? "Yes" : "No"} />
        <InfoRow label="Type" value={config.certificateType} />
        <InfoRow label="Template ID" value={config.templateId} />
      </div>
    </DetailCard>
  );
}

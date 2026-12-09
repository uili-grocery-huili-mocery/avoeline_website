import type { PublicEventDto } from "@/src/features/events/types";
import { Heading } from "@/src/shared_components/ui/Text";
import { Card } from "@/src/shared_components/ui/Card";

export function PublicOrganizerCard({ dto }: { dto: PublicEventDto }) {
  const { name, logoUrl } = dto.organizerChip;
  return (
    <Card as="section" radius="2xl" className="p-5">
      <Heading level={2} size="lg">
        Organizer
      </Heading>
      <div className="mt-3 flex items-center gap-3">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt="" className="h-12 w-12 rounded-full object-cover" />
        ) : (
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-muted font-display text-lg text-ink">
            {name.slice(0, 1).toUpperCase()}
          </span>
        )}
        <p className="text-base font-medium text-ink">{name}</p>
      </div>
    </Card>
  );
}

import "server-only";

import type { ReactNode } from "react";
import { CertificateOverviewCard } from "@/src/features/certificates/server";
import { SpeakersOverviewCard } from "@/src/features/event_speakers/server";
import { HackathonOverviewCard } from "@/src/features/hackathon/server";
import { RecentRegistrationsCard } from "@/src/features/registration/server";
import type { OverviewCardProps } from "@/src/lib/moduleShell";
import type { OverviewCardSpec } from "@/src/lib/moduleManifest";
import type { OverviewCardKey } from "./moduleRegistry.generated";

/**
 * Phase B: manifest card key → the module's card component. The app shell is the only
 * place modules sit side by side; typed against OverviewCardKey, so a card declared in a
 * manifest without a component here fails typecheck.
 */
const OVERVIEW_CARDS: Record<
  OverviewCardKey,
  (props: OverviewCardProps) => ReactNode | Promise<ReactNode>
> = {
  "certificates.config": CertificateOverviewCard,
  "event_speakers.list": SpeakersOverviewCard,
  "hackathon.module": HackathonOverviewCard,
  "registration.recent": RecentRegistrationsCard,
};

export function OverviewCards({
  cards,
  eventId,
  organizerId,
}: {
  cards: OverviewCardSpec[];
  eventId: string;
  organizerId: string;
}) {
  return (
    <>
      {cards.map((c) => {
        const Card = OVERVIEW_CARDS[c.key as OverviewCardKey];
        return Card ? <Card key={c.key} eventId={eventId} organizerId={organizerId} /> : null;
      })}
    </>
  );
}

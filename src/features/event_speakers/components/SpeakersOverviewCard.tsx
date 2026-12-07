import { Users } from "lucide-react";
import { EventService } from "@/src/services/event.service";
import type { OverviewCardProps } from "@/src/lib/moduleShell";
import { DetailCard } from "@/src/shared_components/ui/DetailCard";

/** Overview card (manifest key "event_speakers.list"). Hidden when there are no speakers. */
export async function SpeakersOverviewCard({ eventId }: OverviewCardProps) {
  // getEventByID is cache()d per request and already joins event_speakers.
  const event = await EventService.getEventByID(eventId);
  const speakers = event?.speakers ?? [];
  if (!speakers.length) return null;
  return (
    <DetailCard icon={<Users size={16} />} title="Speakers">
      <ul className="space-y-3">
        {speakers.map((speaker) => (
          <li key={speaker.speakerId} className="flex items-center gap-3">
            {speaker.profileImage ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={speaker.profileImage}
                alt=""
                loading="lazy"
                decoding="async"
                className="size-8 rounded-full object-cover"
              />
            ) : (
              <span className="flex size-8 items-center justify-center rounded-full bg-muted text-xs text-ink-soft">
                {speaker.name.charAt(0)}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-ink">{speaker.name}</p>
              <p className="truncate text-xs text-ink-soft">{speaker.designation}</p>
            </div>
          </li>
        ))}
      </ul>
    </DetailCard>
  );
}

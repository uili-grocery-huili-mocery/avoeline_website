import { Card, CardContent } from "@/src/shared_components/ui/Card";
import { Badge } from "@/src/shared_components/ui/Badge";
import { Button } from "@/src/shared_components/ui/Button";
import { MODULE_LABELS, type ModuleKey } from "../moduleKeys";
import { Heading } from "@/src/shared_components/ui/Text";

export function LockedModulePanel({
  moduleKey,
  title,
  description,
  ctaLabel,
  ctaHref = "/organizer",
}: {
  moduleKey: ModuleKey;
  title?: string;
  description?: string;
  ctaLabel?: string;
  ctaHref?: string;
}) {
  const name = MODULE_LABELS[moduleKey] ?? moduleKey;
  return (
    <Card>
      <CardContent className="space-y-4 p-8">
        <Badge>{name}</Badge>
        <Heading level={2} size="2xl">
          {title ?? `Activate ${name}`}
        </Heading>
        <p className="max-w-lg text-sm text-ink-soft">
          {description ??
            "This module is included on a paid plan, or can be unlocked for your account from the plan / module selection screen. Your existing events and data stay intact until then."}
        </p>
        <Button href={ctaHref} variant="primary">
          {ctaLabel ?? "Back to dashboard"}
        </Button>
      </CardContent>
    </Card>
  );
}

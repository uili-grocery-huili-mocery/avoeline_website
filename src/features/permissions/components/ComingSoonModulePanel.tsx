import { Card, CardContent } from "@/src/shared_components/ui/Card";
import { Badge } from "@/src/shared_components/ui/Badge";
import { Button } from "@/src/shared_components/ui/Button";
import { Heading, Muted } from "@/src/shared_components/ui/Text";
import { MODULE_LABELS, type ModuleKey } from "../moduleKeys";

/**
 * Phase E: shown on the page of a module that is not built yet (COMING_SOON_MODULE_KEYS),
 * whatever the plan says — no placeholder screens that look like a working feature.
 */
export function ComingSoonModulePanel({
  moduleKey,
  backHref = "/organizer",
}: {
  moduleKey: ModuleKey;
  backHref?: string;
}) {
  const name = MODULE_LABELS[moduleKey] ?? moduleKey;
  return (
    <Card>
      <CardContent className="space-y-4 p-8">
        <Badge variant="outline">Coming soon</Badge>
        <Heading level={2} size="2xl">
          {name} is coming soon
        </Heading>
        <Muted className="max-w-lg">
          We are still building this module. It is not available to use yet, and nothing is charged
          for it. We will let you know when it launches.
        </Muted>
        <Button href={backHref} variant="secondary">
          Back to dashboard
        </Button>
      </CardContent>
    </Card>
  );
}

import Link from "next/link";

/**
 * S9 · Shown on a module's pages while it has lapsed (read-only window, see
 * getModuleAccessLevel): data stays visible, every change is refused server-side.
 */
export function ReadOnlyModuleBanner({
  moduleName,
  modulesHref,
  what,
}: {
  moduleName: string;
  modulesHref: string;
  /** What stays visible, e.g. "issued certificates and downloads". */
  what: string;
}) {
  return (
    <p
      role="status"
      className="mb-4 rounded-lg border border-warning-line bg-warning-soft px-4 py-3 text-sm text-warning"
    >
      The {moduleName} module has lapsed, so this is read-only: you can still see {what}, but
      changes are blocked.{" "}
      <Link href={modulesHref} className="font-semibold underline">
        Renew it
      </Link>{" "}
      to make changes again.
    </p>
  );
}

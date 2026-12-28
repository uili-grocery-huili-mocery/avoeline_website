import { buildLlmsTxt, getSiteOrigin } from "@/src/features/website";
import { getModuleComparison, getPublishedPage } from "@/src/features/website/server";

// Rendered per request: a build-time copy would be empty, because the deploy build has no
// database. The plan and module rows are cached (SITE_PLANS tag), so this stays cheap.
export const dynamic = "force-dynamic";

/** /llms.txt — plans and modules from the database, never typed by hand (doc 30 §9.3). */
export async function GET() {
  const [comparison, home] = await Promise.all([getModuleComparison(), getPublishedPage("home")]);
  const seo = (home?.seo ?? {}) as { description?: unknown };
  const body = buildLlmsTxt({
    origin: getSiteOrigin(),
    description: typeof seo.description === "string" ? seo.description : "",
    plans: comparison.plans.filter((p) => p.audience !== "vendor"),
    modules: comparison.modules
      .filter((m) => m.audience === "organizer")
      .map((m) => ({ label: m.label, tagline: m.tagline, comingSoon: m.comingSoon })),
    pages: [
      { title: "Plans and prices", path: "/plans" },
      { title: "Features", path: "/features" },
      { title: "Events", path: "/events" },
      { title: "Support", path: "/support" },
    ],
  });
  return new Response(body, {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}

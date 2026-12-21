import { EventWizardLayout } from "@/src/features/events/ui";
import { EventService } from "@/src/services/event.service";
import { EventFormData } from "@/src/services/models/event.model";
import { CategoryEngineService } from "@/src/features/taxonomy/server";
import { listTaxonomy } from "@/src/features/taxonomy/server";
import { selectable } from "@/src/features/taxonomy";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { redirect, RedirectType } from "next/navigation";
import { AuthService } from "@/src/features/auth/server";
import { hasModuleAccess, hasModuleAccessMany } from "@/src/features/permissions/server";
import { listEventTypeOptions, moduleNames } from "@/src/features/modules/server";
import { isModuleKey } from "@/src/features/permissions";
import type { ModuleGuide } from "@/src/features/modules";

export const metadata = { title: "Create event" };

export const dynamic = "force-dynamic";

export default async function EventWiz({
  params,
  searchParams,
}: {
  params: Promise<{ organizer_id: string }>;
  searchParams?: Promise<{ hackathon?: string }>;
}) {
  const resolvedParams = await params;
  const organizer_id = resolvedParams.organizer_id;
  const sp = searchParams ? await searchParams : {};
  const user = await AuthService.getCurrentUser().catch(() => null);
  const canHackathon = user ? await hasModuleAccess(user.userId, "hackathon_ops") : false;
  const initialIsHackathon = sp.hackathon === "1" && canHackathon;

  // P5: recommended modules per event type, marked on/off for this organizer.
  const [eventTypes, names] = await Promise.all([listEventTypeOptions(), moduleNames()]);
  const recKeys = [...new Set(eventTypes.flatMap((t) => t.recommended))].filter(isModuleKey);
  const access = user && recKeys.length ? await hasModuleAccessMany(user.userId, recKeys) : {};
  const moduleGuide: ModuleGuide = {
    types: eventTypes,
    access,
    names,
    modulesHref: `/organizer/${organizer_id}/modules`,
  };

  // Fetch active categories, formats, fieldsets, and taxonomy
  const [superCategories, eventFormats, fieldSets, taxonomy] = await Promise.all([
    CategoryEngineService.getActiveSuperCategories(),
    CategoryEngineService.getActiveEventFormats(),
    CategoryEngineService.getAllFieldSets(),
    listTaxonomy(),
  ]);

  const entries = [...selectable(taxonomy, "super"), ...selectable(taxonomy, "format")];

  const handle_submission = async (formData: EventFormData) => {
    "use server";
    try {
      const new_id = await EventService.create_event(formData, organizer_id);

      // ONLY triggers if create_event succeeded
      // Replace, so Back from the success page does not reopen an empty create form.
      redirect(`/organizer/${organizer_id}/events/${new_id}/pub-succ`, RedirectType.replace);
    } catch (error) {
      // Re-throw Next.js internal redirect error so navigation works on success
      if (isRedirectError(error)) {
        throw error;
      }

      console.error("Event creation failed:", error);

      // Returning this keeps the user on the current page and sends back the error
      return {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : typeof error === "object" && error && "message" in error
              ? String((error as { message: unknown }).message)
              : "Failed to create event. Please try again.",
      };
    }
  };

  return (
    <EventWizardLayout
      handle_submission={handle_submission}
      entries={entries}
      superCategories={superCategories}
      eventFormats={eventFormats}
      fieldSets={fieldSets}
      initialIsHackathon={initialIsHackathon}
      canHackathon={canHackathon}
      moduleGuide={moduleGuide}
    />
  );
}

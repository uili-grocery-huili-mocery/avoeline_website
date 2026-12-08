import { ConfirmSubmit } from "@/src/shared_components/ui/ConfirmDialog";
import { EventVendorService, patchVendorProfile } from "@/src/features/event_vendors/server";
import { AuthService } from "@/src/features/auth/server";
import { Service, VendorData } from "@/src/services/models/vendor.model";
import Link from "next/link";
import { notFound } from "next/navigation";
import { revalidatePath } from "next/cache";
import { formatCurrency } from "@/src/lib/money";
import PageHeader from "@/src/shared_components/ui/PageHeader";
import { StorageUsageBanner } from "@/src/features/files/server";
import { EmptyState } from "@/src/shared_components/ui/EmptyState";
import { MetricTile } from "@/src/shared_components/ui/MetricTile";
import { FilterTabs } from "@/src/shared_components/ui/FilterTabs";
import { buttonClass } from "@/src/lib/ui";
import { SearchField } from "@/src/shared_components/ui/SearchField";
import { matchesQuery, normalizeQuery } from "@/src/lib/search";
import { ImageOff, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { Heading } from "@/src/shared_components/ui/Text";
import { PageShell } from "@/src/shared_components/ui/PageShell";
import { Card } from "@/src/shared_components/ui/Card";

export const metadata = { title: "Services" };

// --- Helper Functions ---
const getCategoryLabel = (category: string) => {
  const labels: Record<string, string> = {
    catering: "Catering",
    event_management: "Event Management",
    venues: "Venues",
    photography: "Photography",
    decor: "Decoration",
    music: "Music",
    av_equipment: "AV Equipment",
  };
  // Trimmed: categories written before the add-service trim fix can carry a
  // trailing newline ("Catering\r\n"), which misses every lookup below.
  return labels[category?.trim().toLowerCase()] || category?.trim();
};

const sameCategory = (a?: string, b?: string) =>
  (a || "").trim().toLowerCase() === (b || "").trim().toLowerCase();

export default async function VendorServicesPage({
  params,
  searchParams,
}: {
  params: Promise<{ vendor_id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { vendor_id } = await params;
  const awaitedSearchParams = await searchParams;

  // Get filter from URL
  const filter = (awaitedSearchParams?.filter as string) || "all";
  const query = normalizeQuery(awaitedSearchParams?.q);

  // Fetch vendor data
  const vendor = await EventVendorService.getVendorById(vendor_id);
  if (!vendor) {
    notFound();
  }

  const services = vendor?.services || [];
  const serviceCategories = vendor?.serviceCategories || [];

  const matches = (s: Service) =>
    matchesQuery(query, [s.name, s.description, s.category, s.inclusions, s.price]);

  // Build category tabs from vendor's serviceCategories. Counts are over the
  // search results, so a tab never claims more than the list can show.
  const categoryTabs = [
    { id: "all", label: "All services", count: services.filter(matches).length },
    ...serviceCategories.map((cat: string) => ({
      // Trimmed so the tab's href/filter value matches a trimmed service
      // category — legacy values carry a trailing newline.
      id: cat.trim().toLowerCase(),
      label: getCategoryLabel(cat),
      count: services.filter(
        (s: Service) => matches(s) && sameCategory(s.category, cat.trim().toLowerCase()),
      ).length,
    })),
  ];

  // Filter services by category. The "status" that used to be attached here was
  // `index < 2 ? active : inactive` — a badge computed from list position, not
  // from anything stored — and nothing rendered it anyway.
  const displayServices = services.filter(
    (s: Service) => matches(s) && (filter === "all" || sameCategory(s.category, filter)),
  );

  return (
    <PageShell>
      <div className="mx-auto max-w-6xl">
        <PageHeader
          title="Services"
          description="Your catalogue is what organizers search. Prices and photos are what get you shortlisted."
          actions={
            <Link
              href={`/vendor/${vendor_id}/services/add-service`}
              className={buttonClass("primary", "lg")}
            >
              <Plus size={16} />
              Add service
            </Link>
          }
        />
        {/* S9: logo, cover, portfolio and service photos count against the vendor plan. */}
        <StorageUsageBanner organizerId={vendor_id} audience="vendor" full />

        {/* The whole vendor document is already in hand on this page and only
                    `services` was read off it. A catalogue screen with no sense of how
                    the catalogue is performing is the definition of bland. */}
        <Card
          as="section"
          radius="2xl"
          tone="raised"
          className="mb-8 grid grid-cols-2 sm:grid-cols-4"
        >
          <MetricTile
            size="md"
            label="Services"
            value={String(services.length)}
            sublabel={`${serviceCategories.length} categories`}
          />
          {/* vendor.stats had a Bookings tile here. Nothing writes that object,
                        so it read 0 for every vendor; this page does not load bookings, so
                        rather than an extra read it shows what it does know. */}
          <MetricTile
            size="md"
            label="Rating"
            value={
              (vendor?.ratings?.totalReviews ?? 0) > 0
                ? vendor.ratings.averageRating.toFixed(1)
                : "—"
            }
            sublabel={
              (vendor?.ratings?.totalReviews ?? 0) > 0
                ? `${vendor.ratings.totalReviews} review${vendor.ratings.totalReviews === 1 ? "" : "s"}`
                : "No reviews yet"
            }
          />
          <MetricTile
            size="md"
            label="Packages"
            value={String(vendor?.pricingPackages?.length ?? 0)}
            sublabel="Priced offerings"
          />
          <MetricTile
            size="md"
            label="With media"
            value={String(
              services.filter((s: Service) => s.images?.length || s.videos?.length).length,
            )}
            sublabel="Listings with a photo or video"
          />
        </Card>

        <div className="mb-4 flex justify-end">
          <SearchField
            action={`/vendor/${vendor_id}/services`}
            placeholder="Search services and inclusions"
            defaultValue={query}
            keep={{ filter: filter === "all" ? undefined : filter }}
          />
        </div>

        <FilterTabs
          tabs={categoryTabs.map((t) => ({
            label: t.label,
            value: t.id,
            count: t.count,
            href: `/vendor/${vendor_id}/services?filter=${t.id}${query ? `&q=${encodeURIComponent(query)}` : ""}`,
          }))}
          activeValue={filter}
          label="Filter by category"
        />

        {displayServices.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {displayServices.map((service: Service) => {
              const serviceVideo = service.videos?.[0];
              const serviceImage = service.images?.[0];

              return (
                <div
                  key={service.serviceId}
                  className="lift overflow-hidden rounded-2xl border border-line bg-paper shadow-xs"
                >
                  {/* Image/Video Header */}
                  <div className="relative h-48 overflow-hidden bg-muted">
                    {serviceVideo ? (
                      <video
                        src={serviceVideo}
                        muted
                        loop
                        playsInline
                        className="h-full w-full object-cover"
                      />
                    ) : serviceImage ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={serviceImage}
                        alt={service.name}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-ink-faint">
                        {/* gray-400 = 2.5:1: decoration inside an aria-hidden
                                                    placeholder, never the only carrier of meaning. */}
                        <ImageOff size={28} aria-hidden="true" />
                      </div>
                    )}

                    {/* Edit/Delete Actions */}
                    <div className="absolute bottom-3 right-3 flex gap-2">
                      <Link
                        href={`/vendor/${vendor_id}/services/${service.serviceId}/edit`}
                        aria-label={`Edit ${service.name}`}
                        className={buttonClass("secondary", "sm", "px-2")}
                      >
                        <Pencil size={14} aria-hidden="true" />
                      </Link>
                      <form action={deleteServiceAction} className="inline">
                        <input type="hidden" name="serviceId" value={service.serviceId} />
                        <input type="hidden" name="vendorId" value={vendor_id} />
                        <ConfirmSubmit
                          title="Delete this service?"
                          description={`"${service.name}" will be permanently removed from your profile. Organizers browsing the marketplace will no longer see it. This cannot be undone.`}
                          confirmLabel="Delete service"
                          className={buttonClass("destructive", "sm", "px-2")}
                        >
                          <span className="sr-only">Delete {service.name}</span>
                          <Trash2 size={14} aria-hidden="true" />
                        </ConfirmSubmit>
                      </form>
                    </div>
                  </div>

                  {/* Card Content */}
                  <div className="p-5">
                    <p className="text-2xs font-medium uppercase text-ink-soft">
                      {getCategoryLabel(service.category || "general")}
                    </p>

                    <Heading level={2} size="lg" className="mt-2">
                      {service.name}
                    </Heading>

                    <p className="mt-2 line-clamp-2 text-sm text-ink-soft">
                      {service.description || "No description yet."}
                    </p>

                    {/* inclusions is stored on every service and was
                                            rendered on no screen in the product — it is
                                            the part an organizer actually compares. */}
                    {service.inclusions?.length ? (
                      <ul className="mt-3 flex flex-wrap gap-1.5">
                        {service.inclusions.slice(0, 3).map((inc: string) => (
                          <li
                            key={inc}
                            className="rounded-full border border-line bg-muted px-2 py-0.5 text-2xs text-ink-soft"
                          >
                            {inc}
                          </li>
                        ))}
                        {service.inclusions.length > 3 ? (
                          <li className="px-1 py-0.5 text-2xs text-ink-faint">
                            +{service.inclusions.length - 3} more
                          </li>
                        ) : null}
                      </ul>
                    ) : null}

                    <p className="mt-4 flex items-center justify-between gap-3 border-t border-line pt-3 text-sm text-ink-soft">
                      <span>
                        <span className="font-medium text-ink tabular-nums">
                          {formatCurrency(service.price)}
                        </span>
                        <span className="tabular-nums">
                          {" "}
                          / {service.minOrder ? `min ${service.minOrder}` : "unit"}
                        </span>
                      </span>
                      {(service.images?.length ?? 0) + (service.videos?.length ?? 0) > 0 ? (
                        <span className="shrink-0 text-2xs text-ink-faint tabular-nums">
                          {(service.images?.length ?? 0) + (service.videos?.length ?? 0)} media
                        </span>
                      ) : null}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<Package size={26} />}
            title={
              query
                ? `Nothing matches \u201c${query}\u201d`
                : filter === "all"
                  ? "No services yet"
                  : "Nothing in this category"
            }
            description={
              filter === "all"
                ? "Organizers can't request a quote for a service you haven't listed. Add your first one to start receiving requests."
                : "Try another category, or add a service under this one."
            }
            action={
              <Link
                href={`/vendor/${vendor_id}/services/add-service`}
                className={buttonClass("primary")}
              >
                <Plus size={16} />
                Add service
              </Link>
            }
          />
        )}
      </div>
    </PageShell>
  );
}

// Server Actions
async function deleteServiceAction(formData: FormData) {
  "use server";
  const serviceId = formData.get("serviceId") as string;
  const vendorId = formData.get("vendorId") as string;

  // A Server Action is a public endpoint, so the layout guard is not enough:
  // without this, any signed-in user could POST another vendor's id and delete
  // their catalogue.
  const u = await AuthService.getCurrentUser();
  if (!u || u.userType !== "vendor" || u.roleId !== vendorId) return;

  const vendor: VendorData | null = await EventVendorService.getVendorById(vendorId);

  if (vendor) {
    const services = (vendor.services || []).filter((s) => s.serviceId !== serviceId);

    // Vendor profiles are keyed by auth uid (== vendor.userId). Services live in
    // extra.services — merge via patchVendorProfile so other extra fields stay.
    const docId = vendor.userId || vendorId;
    await patchVendorProfile(docId, {}, { services });
    revalidatePath(`/vendor/${vendorId}/services`);
  }
}

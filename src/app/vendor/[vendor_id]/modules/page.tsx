import { ModulesPage } from "@/src/features/modules/components/ModulesPage";

export const metadata = { title: "Modules — Avoeline" };

export default async function VendorModulesPage({
  params,
  searchParams,
}: {
  params: Promise<{ vendor_id: string }>;
  searchParams: Promise<{ e?: string; ok?: string; period?: string }>;
}) {
  const [{ vendor_id }, sp] = await Promise.all([params, searchParams]);
  return <ModulesPage audience="vendor" tenantId={vendor_id} searchParams={sp} />;
}

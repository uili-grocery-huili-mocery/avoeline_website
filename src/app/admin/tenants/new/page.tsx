import { redirect } from "next/navigation";

export const metadata = { title: "New tenant — Admin — Avoeline" };

export default function NewTenantPage() {
  redirect("/admin/tenants");
}

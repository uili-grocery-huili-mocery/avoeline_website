import { redirect } from "next/navigation";

export const metadata = { title: "Departments — Admin — Avoeline" };

export default function AdminDepartmentsIndexPage() {
  redirect("/admin/orgs");
}

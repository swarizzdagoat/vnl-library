import { redirect } from "next/navigation";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { AdminDashboard } from "@/components/admin/AdminDashboard";
import { TakshashilaSplash } from "@/components/ui/TakshashilaSplash";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    redirect("/admin/login");
  }

  const libraryName =
    process.env.NEXT_PUBLIC_LIBRARY_NAME || "VNL Vidyarthi Bhavan";
  const studentPortalUrl =
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  return (
    <>
      <TakshashilaSplash />
      <AdminDashboard
        libraryName={libraryName}
        studentPortalUrl={studentPortalUrl}
      />
    </>
  );
}
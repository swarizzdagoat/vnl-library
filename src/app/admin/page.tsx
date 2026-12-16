import { redirect } from "next/navigation";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { AdminDashboard } from "@/components/admin/AdminDashboard";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    redirect("/admin/login");
  }

  const libraryName =
    process.env.NEXT_PUBLIC_LIBRARY_NAME || "Hostel Central Library";
  const studentPortalUrl =
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  return (
    <AdminDashboard
      libraryName={libraryName}
      studentPortalUrl={studentPortalUrl}
    />
  );
}

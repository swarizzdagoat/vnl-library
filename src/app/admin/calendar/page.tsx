import { redirect } from "next/navigation";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { AdminCalendarView } from "@/components/admin/AdminCalendarView";

export const dynamic = "force-dynamic";

export default async function AdminCalendarPage() {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    redirect("/admin/login");
  }

  const libraryName =
    process.env.NEXT_PUBLIC_LIBRARY_NAME || "Hostel Central Library";

  return <AdminCalendarView libraryName={libraryName} />;
}

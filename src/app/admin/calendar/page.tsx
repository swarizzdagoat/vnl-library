import { redirect } from "next/navigation";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { AdminCalendarView } from "@/components/admin/AdminCalendarView";
import { StudentMonthlyLogCard } from "@/components/admin/StudentMonthlyLogCard";

export const dynamic = "force-dynamic";

export default async function AdminCalendarPage() {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    redirect("/admin/login");
  }

  const libraryName =
    process.env.NEXT_PUBLIC_LIBRARY_NAME || "VNL Library";

  return (
    <>
      <AdminCalendarView libraryName={libraryName} />
      <div className="pb-10">
        <StudentMonthlyLogCard />
      </div>
    </>
  );
}
import { redirect } from "next/navigation";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { AdminLogsView } from "@/components/admin/AdminLogsView";

export const dynamic = "force-dynamic";

export default async function AdminLogsPage() {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    redirect("/admin/login");
  }

  const libraryName = process.env.NEXT_PUBLIC_LIBRARY_NAME || "VNL Library";
  return <AdminLogsView libraryName={libraryName} />;
}
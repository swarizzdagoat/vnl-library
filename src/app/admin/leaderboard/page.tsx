import { redirect } from "next/navigation";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { AdminLeaderboardView } from "@/components/admin/AdminLeaderboardView";

export const dynamic = "force-dynamic";

export default async function AdminLeaderboardPage() {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    redirect("/admin/login");
  }

  const libraryName = process.env.NEXT_PUBLIC_LIBRARY_NAME || "VNL Library";
  return <AdminLeaderboardView libraryName={libraryName} />;
}
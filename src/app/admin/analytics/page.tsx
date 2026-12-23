import { redirect } from "next/navigation";
import { requireActiveAdmin } from "@/lib/admin-auth";
import { AdminAnalyticsView } from "@/components/admin/AdminAnalyticsView";

export const dynamic = "force-dynamic";

export default async function AdminAnalyticsPage() {
  const auth = await requireActiveAdmin();
  if (!auth.ok) {
    redirect("/admin/login");
  }

  const libraryName = process.env.NEXT_PUBLIC_LIBRARY_NAME || "VNL Library";
  return <AdminAnalyticsView libraryName={libraryName} />;
}
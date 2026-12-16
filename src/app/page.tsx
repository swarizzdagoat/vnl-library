import { StudentPortal } from "@/components/student/StudentPortal";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ seat?: string }>;
}) {
  const { seat } = await searchParams;
  const libraryName =
    process.env.NEXT_PUBLIC_LIBRARY_NAME || "Hostel Central Library";

  return (
    <StudentPortal libraryName={libraryName} initialSeatNumber={seat} />
  );
}

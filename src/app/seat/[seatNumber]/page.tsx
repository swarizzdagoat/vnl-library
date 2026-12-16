import { StudentPortal } from "@/components/student/StudentPortal";

export default async function SeatQrPage({
  params,
}: {
  params: Promise<{ seatNumber: string }>;
}) {
  const { seatNumber } = await params;
  const libraryName =
    process.env.NEXT_PUBLIC_LIBRARY_NAME || "Hostel Central Library";

  return (
    <StudentPortal
      libraryName={libraryName}
      initialSeatNumber={decodeURIComponent(seatNumber)}
    />
  );
}

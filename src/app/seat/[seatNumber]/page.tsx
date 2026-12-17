import { QrSeatGate } from "@/components/student/QrSeatGate";

export default async function SeatQrPage({
  params,
}: {
  params: Promise<{ seatNumber: string }>;
}) {
  const { seatNumber } = await params;
  const libraryName = process.env.NEXT_PUBLIC_LIBRARY_NAME || "VNL LIBRARY";

  return (
    <QrSeatGate
      libraryName={libraryName}
      seatNumber={decodeURIComponent(seatNumber)}
    />
  );
}

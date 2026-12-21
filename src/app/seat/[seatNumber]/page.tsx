import { QrSeatGate } from "@/components/student/QrSeatGate";
import { StudentAlertsBar } from "@/components/student/StudentAlertsBar";
import { TakshashilaSplash } from "@/components/ui/TakshashilaSplash";

export default async function SeatQrPage({
  params,
}: {
  params: Promise<{ seatNumber: string }>;
}) {
  const { seatNumber } = await params;
  const libraryName =
    process.env.NEXT_PUBLIC_LIBRARY_NAME || "VNL Vidyarthi Bhavan";

  return (
    <>
      <TakshashilaSplash />
      <StudentAlertsBar />
      <QrSeatGate
        libraryName={libraryName}
        seatNumber={decodeURIComponent(seatNumber)}
      />
      <p
        className="pointer-events-none fixed bottom-4 right-5 z-10 select-none text-xs italic tracking-wide text-slate-400/90"
        style={{ fontFamily: "Georgia, 'Times New Roman', serif" }}
      >
        -swarizz
      </p>
    </>
  );
}
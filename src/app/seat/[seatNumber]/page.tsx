import { QrSeatGate } from "@/components/student/QrSeatGate";
import { StudentAlertsBar } from "@/components/student/StudentAlertsBar";
import { StudentStudyTools } from "@/components/student/StudentStudyTools";
import { StudentAmbientShell } from "@/components/student/AmbientStudentTheme";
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
      <StudentAmbientShell libraryName={libraryName}>
        <StudentAlertsBar />
        <QrSeatGate
          libraryName={libraryName}
          seatNumber={decodeURIComponent(seatNumber)}
        />
        <StudentStudyTools />
      </StudentAmbientShell>
    </>
  );
}
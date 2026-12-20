import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  formatDateTimeIST,
  formatDurationCompact,
  formatTimeIST,
} from "@/lib/time";

export interface SeatHistoryLogPayload {
  libraryName: string;
  seatNumber: string;
  startDate: string;
  endDate: string;
  generatedAt: string;
  summary: {
    daysUsed: number;
    totalSessions: number;
    uniqueStudents: number;
    totalWorkingSeconds: number;
    totalBreakSeconds: number;
    overdueCount: number;
  };
  sessions: Array<{
    id: string;
    date: string;
    seatNumber: string;
    studentName: string;
    rollNumber: string;
    startedAt: string;
    endedAt: string | null;
    status: string;
    workingSeconds: number;
    breakSeconds: number;
    breakCount: number;
    hasOverdueBreak: boolean;
    endedBy: string;
  }>;
}

export function generateSeatHistoryPdf(data: SeatHistoryLogPayload): jsPDF {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("VNL Library — VN Lahoti Vidyarthi Bhavan", 14, 12);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Seat ${data.seatNumber} Usage Log  |  ${data.startDate} to ${data.endDate}`, 14, 19);
  doc.setFontSize(8);
  doc.text(`Generated: ${formatDateTimeIST(data.generatedAt)} IST`, 14, 24);

  let y = 36;
  doc.setTextColor(15, 23, 42);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(`Seat ${data.seatNumber} Summary`, 14, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    theme: "grid",
    headStyles: { fillColor: [30, 41, 59], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    head: [["Metric", "Value", "Metric", "Value"]],
    body: [
      ["Seat Number", data.seatNumber, "Days Used", String(data.summary.daysUsed)],
      ["Total Log-Ins", String(data.summary.totalSessions), "Unique Students", String(data.summary.uniqueStudents)],
      [
        "Total Study Time",
        formatDurationCompact(data.summary.totalWorkingSeconds),
        "Total Break Time",
        formatDurationCompact(data.summary.totalBreakSeconds),
      ],
      ["Period", `${data.startDate} to ${data.endDate}`, "Overdue Breaks", String(data.summary.overdueCount)],
    ],
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY ?? y + 36) + 10;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(`Log-In History (${data.sessions.length} entries)`, 14, y);
  y += 4;

  if (data.sessions.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text("No log-ins recorded for this seat in this date range.", 14, y + 6);
  } else {
    autoTable(doc, {
      startY: y,
      theme: "striped",
      headStyles: { fillColor: [15, 23, 42], fontSize: 7.5 },
      bodyStyles: { fontSize: 7 },
      head: [["Date", "Student", "Roll No.", "In", "Exit", "Study", "Break", "Status"]],
      body: data.sessions.map((s) => {
        const statusLabel =
          s.status === "WORKING"
            ? "Active (In)"
            : s.status === "ON_BREAK"
              ? "Active (Break)"
              : s.hasOverdueBreak
                ? "Overdue"
                : s.endedBy === "ADMIN"
                  ? "Admin Exit"
                  : s.endedBy === "SYSTEM"
                    ? "Auto-Exit"
                    : "Done";

        return [
          s.date,
          s.studentName,
          s.rollNumber,
          formatTimeIST(s.startedAt),
          s.endedAt ? formatTimeIST(s.endedAt) : "—",
          formatDurationCompact(s.workingSeconds),
          formatDurationCompact(s.breakSeconds),
          statusLabel,
        ];
      }),
    });
  }

  return doc;
}
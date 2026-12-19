import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  formatDateTimeIST,
  formatDurationCompact,
  formatTimeIST,
} from "@/lib/time";

export interface StudentMonthlyLogPayload {
  libraryName: string;
  month: string;
  generatedAt: string;
  student: {
    rollNumber: string;
    fullName: string;
    roomNumber: string | null;
    education: string | null;
    phone: string | null;
  };
  summary: {
    daysAttended: number;
    totalSessions: number;
    totalWorkingSeconds: number;
    totalBreakSeconds: number;
    overdueCount: number;
  };
  sessions: Array<{
    id: string;
    date: string;
    seatNumber: string;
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

export function generateStudentMonthlyPdf(data: StudentMonthlyLogPayload): jsPDF {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const [yNum, mNum] = data.month.split("-").map(Number);
  const monthLabel = new Date(yNum, mNum - 1, 1).toLocaleString("en-IN", {
    month: "long",
    year: "numeric",
  });

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("VNL Library — VN Lahoti Vidyarthi Bhavan", 14, 12);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Student Monthly Log  |  ${monthLabel}`, 14, 19);
  doc.setFontSize(8);
  doc.text(`Generated: ${formatDateTimeIST(data.generatedAt)} IST`, 14, 24);

  let y = 36;
  doc.setTextColor(15, 23, 42);

  // Student Profile & Monthly Summary Table
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Student Details & Monthly Summary", 14, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    theme: "grid",
    headStyles: { fillColor: [30, 41, 59], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    head: [["Field", "Value", "Metric", "Value"]],
    body: [
      ["Name", data.student.fullName, "Days Attended", String(data.summary.daysAttended)],
      ["Roll Number", data.student.rollNumber, "Total Sessions", String(data.summary.totalSessions)],
      [
        "Room No.",
        data.student.roomNumber || "-",
        "Total Study Time",
        formatDurationCompact(data.summary.totalWorkingSeconds),
      ],
      [
        "Education",
        data.student.education || "-",
        "Total Break Time",
        formatDurationCompact(data.summary.totalBreakSeconds),
      ],
      [
        "Phone",
        data.student.phone || "-",
        "Overdue Breaks",
        String(data.summary.overdueCount),
      ],
    ],
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY ?? y + 40) + 10;

  // Session Log Table
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text(`Session Log (${data.sessions.length} entries)`, 14, y);
  y += 4;

  if (data.sessions.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor(100, 116, 139);
    doc.text("No library sessions recorded for this student in this month.", 14, y + 6);
  } else {
    autoTable(doc, {
      startY: y,
      theme: "striped",
      headStyles: { fillColor: [15, 23, 42], fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      head: [["Date", "Seat", "In (IST)", "Exit (IST)", "Study", "Break", "Status"]],
      body: data.sessions.map((s) => {
        const statusLabel =
          s.status === "WORKING"
            ? "Active (In)"
            : s.status === "ON_BREAK"
              ? "Active (Break)"
              : s.hasOverdueBreak
                ? `${s.endedBy === "SYSTEM" ? "Auto-Exit" : "Done"} (Overdue)`
                : s.endedBy === "ADMIN"
                  ? "Admin Exit"
                  : s.endedBy === "SYSTEM"
                    ? "Auto-Exit"
                    : "Completed";

        return [
          s.date,
          s.seatNumber,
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
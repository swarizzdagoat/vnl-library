import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  formatDateTimeIST,
  formatDurationCompact,
  formatTimeIST,
} from "@/lib/time";
import type { DailyReportPayload } from "@/types/database";

/**
 * Generates a downloadable, multi-section PDF report for a given day's library activity.
 * Runs cleanly on client or server without external binaries.
 */
export function generateDailyReportPdf(report: DailyReportPayload): jsPDF {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 16;

  // Header Banner
  doc.setFillColor(15, 23, 42); // Slate 900
  doc.rect(0, 0, pageWidth, 28, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(report.libraryName, 14, 12);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Daily Library Activity Report  |  Date: ${report.date} (IST)`, 14, 19);
  doc.setFontSize(8);
  doc.text(`Generated: ${formatDateTimeIST(report.generatedAt)}`, 14, 24);

  y = 36;
  doc.setTextColor(15, 23, 42);

  // Section 1: Daily Summary Statistics
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("1. Daily Summary & Seat Utilization", 14, y);
  y += 4;

  const workingHours = (report.summary.totalWorkingSeconds / 3600).toFixed(2);
  const breakHours = (report.summary.totalBreakSeconds / 3600).toFixed(2);

  autoTable(doc, {
    startY: y,
    theme: "grid",
    headStyles: { fillColor: [30, 41, 59], fontSize: 9 },
    bodyStyles: { fontSize: 9 },
    head: [["Metric", "Value", "Metric", "Value"]],
    body: [
      [
        "Total Seats Configured",
        String(report.summary.totalSeats),
        "Total Student Sessions",
        String(report.summary.totalStudents),
      ],
      [
        "Total Working Hours",
        `${workingHours} hrs (${formatDurationCompact(report.summary.totalWorkingSeconds)})`,
        "Total Break Hours",
        `${breakHours} hrs (${formatDurationCompact(report.summary.totalBreakSeconds)})`,
      ],
      [
        "Seat Utilization (Unique Seats)",
        `${report.summary.seatUtilizationPercent}%`,
        "Overdue Break Incidents",
        String(report.summary.overdueBreakCount),
      ],
      [
        "Completed / Active Sessions",
        `${report.summary.completedSessionsCount} completed / ${report.summary.activeSessionsCount} active`,
        "Admin Terminated",
        String(report.summary.adminTerminatedCount),
      ],
    ],
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 10;

  // Section 2: Student-Wise Session Details
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("2. Student-Wise Session Details (IST)", 14, y);
  y += 4;

  if (report.sessions.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("No student sessions started on this date.", 14, y + 4);
    y += 12;
  } else {
    autoTable(doc, {
      startY: y,
      theme: "striped",
      headStyles: { fillColor: [30, 41, 59], fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      head: [
        [
          "Seat",
          "Student Name",
          "Start (IST)",
          "End (IST)",
          "Working",
          "Break",
          "Breaks",
          "Status",
        ],
      ],
      body: report.sessions.map((s) => [
        s.seat_number_snapshot,
        s.student_name_snapshot,
        formatTimeIST(s.started_at),
        s.ended_at ? formatTimeIST(s.ended_at) : "ACTIVE",
        formatDurationCompact(s.total_working_seconds),
        formatDurationCompact(s.total_break_seconds),
        `${s.break_count}${s.has_overdue_break ? " (OVERDUE)" : ""}`,
        s.status === "ADMIN_TERMINATED"
          ? "ADMIN ENDED"
          : s.status === "WORKING" || s.status === "ON_BREAK"
            ? `ACTIVE (${s.status})`
            : "COMPLETED",
      ]),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // Section 3: Individual Break Logs
  const allBreaks = report.sessions.flatMap((s) =>
    (s.breaks ?? []).map((b, idx) => ({
      seat: s.seat_number_snapshot,
      student: s.student_name_snapshot,
      index: idx + 1,
      ...b,
    }))
  );

  if (y > 245) {
    doc.addPage();
    y = 16;
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("3. Individual Break Logs (IST)", 14, y);
  y += 4;

  if (allBreaks.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("No breaks recorded on this date.", 14, y + 4);
    y += 12;
  } else {
    autoTable(doc, {
      startY: y,
      theme: "striped",
      headStyles: { fillColor: [30, 41, 59], fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      head: [["Seat", "Student", "Break #", "Started (IST)", "Ended (IST)", "Duration", "Limit Status"]],
      body: allBreaks.map((b) => [
        b.seat,
        b.student,
        String(b.index),
        formatTimeIST(b.started_at),
        b.ended_at ? formatTimeIST(b.ended_at) : "IN PROGRESS",
        b.duration_seconds != null
          ? formatDurationCompact(b.duration_seconds)
          : "Ongoing",
        b.is_overdue
          ? `OVERDUE (>45m at ${b.overdue_at ? formatTimeIST(b.overdue_at) : "—"})`
          : "Within 45m",
      ]),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // Section 4: Overdue Break Records
  const overdueBreaks = allBreaks.filter((b) => b.is_overdue);
  if (y > 245) {
    doc.addPage();
    y = 16;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("4. Overdue Break Incidents (> 45 Minutes)", 14, y);
  y += 4;

  if (overdueBreaks.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("No overdue break incidents recorded.", 14, y + 4);
    y += 12;
  } else {
    autoTable(doc, {
      startY: y,
      theme: "grid",
      headStyles: { fillColor: [185, 28, 28], fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      head: [["Seat", "Student", "Break Started", "45m Threshold Crossed", "Actual Return", "Total Duration"]],
      body: overdueBreaks.map((b) => [
        b.seat,
        b.student,
        formatTimeIST(b.started_at),
        b.overdue_at ? formatTimeIST(b.overdue_at) : "—",
        b.ended_at ? formatTimeIST(b.ended_at) : "Still Away",
        b.duration_seconds != null ? formatDurationCompact(b.duration_seconds) : "Ongoing",
      ]),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // Section 5: Carried-Over Sessions (Midnight Crossing)
  if (report.carriedOverSessions.length > 0) {
    if (y > 245) {
      doc.addPage();
      y = 16;
    }
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("5. Carried-Over Sessions (Started Prior Day, Active Past Midnight)", 14, y);
    y += 4;

    autoTable(doc, {
      startY: y,
      theme: "striped",
      headStyles: { fillColor: [71, 85, 105], fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      head: [["Seat", "Student", "Started (IST)", "Ended (IST)", "Working", "Status"]],
      body: report.carriedOverSessions.map((s) => [
        s.seat_number_snapshot,
        s.student_name_snapshot,
        formatDateTimeIST(s.started_at),
        s.ended_at ? formatDateTimeIST(s.ended_at) : "ACTIVE",
        formatDurationCompact(s.total_working_seconds),
        s.status,
      ]),
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    y = (doc as any).lastAutoTable.finalY + 10;
  }

  // Section 6: Administrator Interventions
  if (y > 245) {
    doc.addPage();
    y = 16;
  }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.text("6. Administrator Interventions & Audit Log", 14, y);
  y += 4;

  if (report.adminActions.length === 0) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("No administrator interventions recorded on this date.", 14, y + 4);
  } else {
    autoTable(doc, {
      startY: y,
      theme: "grid",
      headStyles: { fillColor: [30, 41, 59], fontSize: 8 },
      bodyStyles: { fontSize: 7.5 },
      head: [["Time (IST)", "Admin", "Action", "Seat", "Reason"]],
      body: report.adminActions.map((a) => [
        formatTimeIST(a.created_at),
        a.admin_email_snapshot,
        a.action_type,
        a.seat_number_snapshot || "—",
        a.reason,
      ]),
    });
  }

  // Footer with page numbers
  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${report.libraryName} • Report ${report.date} • Page ${i} of ${pageCount}`,
      14,
      doc.internal.pageSize.getHeight() - 8
    );
  }

  return doc;
}

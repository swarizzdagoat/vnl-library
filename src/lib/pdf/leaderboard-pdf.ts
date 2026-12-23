import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatDateTimeIST } from "@/lib/time";

export interface LeaderboardPdfRow {
  rank: number;
  fullName: string;
  rollNumber: string;
  phone?: string | null;
  daysAttended: number;
  totalWorkingSeconds: number;
  streakDays?: number;
  badges?: Array<{ label: string }>;
}

function formatHours(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}h ${m}m`;
}

export function exportLeaderboardPdf(params: {
  libraryName?: string;
  weekLabel: string;
  rows: LeaderboardPdfRow[];
}) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const title = params.libraryName || "VNL Library — VN Lahoti Vidyarthi Bhavan";

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(title, 14, 12);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Weekly Study Leaderboard  |  ${params.weekLabel}`, 14, 19);
  doc.setFontSize(8);
  doc.text(`Generated: ${formatDateTimeIST(new Date().toISOString())}`, 14, 24);

  autoTable(doc, {
    startY: 36,
    head: [["Rank", "Student", "Roll No", "Phone", "Days", "Streak", "Hours", "Badges"]],
    body: params.rows.map((r) => [
      `#${r.rank}`,
      r.fullName,
      r.rollNumber,
      r.phone || "-",
      String(r.daysAttended),
      r.streakDays ? `${r.streakDays}d` : "-",
      formatHours(r.totalWorkingSeconds),
      r.badges && r.badges.length > 0 ? r.badges.map((b) => b.label).join(", ") : "-",
    ]),
    styles: { fontSize: 8, cellPadding: 2.3 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { halign: "center", cellWidth: 11 },
      4: { halign: "center", cellWidth: 11 },
      5: { halign: "center", cellWidth: 13 },
      6: { halign: "right", cellWidth: 16 },
    },
  });

  const safeSlug = params.weekLabel.replace(/[^a-zA-Z0-9_-]+/g, "_");
  doc.save(`vnl-leaderboard-${safeSlug}.pdf`);
}
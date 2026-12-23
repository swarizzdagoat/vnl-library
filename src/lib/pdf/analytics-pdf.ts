import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { formatDateTimeIST } from "@/lib/time";

export interface AnalyticsPdfPayload {
  libraryName?: string;
  periodLabel: string;
  kpis: { label: string; value: string }[];
  daily?: { label: string; hours: number; sessions?: number }[];
  topSeats?: { seatNumber: string; hours: number; sessions: number }[];
}

export function exportAnalyticsPdf(payload: AnalyticsPdfPayload) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const title = payload.libraryName || "VNL Library — VN Lahoti Vidyarthi Bhavan";

  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 28, "F");

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(15);
  doc.text(title, 14, 12);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.text(`Occupancy Analytics Report  |  ${payload.periodLabel}`, 14, 19);
  doc.setFontSize(8);
  doc.text(`Generated: ${formatDateTimeIST(new Date().toISOString())}`, 14, 24);

  let y = 36;
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Summary Metrics", 14, y);
  autoTable(doc, {
    startY: y + 3,
    head: [["Metric", "Value"]],
    body: payload.kpis.map((k) => [k.label, k.value]),
    styles: { fontSize: 9, cellPadding: 2.8 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 30;

  if (payload.daily && payload.daily.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Daily Study Trend", 14, y + 9);
    autoTable(doc, {
      startY: y + 12,
      head: [["Date", "Total Study Hours", "Sessions"]],
      body: payload.daily.map((d) => [
        d.label,
        `${d.hours.toFixed(1)} hrs`,
        d.sessions !== undefined ? String(d.sessions) : "-",
      ]),
      styles: { fontSize: 8.5, cellPadding: 2.2 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    });
    y = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 30;
  }

  if (payload.topSeats && payload.topSeats.length > 0) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text("Top Busiest Desks", 14, y + 9);
    autoTable(doc, {
      startY: y + 12,
      head: [["Seat", "Total Hours", "Sessions"]],
      body: payload.topSeats.map((s) => [
        `Seat ${s.seatNumber}`,
        `${s.hours.toFixed(1)} hrs`,
        String(s.sessions),
      ]),
      styles: { fontSize: 8.5, cellPadding: 2.2 },
      headStyles: { fillColor: [30, 41, 59], textColor: 255 },
    });
  }

  const safeSlug = payload.periodLabel.replace(/[^a-zA-Z0-9_-]+/g, "_");
  doc.save(`vnl-analytics-${safeSlug}.pdf`);
}
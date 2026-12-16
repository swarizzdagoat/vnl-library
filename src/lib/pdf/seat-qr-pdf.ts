import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import type { SeatRecord } from "@/types/database";

/**
 * Generates a printable A4 PDF containing individual QR code stickers
 * for every configured seat (e.g., https://domain/seat/601).
 */
export async function generateAllSeatQrPdf(
  seats: SeatRecord[],
  baseUrl: string,
  libraryName: string
): Promise<jsPDF> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const cleanBase = baseUrl.replace(/\/+$/, "");

  const cols = 3;
  const rows = 4;
  const perPage = cols * rows;
  const cardW = 58;
  const cardH = 62;
  const marginX = 14;
  const marginY = 16;
  const gapX = 4;
  const gapY = 4;

  for (let i = 0; i < seats.length; i++) {
    if (i > 0 && i % perPage === 0) {
      doc.addPage();
    }

    const posInPage = i % perPage;
    const col = posInPage % cols;
    const row = Math.floor(posInPage / cols);
    const x = marginX + col * (cardW + gapX);
    const y = marginY + row * (cardH + gapY);

    const seat = seats[i];
    const seatUrl = `${cleanBase}/seat/${encodeURIComponent(seat.seat_number)}`;
    const qrDataUrl = await QRCode.toDataURL(seatUrl, {
      width: 300,
      margin: 1,
      color: { dark: "#0f172a", light: "#ffffff" },
    });

    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(x, y, cardW, cardH, 3, 3);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(`SEAT ${seat.seat_number}`, x + cardW / 2, y + 8, {
      align: "center",
    });

    doc.addImage(qrDataUrl, "PNG", x + 9, y + 11, 40, 40);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(libraryName, x + cardW / 2, y + 55, { align: "center" });
    doc.text("Scan to occupy with Roll No.", x + cardW / 2, y + 59, {
      align: "center",
    });
  }

  return doc;
}

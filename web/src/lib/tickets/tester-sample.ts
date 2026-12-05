// A beta tester's sample ticket (Dec 2026): one page per ticket for a real show of the catalogue,
// stamped CONTOH so Lummy's own check sends the listing to staff (forensics: void_marker) and no
// file can pass for a ticket at a venue, each page with its own random barcode so no two listings
// collide. Made in the browser by the Sell page's beta button (components/sell/TesterSampleButton)
// and by scripts/tester-tickets.ts for a whole kit; tickets:check reads one. The printed names are
// made up, never a tester's or the team's. No server code here.
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";

export type TesterShow = { id: string; title: string; dateISO: string; venue: string; city: string };
export type TesterTier = { id: string; name: string; faceValue: number };
export type TesterTicket = { show: TesterShow; tier: TesterTier; name: string; quantity: number };

// Made-up holders, none of them a tester, the team or the demo personas (Raka Pratama, Maya Kusuma).
export const TESTER_NAMES = [
  "Dimas Aryasatya", "Ayu Kirana Lestari", "Rizky Ramadhani", "Nabila Zahrani", "Fajar Nugroho Adi",
  "Salsabila Amelia", "Bagus Wicaksana", "Citra Anggraeni", "Yoga Prasetyo", "Intan Permatasari",
  "Rafi Hidayatullah", "Tiara Maharani", "Gilang Saputro", "Putri Anindya", "Arya Mahendra", "Laras Widyastuti",
] as const;

const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

/** "Sabtu, 23 Januari 2027 - 19:00 WIB", read from the show's own +07:00 time. */
export function testerShowDate(iso: string) {
  const [d, t] = iso.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
  return `${DAYS[weekday]}, ${day} ${MONTHS[m - 1]} ${y} - ${t.slice(0, 5)} WIB`;
}

/** Hex from the platform's random source, in the browser and in Node alike. */
export function randomHex(bytes: number) {
  const b = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** The barcode of one page: never the same twice, and saying it is a beta sample. */
export const testerPayload = (t: TesterTicket) => `LUMMY-BETA|${t.show.id}|${t.tier.id}|${randomHex(8)}`;

/**
 * The PDF, with `qrPng` drawing each page's barcode as a PNG: a canvas in the browser, zxing's
 * writer in the scripts.
 */
export async function testerTicketPdf(t: TesterTicket, qrPng: (payload: string) => Promise<Uint8Array>) {
  const doc = await PDFDocument.create({ updateMetadata: false });
  doc.setTitle(`${t.show.title} - tiket CONTOH beta Lummy`);
  doc.setProducer("Lummy beta sample tickets");
  doc.setCreator("Lummy beta sample tickets");
  doc.setCreationDate(new Date());
  doc.setModificationDate(new Date());
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const red = rgb(0.75, 0, 0);
  const grey = rgb(0.3, 0.3, 0.3);
  const booking = `LMB-${randomHex(3)}`;
  for (let n = 1; n <= t.quantity; n++) {
    const page = doc.addPage([420, 595]);
    page.drawText("CONTOH TIKET BETA LUMMY - BUKAN TIKET ASLI", { x: 36, y: 560, size: 11, font: bold, color: red });
    page.drawText("LUMMY BETA SAMPLE - NOT A REAL TICKET", { x: 36, y: 545, size: 11, font: bold, color: red });
    const title = t.show.title.toUpperCase();
    const cut = title.length > 44 ? title.lastIndexOf(" ", 44) : -1;
    const lines = cut > 0 ? [title.slice(0, cut), title.slice(cut + 1)] : [title];
    lines.forEach((line, i) => page.drawText(line, { x: 36, y: 515 - i * 16, size: 13, font: bold }));
    let y = 515 - lines.length * 16 - 2;
    const row = (text: string, size = 11) => {
      page.drawText(text, { x: 36, y, size, font });
      y -= size + 6;
    };
    row(testerShowDate(t.show.dateISO), 10);
    row(`${t.show.venue}, ${t.show.city}`, 10);
    y -= 6;
    row(`Nama: ${t.name}`);
    row(`Kategori: ${t.tier.name}`);
    row(`Harga: Rp${t.tier.faceValue.toLocaleString("id-ID")}`);
    row(`Kode booking: ${booking}${t.quantity > 1 ? ` (tiket ${n} dari ${t.quantity})` : ""}`);
    const png = await doc.embedPng(await qrPng(testerPayload(t)));
    page.drawImage(png, { x: 120, y: 150, width: 180, height: 180 });
    page.drawText("CONTOH", { x: 70, y: 362, size: 40, font: bold, rotate: degrees(20), color: red, opacity: 0.35 });
    [
      "Tidak berlaku untuk masuk venue. Not valid for entry.",
      "Dibuat untuk uji beta Lummy (lummy.id): pasang di halaman Jual,",
      "lalu tim Lummy meninjaunya sebelum tayang.",
    ].forEach((line, i) => page.drawText(line, { x: 36, y: 120 - i * 14, size: 9, font, color: grey }));
  }
  return doc.save({ useObjectStreams: false });
}

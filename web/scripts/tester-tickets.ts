/**
 * Sample ticket PDFs for the beta testers who sell (tester kit, Dec 2026): one file per ticket, for
 * the real shows of the catalogue still open for at least two weeks, each with its own barcode so no
 * two listings collide. Every file is stamped as a sample, so Lummy's check reads the stamp
 * (forensics: void_marker) and sends the listing to staff, who let it through; no file can pass for
 * a ticket at a venue. The printed names are made up, never a tester's or the team's.
 *
 * Writes the PDFs and an index (README.md: show, category, the name to type on the Sell page, the
 * highest price the show allows) to --out. Run it again for a new set: the barcodes are random, and
 * a barcode that sold once is refused for good.
 *
 *   npx tsx scripts/tester-tickets.ts --out ~/lummy-tester-kit/tiket [--count 12]
 */
import { randomBytes } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { PDFDocument, StandardFonts, degrees, rgb } from "pdf-lib";
import { priceBand } from "../src/lib/listings/rules";
import { CAP_PCT, capOf, seedEvents, type SeedEvent } from "../src/lib/mock/seed";
import type { Tier } from "../src/lib/mock/types";
import { drawCode, initWriter } from "./ticket-fixtures";

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const OUT = arg("out");
const COUNT = Number(arg("count") ?? 12);
/** Listings stay open until a show starts; the beta runs into January. */
const OPEN_FOR = 14 * 24 * 3_600_000;

// Made-up holders, none of them a tester, the team or the demo personas (Raka Pratama, Maya Kusuma).
const NAMES = [
  "Dimas Aryasatya", "Ayu Kirana Lestari", "Rizky Ramadhani", "Nabila Zahrani", "Fajar Nugroho Adi",
  "Salsabila Amelia", "Bagus Wicaksana", "Citra Anggraeni", "Yoga Prasetyo", "Intan Permatasari",
  "Rafi Hidayatullah", "Tiara Maharani", "Gilang Saputro", "Putri Anindya", "Arya Mahendra", "Laras Widyastuti",
];
const DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const MONTHS = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

const rupiah = (n: number) => `Rp${n.toLocaleString("id-ID")}`;
/** "Sabtu, 23 Januari 2027 - 19:00 WIB", read from the show's own +07:00 time. */
function showDate(iso: string) {
  const [d, t] = iso.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const weekday = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
  return `${DAYS[weekday]}, ${day} ${MONTHS[m - 1]} ${y} - ${t.slice(0, 5)} WIB`;
}
const code = (n: number) => randomBytes(n).toString("hex").toUpperCase();

type Ticket = { show: SeedEvent; tier: Tier; name: string; quantity: number; file: string };

async function ticketPdf(t: Ticket) {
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
  const booking = `LMB-${code(3)}`;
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
    row(showDate(t.show.dateISO), 10);
    row(`${t.show.venue}, ${t.show.city}`, 10);
    y -= 6;
    row(`Nama: ${t.name}`);
    row(`Kategori: ${t.tier.name}`);
    row(`Harga: ${rupiah(t.tier.faceValue)}`);
    row(`Kode booking: ${booking}${t.quantity > 1 ? ` (tiket ${n} dari ${t.quantity})` : ""}`);
    await drawCode(doc, page, { text: `LUMMY-BETA|${t.show.id}|${t.tier.id}|${code(8)}`, format: "QRCode" });
    page.drawText("CONTOH", { x: 70, y: 362, size: 40, font: bold, rotate: degrees(20), color: red, opacity: 0.35 });
    [
      "Tidak berlaku untuk masuk venue. Not valid for entry.",
      "Dibuat untuk uji beta Lummy (lummy.id): pasang di halaman Jual,",
      "lalu tim Lummy meninjaunya sebelum tayang.",
    ].forEach((line, i) => page.drawText(line, { x: 36, y: 120 - i * 14, size: 9, font, color: grey }));
  }
  return doc.save({ useObjectStreams: false });
}

async function main() {
  if (!OUT || !Number.isInteger(COUNT) || COUNT < 1 || COUNT > NAMES.length) {
    console.error(`usage: npx tsx scripts/tester-tickets.ts --out <folder> [--count 1-${NAMES.length}]`);
    process.exit(2);
  }
  const shows = seedEvents()
    .filter((e) => new Date(e.dateISO).getTime() > Date.now() + OPEN_FOR && e.transferPolicy !== "no_resale" && e.tiers.length)
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO));
  if (!shows.length) throw new Error("no show in the catalogue is open for two more weeks: add the next real shows (tasks 12.7)");

  // Round the shows, and within a show its categories, so the set covers each name rule.
  const tickets: Ticket[] = [];
  for (let i = 0; i < COUNT; i++) {
    const show = shows[i % shows.length];
    const tier = show.tiers[Math.floor(i / shows.length) % show.tiers.length];
    const quantity = i % 6 === 5 ? 2 : 1;
    const slug = `${show.id.replace(/^ev-/, "")}-${tier.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
    tickets.push({ show, tier, name: NAMES[i], quantity, file: `${String(i + 1).padStart(2, "0")}-${slug}.pdf` });
  }

  await initWriter();
  await mkdir(OUT, { recursive: true });
  for (const t of tickets) await writeFile(path.join(OUT, t.file), await ticketPdf(t));

  const rule = (e: SeedEvent) =>
    e.transferPolicy === "id_match" ? "KTP harus sama dengan nama di tiket" : e.transferPolicy === "letter" ? "surat kuasa" : "belum dipastikan";
  const rows = tickets.map((t, i) => {
    const max = priceBand(t.tier.faceValue, capOf(t.show)).cap;
    return `| ${i + 1} | ${t.file} | ${t.show.title} | ${showDate(t.show.dateISO).split(" - ")[0]} | ${t.tier.name} | ${t.quantity} | ${t.name} | ${rupiah(t.tier.faceValue)} | ${rupiah(max)} | ${rule(t.show)} |`;
  });
  const index = [
    "# Tiket contoh untuk tester beta Lummy",
    "",
    `Dibuat ${new Date().toISOString().slice(0, 10)} dengan \`web/scripts/tester-tickets.ts\`. Satu file untuk satu tester penjual.`,
    "",
    "- Semua file bertanda CONTOH dan tidak berlaku untuk masuk venue. Nama pemesannya karangan.",
    "- Di halaman Jual, ketik **nama pemesan** persis seperti di kolom \"Nama\" tabel ini.",
    `- Harga boleh dari 50% harga asli sampai kolom "Harga maksimal" (batas umum ${CAP_PCT}%, lebih rendah kalau aturan acaranya begitu).`,
    "- Karena bertanda contoh, listing masuk review dulu. Staf meloloskannya, lalu tester dapat email \"Listingmu tayang\".",
    "- Barcode tiap file unik. File yang sudah terjual tidak bisa dipasang lagi: buat set baru kalau perlu.",
    "",
    "| No | File | Acara | Tanggal | Kategori | Jumlah tiket | Nama pemesan | Harga asli | Harga maksimal | Aturan nama |",
    "|---|---|---|---|---|---|---|---|---|---|",
    ...rows,
    "",
  ].join("\n");
  await writeFile(path.join(OUT, "README.md"), index);
  console.log(`${tickets.length} tickets for ${new Set(tickets.map((t) => t.show.id)).size} shows in ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

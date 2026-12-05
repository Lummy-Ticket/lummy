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
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { priceBand } from "../src/lib/listings/rules";
import { CAP_PCT, capOf, seedEvents, type SeedEvent } from "../src/lib/mock/seed";
import { initWriter, testerShowDate as showDate, testerTicketPdf, type TesterTicket } from "./ticket-fixtures";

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
const rupiah = (n: number) => `Rp${n.toLocaleString("id-ID")}`;

type Ticket = TesterTicket & { file: string };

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
  for (const t of tickets) await writeFile(path.join(OUT, t.file), await testerTicketPdf(t));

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

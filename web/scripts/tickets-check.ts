/**
 * Checks the ticket reader (src/lib/tickets) on PDFs made here, so nothing real is needed or
 * kept: a genuine ticket, the same ticket edited three ways, another file carrying the same
 * barcode, two tickets in one PDF (a QR image and a Code 128 drawn as shapes), samples stamped
 * as such next to terms that only mention the words, and files with no barcode, with a script,
 * or that are not PDFs at all.
 *
 *   npm run tickets:check
 */
import { MAX_DRY_RENDERS, analyzeTicket, TicketError, type TicketAnalysis } from "../src/lib/tickets/analyze";
import { MAX_INFLATED_BYTES, MAX_INFLATED_STREAMS, assertInflatesWithin, inflatedSize } from "../src/lib/tickets/inflate-guard";
import { deflateSync } from "node:zlib";
import { createCanvas } from "@napi-rs/canvas";
import { PDFDocument, PDFName, StandardFonts } from "pdf-lib";
import { barcodeKey } from "../src/lib/tickets/barcode";
import { judge, libraryResave, parsePdfDate, scanStructure, toolHits, voidMarker, type ForensicReason } from "../src/lib/tickets/forensics";
import { GENUINE, appendRevision, drawCode, genuineTicket, initWriter, latin1, rewrite, testerTicketPdf, ticketPdf, withScript } from "./ticket-fixtures";
import { seedEvents } from "../src/lib/mock/seed";

const PEPPER = "tickets-check, not a real pepper";

const results: { name: string; ok: boolean; note?: string }[] = [];
const check = (name: string, ok: boolean, note?: string) => results.push({ name, ok, note: ok ? undefined : note });
const codes = (a: TicketAnalysis) => a.forensics.reasons.map((r) => r.code).sort().join(",");

async function timed(name: string, bytes: Uint8Array) {
  const t = Date.now();
  const a = await analyzeTicket(bytes, PEPPER);
  console.log(`  ${name.padEnd(18)} ${String(Date.now() - t).padStart(5)} ms  barcodes=${a.barcodes.length} score=${a.forensics.score} reasons=[${codes(a)}]`);
  return a;
}

async function expectError(name: string, bytes: Uint8Array, code: TicketError["code"]) {
  try {
    await analyzeTicket(bytes, PEPPER);
    check(name, false, "no error");
  } catch (e) {
    check(name, e instanceof TicketError && e.code === code, String(e));
  }
}

async function main() {
  await initWriter();

  // --- Decompression bombs (audit of 4 Nov 2026): a small file whose stream inflates past the
  // budget is refused before pdf.js opens it, and quickly; what a real ticket can hold is not.
  const flatePdf = (data: Uint8Array, filter = "/FlateDecode", end = "\nendstream") =>
    Buffer.concat([latin1(`%PDF-1.7\n1 0 obj\n<< /Length ${data.length} /Filter ${filter} >>\nstream\n`), data, latin1(`${end}\nendobj\ntrailer\n<< >>\n%%EOF\n`)]);
  const refusedAs = async (bytes: Uint8Array) => {
    try {
      await assertInflatesWithin(bytes);
      return "accepted";
    } catch (e) {
      return e instanceof TicketError ? e.code : `other: ${(e as Error).message}`;
    }
  };
  const bombData = deflateSync(Buffer.alloc(MAX_INFLATED_BYTES + 8 * 1024 * 1024));
  const bomb = flatePdf(bombData);
  const bombStarted = Date.now();
  const bombAnswer = await refusedAs(bomb);
  check(
    `bomb: a ${Math.round(bomb.length / 1024)} KB file inflating past ${MAX_INFLATED_BYTES / 1024 / 1024} MB is refused before pdf.js, in under 2 s`,
    bombAnswer === "unreadable" && Date.now() - bombStarted < 2000,
    `${bombAnswer} in ${Date.now() - bombStarted} ms`
  );
  check("bomb: another name for the filter hides nothing", (await refusedAs(flatePdf(bombData, "/Fl"))) === "unreadable");
  check("bomb: an indirect filter hides nothing", (await refusedAs(flatePdf(bombData, "9 0 R"))) === "unreadable");
  check("bomb: leaving out the end marker hides nothing", (await refusedAs(flatePdf(bombData, "/FlateDecode", ""))) === "unreadable");
  const brokenBomb = Buffer.from(bombData);
  brokenBomb[brokenBomb.length - 1] ^= 0xff;
  check("bomb: breaking its tail hides nothing", (await refusedAs(flatePdf(brokenBomb))) === "unreadable");
  const tiny = deflateSync(Buffer.alloc(1));
  const swarm = Buffer.concat([latin1("%PDF-1.7\n"), ...Array.from({ length: MAX_INFLATED_STREAMS + 1 }, () => Buffer.concat([latin1("stream\n"), tiny, latin1("\nendstream\n")]))]);
  const swarmStarted = Date.now();
  const swarmAnswer = await refusedAs(swarm);
  check(`bomb: over ${MAX_INFLATED_STREAMS} tiny streams are refused, in under 10 s`, swarmAnswer === "unreadable" && Date.now() - swarmStarted < 10_000, `${swarmAnswer} in ${Date.now() - swarmStarted} ms`);

  check("bomb: a small stream is counted, not refused", (await inflatedSize(flatePdf(deflateSync(Buffer.alloc(1000))))) === 1000 && (await refusedAs(flatePdf(deflateSync(Buffer.alloc(1000))))) === "accepted");
  // Both of these opened in pdf.js on real PDFs, and an earlier guard refused them (5 Nov 2026).
  check("bomb: 200 MB of flat images in a real file's range is accepted", (await refusedAs(flatePdf(deflateSync(Buffer.alloc(200 * 1024 * 1024))))) === "accepted");
  check("bomb: a stream under a second filter is not refused", (await refusedAs(flatePdf(latin1("Gas3<~not zlib as it stands~>"), "[/ASCII85Decode /FlateDecode]"))) === "accepted");
  const brokenSmall = Buffer.from(deflateSync(Buffer.alloc(1000)));
  brokenSmall[brokenSmall.length - 1] ^= 0xff;
  check("bomb: a small stream with a bad checksum is left for pdf.js to judge", (await refusedAs(flatePdf(brokenSmall))) === "accepted");
  const realTicket = await genuineTicket();
  const realSize = await inflatedSize(realTicket);
  check("bomb: a real ticket fixture inflates far below the budget", realSize > 0 && realSize < MAX_INFLATED_BYTES / 16 && (await refusedAs(realTicket)) === "accepted", String(realSize));

  // --- Pure parts
  check("date: D:20260115093000+07'00' is 02:30 UTC", parsePdfDate("D:20260115093000+07'00'")?.toISOString() === "2026-01-15T02:30:00.000Z");
  check("date: rubbish gives null", parsePdfDate("yesterday") === null);
  const kinds = (s: string) => toolHits([s]).map((h) => h.kind).join(",");
  check("tools: Acrobat Pro is an editor", kinds("Adobe Acrobat Pro (64-bit) 23.6") === "editor");
  check("tools: headless Chrome is not flagged", kinds("Skia/PDF m128") === "");
  check("tools: Canva is a design tool, a canvas library is not", kinds("Canva") === "design" && kinds("node-canvas 2.11") === "");
  check("tools: Print to PDF is a printed copy", kinds("Microsoft: Print To PDF") === "print");
  const pad = "x".repeat(300);
  const linear = scanStructure(latin1(`%PDF-1.7\n1 0 obj << /Linearized 1 >> endobj\n${pad}\n%%EOF\n${pad}\n%%EOF\n`));
  check("structure: a linearized file is one revision", linear.linearized && linear.revisions === 1, JSON.stringify(linear));
  const signedThenChanged = scanStructure(latin1(`%PDF-1.7\n${pad}/ByteRange [0 100 150 50]${pad}\n%%EOF\n${pad}\n%%EOF\n`));
  check("structure: bytes after the signature", judge(signedThenChanged, {}).reasons.some((r) => r.code === "signed_then_changed"));
  const body = `%PDF-1.7\n/ByteRange [0 100 150 0000000000]${pad}\n%%EOF\n`;
  const signed = scanStructure(latin1(body.replace("0000000000", String(body.length - 150).padStart(10, "0"))));
  check("structure: a signature over the whole file is fine", judge(signed, {}).reasons.length === 0, JSON.stringify(judge(signed, {}).reasons));
  check("structure: data after the end", judge(scanStructure(latin1(`%PDF-1.7\n${pad}\n%%EOF\n<script>x</script>`)), {}).reasons.some((r) => r.code === "appended"));
  // A page of ordinary text at 10 pt, so "large" means large next to it.
  const run = (str: string, size = 10, eol = true) => ({ str, size, eol });
  const filler = Array.from({ length: 12 }, () => run("Syarat dan ketentuan berlaku untuk setiap pemegang tiket."));
  check("void: a line in capitals", voidMarker([[...filler, run("TEST, NOT VALID FOR ENTRY")]]) === "TEST, NOT VALID FOR ENTRY");
  check("void: one large word", voidMarker([[...filler, run("Specimen", 36)]]) === "Specimen");
  check("void: an Indonesian stamp", voidMarker([[...filler, run("CONTOH E-TIKET"), run("TIKET INI TIDAK BERLAKU")]]) === "CONTOH E-TIKET");
  const terms = [
    "Tickets are not valid for resale or transfer.",
    "This ticket is void if resold.",
    "Tiket tidak berlaku apabila dipindahtangankan.",
    "Contoh: tiket yang sudah dipindai tidak dapat dipakai lagi.",
    "NOT VALID WITHOUT ID CARD",
  ];
  check("void: sentences of the terms are not a marker", terms.every((s) => voidMarker([[...filler, run(s)]]) === null));
  check("void: a small word on its own, not in capitals, is not one", voidMarker([[...filler, run("Contoh:")]]) === null);
  check("void: capitals inside a sentence are not one", voidMarker([[...filler, run("Tiket", 10, false), run("TIDAK BERLAKU", 10, false), run("apabila dijual kembali")]]) === null);
  check("void: whole words only", voidMarker([[...filler, run("VOIDED"), run("SAMPLES")]]) === null);
  const k = barcodeKey(latin1(GENUINE), PEPPER);
  check("key: same payload, same key", k === barcodeKey(latin1(GENUINE), PEPPER) && /^[0-9a-f]{64}$/.test(k));
  check("key: another pepper, another key", k !== barcodeKey(latin1(GENUINE), "another pepper"));

  // --- Files
  console.log("analysing generated tickets:");
  const genuinePdf = await genuineTicket();
  const genuine = await timed("genuine", genuinePdf);
  check("genuine: one QR code read", genuine.barcodes.length === 1 && genuine.barcodes[0].format === "QRCode", JSON.stringify(genuine.barcodes));
  check("genuine: key is the HMAC of the payload", genuine.barcodes[0]?.key === k);
  check("genuine: only the last four characters are kept", genuine.barcodes[0]?.tail === "2290");
  check("genuine: clean, score 0", !genuine.forensics.suspicious && genuine.forensics.score === 0, JSON.stringify(genuine.forensics.reasons));
  check("genuine: sha256 of the file", /^[0-9a-f]{64}$/.test(genuine.sha256) && genuine.size === genuinePdf.length);

  // An editor copies the old info into the new revision and moves ModDate on.
  const incremental = await timed(
    "edited, saved on",
    appendRevision(genuinePdf, "/Producer (Lummy test issuer PDF engine) /CreationDate (D:20260901100000+07'00') /ModDate (D:20260920120000+07'00')")
  );
  check("incremental save: revised and modified later", codes(incremental) === "modified_later,revised" && incremental.forensics.suspicious, codes(incremental));
  check("incremental save: same barcode still read", incremental.barcodes[0]?.key === k);

  const rewritten = await timed("edited, iLovePDF", await rewrite(genuinePdf, "iLovePDF"));
  const tool = (a: TicketAnalysis, code: ForensicReason["code"]) => a.forensics.reasons.find((r) => r.code === code) as { tool?: string } | undefined;
  check("iLovePDF rewrite: editor named", tool(rewritten, "editor")?.tool === "iLovePDF" && rewritten.forensics.suspicious, codes(rewritten));

  // --- Edited in code (tasks 12.5): a ticket a browser printed, with the XMP packet browsers write,
  // opened in pdf-lib and saved again, as a few lines of script would to change a name. pdf-lib
  // rewrites the Info dictionary and leaves the XMP, so the file names two different makers.
  const browserMade = await PDFDocument.load(genuinePdf, { updateMetadata: false });
  browserMade.setProducer("Skia/PDF m120");
  browserMade.setCreator("Mozilla/5.0 (X11; Linux x86_64) Chrome/120");
  const xmp = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/"><xmp:CreatorTool>Chrome/120</xmp:CreatorTool><pdf:Producer>Skia/PDF m120</pdf:Producer></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;
  browserMade.catalog.set(PDFName.of("Metadata"), browserMade.context.register(browserMade.context.stream(xmp, { Type: "Metadata", Subtype: "XML" })));
  const fromBrowser = await browserMade.save({ useObjectStreams: false });
  const browserOnly = await timed("browser, XMP", fromBrowser);
  check("a browser-made ticket whose metadata agrees: not re-saved", !browserOnly.forensics.reasons.some((r) => r.code === "resaved"), codes(browserOnly));
  const edited = await PDFDocument.load(fromBrowser); // updateMetadata on, as pdf-lib is by default
  const scripted = await timed("edited, pdf-lib", await edited.save({ useObjectStreams: false }));
  const resaved = scripted.forensics.reasons.find((r) => r.code === "resaved") as { tool?: string; was?: string } | undefined;
  check("the same ticket re-saved with pdf-lib: re-saved by pdf-lib, made by the browser, suspicious", resaved?.tool === "pdf-lib" && /Chrome|Skia/.test(resaved.was ?? "") && scripted.forensics.suspicious, codes(scripted));
  const fromNothing = await PDFDocument.create();
  fromNothing.addPage([420, 595]).drawText("Ticket made with pdf-lib", { x: 36, y: 540 });
  const libraryMade = await timed("made with pdf-lib", await fromNothing.save());
  check("a ticket written from nothing with pdf-lib: not flagged for it", !libraryMade.forensics.reasons.some((r) => r.code === "resaved"), codes(libraryMade));
  check(
    "an issuing library filling a designed template is not an edit (iText over InDesign)",
    libraryResave({ producer: "iText 7.2.5", xmp: "<xmp:CreatorTool>Adobe InDesign 18.0</xmp:CreatorTool>" }) === null
  );

  const redrawn = await timed("redrawn in Canva", await ticketPdf({ codes: [{ text: GENUINE, format: "QRCode", vector: true }], producer: "Canva", creator: "Canva", name: "Budi Santoso" }));
  check("redrawn in Canva: design tool, suspicious", tool(redrawn, "design")?.tool === "Canva" && redrawn.forensics.suspicious, codes(redrawn));
  check("redrawn in Canva: same barcode, same key as the genuine file", redrawn.barcodes[0]?.key === k, JSON.stringify(redrawn.barcodes));

  const two = await timed("two tickets", await ticketPdf({
    codes: [{ text: "LMY|ev-westlife-jakarta|CAT3|C-12|1111-2222-3333", format: "QRCode" }, { text: "TIX88427731", format: "Code128", vector: true }],
    producer: "Lummy test issuer PDF engine",
  }));
  check("two tickets: both codes, one per page", two.barcodes.length === 2 && two.barcodes.map((b) => `${b.format}@${b.page}`).join(" ") === "QRCode@1 Code128@2", JSON.stringify(two.barcodes));
  check("two tickets: different keys", two.barcodes.length === 2 && two.barcodes[0].key !== two.barcodes[1].key);

  const none = await timed("no barcode", await ticketPdf({ codes: [], producer: "Lummy test issuer PDF engine" }));
  check("no barcode: nothing read, nothing invented", none.barcodes.length === 0 && none.scannedPages === 1);

  // --- Pages that each hold a picture but no code (the audit of 4 Nov 2026 timed forty of them at
  // 23 s): rendering stops after MAX_DRY_RENDERS such pages in a row, and the file counts as not read
  // in full, so a person looks. A real order spaces its tickets with pages of terms that carry the
  // promoter's logo, and every ticket in it is still found.
  const logoCanvas = createCanvas(80, 80);
  const g = logoCanvas.getContext("2d");
  g.fillStyle = "#cc3333";
  g.fillRect(0, 0, 80, 80);
  g.fillStyle = "#ffffff";
  g.fillRect(20, 20, 40, 40);
  const logo = new Uint8Array(await logoCanvas.encode("png"));
  const pagesOf = async (layout: (string | null)[]) => {
    const doc = await PDFDocument.create({ updateMetadata: false });
    doc.setProducer("Lummy test issuer PDF engine");
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const png = await doc.embedPng(logo);
    for (const [i, code] of layout.entries()) {
      const page = doc.addPage([420, 595]);
      page.drawText(code ? `Ticket, page ${i + 1}` : `Terms and conditions, page ${i + 1}`, { x: 36, y: 540, size: 12, font });
      page.drawImage(png, { x: 330, y: 520, width: 50, height: 50 });
      if (code) await drawCode(doc, page, { text: code, format: "QRCode" });
    }
    return doc.save({ useObjectStreams: false });
  };
  const order = [0, 1, 2].flatMap((t) => [`LMY|ev-westlife-jakarta|CAT3|C-3${t}|7777-0000-000${t}`, ...Array(5).fill(null)]);
  const spread = await timed("3 tickets, terms", await pagesOf(order));
  check("three tickets, each followed by five pages of terms with a logo: all three read, every page", spread.barcodes.length === 3 && spread.scannedPages === spread.pages && spread.pages === 18, JSON.stringify({ found: spread.barcodes.length, scanned: spread.scannedPages, pages: spread.pages }));
  const cheap = await timed("1 ticket, 19 logos", await pagesOf([GENUINE, ...Array(19).fill(null)]));
  check(`a ticket then nineteen pages with a picture and no code: rendering stops after ${MAX_DRY_RENDERS} of them, and the file is not read in full`, cheap.barcodes.length === 1 && cheap.scannedPages === 1 + MAX_DRY_RENDERS && cheap.pages === 20, JSON.stringify({ found: cheap.barcodes.length, scanned: cheap.scannedPages, pages: cheap.pages }));

  const js = await timed("with a script", await withScript(genuinePdf));
  check("script: active content flagged", js.forensics.reasons.some((r) => r.code === "active_content") && js.forensics.suspicious, codes(js));

  // A sample file: the same barcode under a watermark, and a test file that says so in a line.
  const marker = (a: TicketAnalysis) => (a.forensics.reasons.find((r) => r.code === "void_marker") as { text?: string } | undefined)?.text;
  // The beta testers' kit (npm run tester:tickets): every page's barcode is read, the CONTOH stamp is
  // the only finding, and it is enough to send the listing to staff, never live on its own.
  {
    const show = seedEvents().find((e) => e.tiers.length > 1)!;
    const kit = await timed("tester kit, 2 tickets", await testerTicketPdf({ show, tier: show.tiers[1], name: "Dimas Aryasatya", quantity: 2 }));
    check(
      "a tester's sample ticket: both barcodes read, only the stamp found, held for staff",
      kit.barcodes.length === 2 && codes(kit) === "void_marker" && kit.forensics.score >= 60,
      `barcodes=${kit.barcodes.length} reasons=${codes(kit)} score=${kit.forensics.score}`
    );
  }
  const stamped = await timed("stamped Sample", await ticketPdf({ codes: [{ text: GENUINE, format: "QRCode" }], producer: "Lummy test issuer PDF engine", stamp: "Sample" }));
  check("sample watermark: void marker, suspicious", marker(stamped) === "Sample" && stamped.forensics.suspicious, codes(stamped));
  check("sample watermark: the barcode is still read", stamped.barcodes[0]?.key === k, JSON.stringify(stamped.barcodes));
  const testLine = await timed("test, not valid", await ticketPdf({ codes: [{ text: GENUINE, format: "QRCode" }], producer: "Lummy test issuer PDF engine", extra: ["TEST, NOT VALID FOR ENTRY"] }));
  check("test line: void marker", marker(testLine) === "TEST, NOT VALID FOR ENTRY" && testLine.forensics.suspicious, codes(testLine));
  const withTerms = await timed("with terms", await ticketPdf({ codes: [{ text: GENUINE, format: "QRCode" }], producer: "Lummy test issuer PDF engine", extra: terms }));
  check("terms that say not valid, void, contoh: clean, score 0", !withTerms.forensics.suspicious && withTerms.forensics.score === 0, codes(withTerms));

  await expectError("not a PDF is refused", latin1("hello, this is a jpeg"), "not_pdf");
  await expectError("a broken PDF is refused", latin1(`%PDF-1.7\n${pad}`), "unreadable");
  const big = new Uint8Array(4 * 1024 * 1024 + 1);
  big.set(latin1("%PDF-1.7\n"));
  await expectError("over 4 MB is refused", big, "too_big");

  for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.note ? `  (${r.note.slice(0, 160)})` : ""}`);
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks pass`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

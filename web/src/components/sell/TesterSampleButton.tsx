"use client";

// The beta testers' sample ticket, made in this browser (lib/tickets/tester-sample.ts): a real show
// still a few days away, one of its categories, a made-up holder, and a barcode no one else has. The
// page then reads it like any upload; the CONTOH stamp sends the listing to staff. Shown only while
// the beta runs on test money (TEST_MODE), to accounts on a server that reads real PDFs.
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { QRCodeCanvas } from "qrcode.react";
import { Download, Loader2 } from "lucide-react";
import { publicShows, useCatalogue } from "@/lib/catalogue";
import { useT, useFormatters } from "@/lib/i18n";
import { priceBand } from "@/lib/listings/rules";
import { capOf } from "@/lib/mock";
import { TESTER_NAMES, testerTicketPdf, type TesterTicket } from "@/lib/tickets/tester-sample";

const DAY = 86_400_000;
/** What the page needs to fill the form in once the tester uploads this file. */
export type MadeSample = { file: string; name: string };

const pickOne = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

export function TesterSampleButton({ onMade }: { onMade: (made: MadeSample) => void }) {
  const t = useT();
  const { formatIDR } = useFormatters();
  const catalogue = useCatalogue();
  // The barcode being drawn: the hidden canvas below renders it, the effect reads it.
  const [pending, setPending] = useState<{ ticket: TesterTicket; payload: string } | null>(null);
  const canvasHolder = useRef<HTMLDivElement>(null);
  const [made, setMade] = useState<{ ticket: TesterTicket; max: number; file: string } | null>(null);

  const start = () => {
    const now = Date.now();
    const shows = publicShows(catalogue.events).filter(
      (e) => Date.parse(e.dateISO) > now + 2 * DAY && e.transferPolicy !== "no_resale" && e.tiers.length > 0
    );
    if (!shows.length) {
      toast.error(t("No show is open for a sample ticket right now.", "Belum ada acara yang bisa dibuatkan tiket contoh."));
      return;
    }
    const show = pickOne(shows);
    const ticket: TesterTicket = { show, tier: pickOne(show.tiers), name: pickOne(TESTER_NAMES), quantity: 1 };
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    const payload = `LUMMY-BETA|${show.id}|${ticket.tier.id}|${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
    setPending({ ticket, payload });
  };

  // Once the canvas has drawn this barcode, its PNG goes into the PDF and the file downloads.
  useEffect(() => {
    if (!pending) return;
    let alive = true;
    const frame = requestAnimationFrame(async () => {
      try {
        const canvas = canvasHolder.current?.querySelector("canvas");
        if (!canvas) throw new Error("no canvas");
        const png = await new Promise<Uint8Array>((resolve, reject) =>
          canvas.toBlob((b) => (b ? b.arrayBuffer().then((a) => resolve(new Uint8Array(a)), reject) : reject(new Error("no image"))), "image/png")
        );
        const pdf = await testerTicketPdf(pending.ticket, async () => png);
        if (!alive) return;
        const show = catalogue.eventById(pending.ticket.show.id);
        const max = priceBand(pending.ticket.tier.faceValue, capOf(show)).cap;
        const file = `tiket-contoh-${pending.ticket.show.id.replace(/^ev-/, "")}-${pending.payload.slice(-4).toLowerCase()}.pdf`;
        const url = URL.createObjectURL(new Blob([pdf as BlobPart], { type: "application/pdf" }));
        const a = document.createElement("a");
        a.href = url;
        a.download = file;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
        setMade({ ticket: pending.ticket, max, file });
        onMade({ file, name: pending.ticket.name });
      } catch (e) {
        toast.error(`${t("The sample ticket could not be made", "Tiket contoh gagal dibuat")}: ${e instanceof Error ? e.message : String(e)}`);
      } finally {
        if (alive) setPending(null);
      }
    });
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  }, [pending, catalogue, onMade, t]);

  return (
    <div data-tester-sample className="rounded-2xl border border-dashed border-lummy-500 bg-secondary-blue-extra p-4 text-sm">
      <p className="text-sm text-neutral-black">
        {t(
          "Beta tester without a ticket? Download a sample one: a real show, stamped CONTOH, with its own barcode. Upload it above; the Lummy team checks it before it goes live.",
          "Tester beta tanpa tiket? Unduh tiket contoh: acara sungguhan, bercap CONTOH, dengan barcode sendiri. Unggah di kotak atas; tim Lummy mengeceknya sebelum tayang."
        )}
      </p>
      <button
        type="button"
        data-tester-sample-download
        onClick={start}
        disabled={!!pending}
        className="mt-2 inline-flex items-center gap-2 text-primary-navy font-medium hover:opacity-80 disabled:opacity-50"
      >
        {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
        {t("Download a sample ticket", "Unduh tiket contoh")}
      </button>
      {made && (
        <p
          data-tester-sample-made
          data-show={made.ticket.show.id}
          data-tier={made.ticket.tier.id}
          data-holder-name={made.ticket.name}
          className="mt-2 text-sm text-neutral-gray"
        >
          {t(
            `Downloaded ${made.file}: ${made.ticket.show.title}, ${made.ticket.tier.name}. Holder's name: ${made.ticket.name} (filled in when you upload it). Price: up to ${formatIDR(made.max)}.`,
            `Terunduh ${made.file}: ${made.ticket.show.title}, ${made.ticket.tier.name}. Nama pemesan: ${made.ticket.name} (terisi sendiri saat kamu unggah). Harga: maksimal ${formatIDR(made.max)}.`
          )}
        </p>
      )}
      {/* Off screen, not display:none, so the canvas lays out and draws. */}
      <div ref={canvasHolder} aria-hidden className="fixed -left-[9999px] top-0">
        {pending && <QRCodeCanvas value={pending.payload} size={400} marginSize={2} level="M" />}
      </div>
    </div>
  );
}

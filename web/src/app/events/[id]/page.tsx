"use client";

import type React from "react";
import { useMemo, useState } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {
  MapPin, Calendar, Lock, ArrowLeft, ArrowRight, ScanLine, AlertTriangle, CheckCircle2, ShieldCheck, Cpu,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { NotifyCard } from "@/components/events/NotifyCard";
import { TransferPolicyNote } from "@/components/common/TransferPolicyNote";
import {
  getTier, isBuyable, clearedByStaff, isEventOver, isSaleClosed, resaleAllowed, capOf, SELLER_PENALTY_PCT, PENALTY_NOTE, useUser, type Listing, type EventItem,
} from "@/lib/mock";
import { useNearOptions } from "@/lib/payments/client";
import { useAccountListings } from "@/lib/listings/client";
import { useT, useFormatters, useCategoryLabel } from "@/lib/i18n";
import { useCatalogue, useEventText } from "@/lib/catalogue";
import { FEATURES } from "@/lib/features";
import { TEST_MODE } from "@/components/layout/TestModeNotice";

function ListingRow({ event, listing, qty, cheapest, index, sampleTag, mine }: { event: EventItem; listing: Listing; qty: number; cheapest?: boolean; index: number; sampleTag?: boolean; mine?: boolean }) {
  const t = useT();
  const { formatMoney } = useFormatters();
  const money = (n: number) => formatMoney(n, event.currency);
  const tier = getTier(event, listing.tierId);
  const markup = Math.round((listing.askPrice / listing.faceValue - 1) * 100);
  const total = listing.askPrice * qty;
  const dup = listing.ai.barcodeDuplicate;
  const buyable = isBuyable(listing);
  const flagged = !dup && !buyable;
  const highlight = cheapest && buyable;
  const [aboutSeller, setAboutSeller] = useState(false);

  return (
    // CSS entrance, not data-reveal: the rows are rendered on the server and on screen at load,
    // so they must not wait for hydration to show (it cost ~0.4s on a slow phone).
    <div data-listing={listing.id} style={{ "--i": index, "--d": "220ms" } as React.CSSProperties} className={`lm-in relative bg-neutral-white rounded-2xl border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition duration-300 ${highlight ? "border-primary-navy border-2" : "border-neutral-light-gray-1"} ${buyable ? "hover:border-primary-navy hover:shadow-[3px_3px_0_#0D3B9A] hover:-translate-y-0.5" : ""} ${buyable ? "" : "bg-secondary-gray-soft/60"}`}>
      {highlight && (
        <span className="absolute -top-2.5 left-4 rounded-full border border-neutral-light-gray-1 bg-neutral-white px-2.5 py-0.5 text-[11px] font-semibold text-neutral-gray">{t("Cheapest", "Termurah")}</span>
      )}
      <div className="flex flex-col gap-1.5 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-lg text-neutral-black">{tier?.name}</span>
          {/* A seller looking at their own show sees their listing marked, not a Buy button that the
              checkout refuses ("you cannot buy your own listing"; T4, 10 Nov 2026). */}
          {mine && (
            <Badge.Base data-listing-mine className="rounded-full bg-secondary-blue-light text-primary-navy text-xs">{t("Your listing", "Listing kamu")}</Badge.Base>
          )}
          {/* Brand guideline 1.0: colour only where it asks for attention. Every ticket on sale has
              been checked, so "Checked" is gray like "Cheapest"; review and duplicates keep theirs. */}
          {dup ? (
            <Badge.Base className="rounded-full bg-secondary-pink-soft text-secondary-pink-dark text-xs flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> {t("Duplicate barcode", "Barcode duplikat")}</Badge.Base>
          ) : flagged ? (
            <Badge.Base className="rounded-full bg-secondary-orange-soft text-secondary-orange-dark text-xs flex items-center gap-1"><AlertTriangle className="w-3 h-3" /> {t("Under review", "Dalam review")}</Badge.Base>
          ) : clearedByStaff(listing) ? (
            // The checks flagged it and a person cleared it: say that, not just "Checked".
            <Badge.Base className="rounded-full border border-neutral-light-gray-1 bg-neutral-white text-neutral-gray text-xs flex items-center gap-1"><ShieldCheck className="w-3 h-3" /> {t("Checked by the Lummy team", "Dicek tim Lummy")}</Badge.Base>
          ) : (
            <Badge.Base className="rounded-full border border-neutral-light-gray-1 bg-neutral-white text-neutral-gray text-xs flex items-center gap-1"><ScanLine className="w-3 h-3" /> {t("Checked", "Sudah dicek")}</Badge.Base>
          )}
        </div>
        {/* Only what the ticket prints: no seat printed is not proof of standing, so nothing is guessed. */}
        {listing.seat && (
          <span data-listing-seat className="text-sm text-neutral-black break-words">
            {t("On the ticket", "Posisi di tiket")}: {listing.seat}
          </span>
        )}
        {/* NEAR HACKATHON: the ticket was read by a model in NEAR AI's TEE, and anyone can check the signed receipt. */}
        {FEATURES.showcase && listing.teeVerifyUrl && (
          <a data-listing-tee href={listing.teeVerifyUrl} target="_blank" rel="noreferrer" className="text-xs text-primary-navy font-medium inline-flex items-center gap-1 w-fit">
            <Cpu className="w-3 h-3" /> {t("Read by AI in NEAR AI's TEE: check the receipt", "Dibaca AI di TEE NEAR AI: cek buktinya")}
          </a>
        )}
        <span className="text-sm text-neutral-gray">
          {t(`Face value ${money(listing.faceValue)}`, `Harga asli ${money(listing.faceValue)}`)}
          <span className={markup > 0 ? "text-neutral-black" : "text-secondary-green-dark"}> ({markup > 0 ? "+" : ""}{markup}%)</span>
        </span>
        <span className="text-xs text-neutral-gray">
          {/* 16 Oct feedback: buyers tap the seller's name for a record. There is none to show yet,
              so the name answers what the record would be for: why this seller need not be trusted. */}
          <button
            type="button"
            data-seller-info
            aria-expanded={aboutSeller}
            onClick={() => setAboutSeller((v) => !v)}
            className="hit-area underline decoration-dotted underline-offset-2 hover:text-primary-navy transition cursor-pointer"
          >
            {listing.sellerName}
          </button>
          {sampleTag && <span data-sample-tag className="ml-1.5 text-neutral-gray">{t("(sample)", "(contoh)")}</span>}
          {/* Until sellers can stage an ID card (FEATURES.sellerIdCard), no listing has one, so a mark
              per listing would only tell the sample listings apart; the name rule is in the sidebar. */}
          {FEATURES.sellerIdCard && listing.gateKtp ? t(" · ID checked at the gate", " · KTP dicek di gate") : ""}
          {/* Where the gate checks names, a listing without the seller's ID card is the risky one. */}
          {FEATURES.sellerIdCard && !listing.gateKtp && (event.transferPolicy === "letter" || event.transferPolicy === "id_match") && (
            <span className="text-secondary-orange-dark">{t(" · seller's ID card not staged", " · KTP penjual belum disiapkan")}</span>
          )}
          {listing.splittable && listing.quantity > qty
            ? t(
                ` · +${listing.quantity - qty} more ${listing.quantity - qty === 1 ? "ticket" : "tickets"} in this listing`,
                ` · +${listing.quantity - qty} tiket lagi di listing ini`
              )
            : ""}
        </span>
        {aboutSeller && (
          <p data-seller-note className="text-xs text-neutral-gray bg-secondary-gray-soft rounded-xl p-3 max-w-md leading-relaxed">
            {t(
              `Lummy does not show seller records yet, and you do not have to trust the seller: your money is held until the show is over, and if you are turned away with proof, it comes back. A seller whose ticket fails loses the sale and pays a ${SELLER_PENALTY_PCT}% penalty${PENALTY_NOTE.en}.`,
              `Lummy belum menampilkan riwayat penjual, dan kamu tidak perlu memercayai penjualnya: uangmu ditahan sampai acara selesai, dan kalau ditolak di gate dengan bukti, uangmu kembali. Penjual yang tiketnya gagal kehilangan penjualannya dan kena penalti ${SELLER_PENALTY_PCT}%${PENALTY_NOTE.id}.`
            )}{" "}
            <Link href="/how-it-works#coverage" className="text-primary-navy font-medium">{t("When something goes wrong", "Kalau ada masalah")}</Link>
          </p>
        )}
        {/* 16 Oct feedback: a cheaper ticket "in review" left the buyer asking until when. No time
            is promised to a buyer, since a person may also reject it. */}
        {flagged && (
          <span data-review-why className="text-xs text-secondary-orange-dark">
            {t("Can be bought once the Lummy team has checked the file, if it passes", "Bisa dibeli setelah tim Lummy mengecek file-nya, kalau lolos")}
          </span>
        )}
      </div>
      <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
        <div className="sm:text-right">
          <div className="tabular-nums font-bold text-xl text-primary-navy text-nowrap">{money(listing.askPrice)}<span className="text-xs text-neutral-gray font-sans font-normal"> {t("each", "/tiket")}</span></div>
          {qty > 1 && <div className="text-xs text-neutral-gray text-nowrap">{t(`${qty} tickets · ${money(total)}`, `${qty} tiket · ${money(total)}`)}</div>}
        </div>
        {mine ? (
          <Button.SecondaryLink href="/seller" className="text-sm">{t("Manage", "Kelola")}</Button.SecondaryLink>
        ) : buyable ? (
          <Button.PrimaryLink href={`/checkout?listing=${listing.id}&qty=${qty}`} className="text-sm">{t("Buy", "Beli")}</Button.PrimaryLink>
        ) : (
          <Button.Primary className="text-sm" disabled>{dup ? t("Blocked", "Diblokir") : t("In review", "Direview")}</Button.Primary>
        )}
      </div>
    </div>
  );
}

const SORTS = [
  { id: "cheap", en: "Cheapest", id_: "Termurah" },
  { id: "new", en: "Newest", id_: "Terbaru" },
] as const;
type SortId = (typeof SORTS)[number]["id"];

export default function EventDetailPage() {
  const t = useT();
  const { formatMoney, formatEventDate } = useFormatters();
  const categoryLabel = useCategoryLabel();
  const text = useEventText();
  const params = useParams<{ id: string }>();
  const catalogue = useCatalogue();
  const event = catalogue.eventById(params.id);
  // On a show abroad a team account pays real USDC through NEAR Intents (lib/near/team), so the testnet
  // notice below says so to it (T4, 10 Nov 2026). Asked only for a signed-in account on such a show.
  const account = useUser((s) => !!s.user?.account);
  const team = useNearOptions(account && event?.currency === "USDC")?.team === true;
  // The account's own listings, to mark them on its own show rather than offer to sell them back to it.
  const sellerId = useUser((s) => (s.user?.account ? s.user.id : null));
  const { listings: myListings } = useAccountListings(sellerId ? { seller: sellerId } : null);
  const mine = useMemo(() => new Set((myListings ?? []).map((l) => l.id)), [myListings]);
  const [sort, setSort] = useState<SortId>("cheap");
  // Opens on the number of tickets the cheapest listing sells, so the "From" price beside the list
  // is in it. A fixed 2 hid the single 9.50 USDC ticket on a USDC show, the one a faucet's 10 test
  // USDC can buy, while the sidebar said "From 9.50 USDC".
  const [qty, setQty] = useState(() => {
    const onSale = (event ? catalogue.listingsByEvent(event.id) : []).filter((l) => l.status === "active" && isBuyable(l));
    if (!onSale.length) return 1;
    const low = Math.min(...onSale.map((l) => l.askPrice));
    return Math.min(...onSale.filter((l) => l.askPrice === low).map((l) => (l.splittable ? 1 : l.quantity)));
  });

  // Hooks run before any early return, so the order stays identical on every
  // render even when the event id does not resolve.
  const listings = useMemo(() => (event ? catalogue.listingsByEvent(event.id) : []), [event, catalogue]);
  // Viagogo-style filter: show sets that can satisfy qty (>=N); non-splittable only at exactly N.
  const visibleListings = useMemo(() => {
    const arr = listings.filter((l) => l.quantity >= qty && (l.splittable || l.quantity === qty));
    if (sort === "cheap") arr.sort((a, b) => a.askPrice - b.askPrice); // per ticket
    return arr;
  }, [listings, sort, qty]);

  if (!event) {
    return (
      <div className="max-w-4xl mx-auto px-5 lg:px-10 pt-28 pb-16 text-center flex flex-col items-center gap-4">
        <Image src="/assets/brand/maskot-bingung.svg" alt="" width={152} height={130} />
        {/* Rarely reached: the layout sends events/not-found.tsx for a show the catalogue does not have */}
        <h1 className="text-lg font-normal text-neutral-gray">{t("Event not found.", "Event tidak ditemukan.")}</h1>
        <Button.SecondaryLink href="/events">{t("Back to browse", "Balik ke jelajah")}</Button.SecondaryLink>
      </div>
    );
  }
  const buyable = visibleListings.filter(isBuyable);
  const cheapest = buyable.length ? Math.min(...buyable.map((l) => l.askPrice)) : 0;
  // What can be bought, the one count the heading and the sidebar both give. A blocked or held
  // listing is shown for what it is but not counted (GNR once said 3 above and 4 beside).
  const forSale = listings.filter(isBuyable).length;
  // Buyable listings the ticket count hides, so the list adds up to that count.
  const otherQuantities = forSale - buyable.length;
  // Beta testers' own tickets next to Lummy's samples: then each sample row says so. A show abroad
  // has only the team's samples, files included (lib/near/team), as its own notice says.
  const mixed = !FEATURES.realListings && event.currency !== "USDC" && listings.some((l) => l.realTicket);
  const over = isEventOver(event);
  // Running now: still on the page until it ends, but nothing can be bought or listed any more.
  const started = !over && isSaleClosed(event);
  const closed = !resaleAllowed(event.transferPolicy);

  return (
    <div className="pt-28 pb-16">
      {/* Back link */}
      <div className="max-w-7xl mx-auto px-5 lg:px-10">
        <Link href="/events" className="inline-flex items-center gap-1 text-neutral-gray hover:text-primary-navy transition text-sm">
          <ArrowLeft className="w-4 h-4" /> {t("Browse", "Jelajah")}
        </Link>
      </div>

      <div className="max-w-7xl mx-auto px-5 lg:px-10 mt-4 grid lg:grid-cols-[1.6fr_1fr] gap-8">
        {/* Main */}
        <div>
          {/* 16:9 photo; the category rides on the image so it never crowds the title. Top right, as
              on the cards. */}
          <div className="relative w-full aspect-video rounded-3xl overflow-hidden border border-lummy-500">
            <Image src={text.image(event)} alt={text.title(event)} fill sizes="(min-width: 1024px) 60vw, 100vw" className="lm-settle object-cover" priority />
            <span className="absolute top-3 right-3 bg-neutral-white/95 backdrop-blur-sm text-lummy-500 text-xs font-semibold rounded-full px-3 py-1 shadow-sm">{categoryLabel(event.category)}</span>
          </div>
          {/* A licensed photo names its author and licence, as the licence asks. */}
          {event.imageCredit && <p data-image-credit className="mt-1.5 text-[11px] text-neutral-gray">{text.credit(event.imageCredit)}</p>}
          <h1 className="lm-in text-3xl md:text-4xl font-bold text-neutral-black mt-6 tracking-tight" style={{ "--d": "120ms" } as React.CSSProperties}>{text.title(event)}</h1>
          <div className="lm-in flex flex-wrap gap-x-6 gap-y-2 mt-4 text-neutral-gray" style={{ "--d": "180ms" } as React.CSSProperties}>
            <span className="flex items-center gap-2"><Calendar className="w-4 h-4 text-primary-navy" /> {formatEventDate(event.dateISO)}</span>
            <span className="flex items-center gap-2"><MapPin className="w-4 h-4 text-primary-navy" /> {event.venue}, {event.city}</span>
          </div>
          {event.postponed && !over && (
            <p data-event-postponed className="mt-3 inline-flex items-center gap-2 rounded-full bg-secondary-gold-soft px-3 py-1 text-xs font-medium text-secondary-brown-dark">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {t("Postponed by the organiser. The date above is the new one.", "Diundur penyelenggara. Tanggal di atas adalah jadwal barunya.")}
            </p>
          )}
          {/* Real shows, sample listings: no fan should read them as tickets on sale (lib/features.ts).
              Once beta testers list their own tickets, the page says which are which. */}
          {!over && event.currency !== "USDC" && !FEATURES.realListings && (
            <p data-sample-listings className="mt-3 flex items-start gap-2 rounded-2xl bg-secondary-orange-soft px-3 py-2 text-xs text-secondary-orange-dark">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              {mixed
                ? t(
                    "Beta: payments are simulated, so no real money is taken. Listings tagged \"sample\" are Lummy's examples; the others are beta testers' own tickets, and a buyer gets a stand-in, not the ticket itself.",
                    "Beta: pembayarannya simulasi, jadi belum ada uang sungguhan yang ditarik. Listing bertanda \"contoh\" adalah contoh dari Lummy; sisanya tiket milik peserta beta, dan pembeli mendapat file pengganti, bukan tiketnya."
                  )
                : t(
                    "Test mode: the listings on this page are samples for the Lummy demo, not real tickets for sale, and no real money is taken yet.",
                    "Mode uji: listing di halaman ini contoh untuk demo Lummy, bukan tiket sungguhan yang dijual, dan belum ada uang sungguhan yang ditarik."
                  )}
            </p>
          )}
          {/* A real show abroad, sold here only as a testnet demo: no fan should read these as real
              tickets on sale (tasks/real-events-2026.md). */}
          {event.currency === "USDC" && (
            <p data-usdc-demo className="mt-3 flex items-start gap-2 rounded-2xl bg-secondary-orange-soft px-3 py-2 text-xs text-secondary-orange-dark">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              {team ? (
                <span data-usdc-team>
                  {t(
                    "NEAR HACKATHON demo, team account: you can pay here in real USDC from any chain through NEAR Intents, into the escrow on Arbitrum One, capped at a small amount. The tickets are samples, and everyone else pays test USDC on Arbitrum Sepolia. At the door, the organiser's own rules apply.",
                    "Demo NEAR HACKATHON, akun tim: di sini kamu bisa membayar dengan USDC sungguhan dari chain mana pun lewat NEAR Intents, masuk ke escrow di Arbitrum One, dengan batas nominal kecil. Tiketnya contoh, dan selain tim membayar dengan USDC uji di Arbitrum Sepolia. Di pintu masuk, aturan penyelenggara yang berlaku."
                  )}
                </span>
              ) : (
                <span>
                  {t(
                    "Testnet demo: the tickets on this page are samples, not real tickets for sale, and they are paid in test USDC on Arbitrum Sepolia. At the door, the organiser's own rules apply.",
                    "Demo testnet: tiket di halaman ini contoh, bukan tiket sungguhan yang dijual, dan dibayar dengan USDC uji di Arbitrum Sepolia. Di pintu masuk, aturan penyelenggara yang berlaku."
                  )}
                  {/* Said before the click: a demo account reaches checkout and meets a greyed-out button. */}
                  <span data-usdc-needs className="block mt-1 font-semibold text-neutral-black">
                    {t(
                      "To pay, sign in with your email and use a browser wallet such as MetaMask. A demo account can look but cannot pay in USDC.",
                      "Untuk membayar, masuk dengan email-mu dan pakai wallet di browser seperti MetaMask. Akun demo bisa melihat, tapi tidak bisa membayar dengan USDC."
                    )}
                  </span>
                </span>
              )}
            </p>
          )}

          {over || started ? (
            <div data-sales-closed className="mt-10 rounded-2xl bg-secondary-gray-soft p-6 text-center">
              <p className="font-semibold text-neutral-black">{over ? t("This show has ended", "Acara ini sudah selesai") : t("This show has started", "Acara ini sudah dimulai")}</p>
              <p className="text-sm text-neutral-gray mt-1">
                {over
                  ? t("Tickets for it are no longer on sale.", "Tiketnya sudah tidak dijual lagi.")
                  : t("Sales closed when the doors opened, since a ticket bought now could not be handed over in time.", "Penjualan ditutup saat pintu dibuka, karena tiket yang dibeli sekarang tidak sempat diserahkan.")}
              </p>
              <Button.SecondaryLink href="/events" wrapperClass="mt-4" className="text-sm">{t("See what is coming up", "Lihat acara berikutnya")}</Button.SecondaryLink>
            </div>
          ) : closed ? (
            <div className="mt-10 rounded-2xl bg-secondary-pink-soft p-6 text-center">
              <p className="font-semibold text-neutral-black">{t("Resale is not allowed for this show", "Tiket acara ini tidak boleh dijual ulang")}</p>
              <p className="text-sm text-neutral-gray mt-1">{t("The organiser forbids it, so Lummy does not open listings here.", "Penyelenggara melarangnya, jadi Lummy tidak membuka listing di sini.")}</p>
            </div>
          ) : (
          <>
          {/* Ticket count, Viagogo style: filters to sets that can satisfy it. Up to 8, the most one
              listing holds (api/listings): a set that cannot be split shows only at its own count, so
              a 7 or 8 behind a "6+" was never seen, and "6+" bought exactly 6. */}
          <div className="mt-10 mb-5 flex items-center gap-3 flex-wrap">
            <span className="text-sm text-neutral-gray">{t("How many tickets?", "Mau berapa tiket?")}</span>
            <div className="flex items-center gap-0.5 sm:gap-1 bg-secondary-gray-soft rounded-full p-1" role="group" aria-label={t("Number of tickets", "Jumlah tiket")}>
              {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                <button
                  key={n}
                  onClick={() => setQty(n)}
                  aria-pressed={qty === n}
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full text-sm transition cursor-pointer active:scale-90 ${qty === n ? "bg-primary-navy text-white font-medium" : "text-neutral-gray hover:text-primary-navy"}`}
                >
                  {n}
                </button>
              ))}
            </div>
            {/* Not "always seated together": a standing ticket has no seat, and Lummy only knows the
                tickets come from one listing and sit as printed. */}
            {qty > 1 && <span className="text-xs text-neutral-gray">{t("Tickets bought together come from one listing, placed as printed", "Tiket yang dibeli sekaligus dari satu listing, posisinya sesuai yang tercetak")}</span>}
            {qty === 8 && <span className="text-xs text-neutral-gray">{t("Need more than 8? Buy from more than one listing.", "Butuh lebih dari 8? Beli dari beberapa listing.")}</span>}
          </div>

          <div className="flex items-center justify-between mb-4 gap-3 flex-wrap">
            <h2 className="font-semibold text-xl text-neutral-black">
              {t("Tickets for sale", "Tiket yang dijual")} <span data-for-sale className="text-neutral-gray font-normal text-base">({forSale})</span>
            </h2>
            {visibleListings.length > 1 && (
              <div className="flex items-center gap-1 bg-secondary-gray-soft rounded-full p-1">
                {SORTS.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setSort(s.id)}
                    aria-pressed={sort === s.id}
                    className={`px-3 py-1.5 rounded-full text-sm transition cursor-pointer ${
                      sort === s.id ? "bg-neutral-white text-primary-navy font-medium shadow-sm" : "text-neutral-gray"
                    }`}
                  >
                    {t(s.en, s.id_)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex flex-col gap-4">
            {visibleListings.length > 0 ? (
              visibleListings.map((l, i) => (
                <ListingRow key={l.id} event={event} listing={l} qty={qty} cheapest={l.askPrice === cheapest} index={i} sampleTag={mixed && !l.realTicket} mine={mine.has(l.id)} />
              ))
            ) : (
              <div className="text-center py-10 bg-secondary-gray-soft rounded-2xl">
                <p className="text-neutral-gray text-sm">{t(`Nobody is selling ${qty} tickets together for this show yet.`, `Belum ada yang jual ${qty} tiket sekaligus untuk acara ini.`)}</p>
                {qty !== 1 && <button onClick={() => setQty(1)} className="text-primary-navy text-sm font-medium mt-1 cursor-pointer">{t("Show single tickets", "Tampilkan tiket satuan")}</button>}
              </div>
            )}
          </div>
          {visibleListings.length > 0 && otherQuantities > 0 && (
            <p data-other-quantities className="mt-4 text-xs text-neutral-gray">
              {otherQuantities === 1
                ? t(
                    `1 more listing is for a different number of tickets. Change "How many tickets?" above to see it.`,
                    `Ada 1 listing lain untuk jumlah tiket berbeda. Ubah "Mau berapa tiket?" di atas untuk melihatnya.`
                  )
                : t(
                    `${otherQuantities} more listings are for a different number of tickets. Change "How many tickets?" above to see them.`,
                    `Ada ${otherQuantities} listing lain untuk jumlah tiket berbeda. Ubah "Mau berapa tiket?" di atas untuk melihatnya.`
                  )}
            </p>
          )}
          </>
          )}
        </div>

        {/* Sidebar */}
        <aside className={`lm-in lg:sticky ${TEST_MODE ? "lg:top-[120px]" : "lg:top-24"} h-fit flex flex-col gap-4`} style={{ "--d": "160ms" } as React.CSSProperties}>
          <div className="bg-neutral-white rounded-3xl border border-lummy-500 overflow-hidden">
            <div className="p-6">
              <div className="flex items-center gap-2 text-primary-navy font-semibold">
                <Lock className="w-5 h-5" /> {t("Your money is held until the show is over", "Uangmu ditahan sampai acara selesai")}
              </div>
              <ul className="mt-4 flex flex-col gap-2.5 text-sm text-neutral-gray">
                <li className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-secondary-green-dark shrink-0 mt-0.5" /> {t("The seller is paid after the show, not before", "Penjual dibayar setelah acara, bukan sebelumnya")}</li>
                <li className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-secondary-green-dark shrink-0 mt-0.5" /> {t("Turned away with proof? Your money comes back", "Ditolak dengan bukti? Uangmu kembali")}</li>
                <li className="flex gap-2"><CheckCircle2 className="w-4 h-4 text-secondary-green-dark shrink-0 mt-0.5" /> {capOf(event) === 100
                  ? t("No price above face value, as the organiser asks", "Tidak ada harga di atas harga resmi, sesuai aturan penyelenggara")
                  : t(`Every price is at most ${capOf(event)}% of face value`, `Semua harga maksimal ${capOf(event)}% dari harga asli`)}</li>
              </ul>
              <Link href="/how-it-works" className="group mt-4 inline-flex items-center gap-1 text-xs font-medium text-primary-navy">
                <span className="lm-underline">{t("How this works", "Cara kerjanya")}</span> <ArrowRight className="w-3.5 h-3.5 transition group-hover:translate-x-0.5" />
              </Link>
            </div>
            {/* Price stub: perforation + cream reads as ticket paper */}
            <div className="px-6 py-4 bg-secondary-cream-light border-t-2 border-dashed border-neutral-light-gray-1">
              {event.fromPrice > 0 && !over && !started ? (
                <>
                  <div className="text-xs text-secondary-brown-dark">{t("From", "Mulai dari")}</div>
                  <div className="tabular-nums font-bold text-2xl text-neutral-black">{formatMoney(event.fromPrice, event.currency)}</div>
                  <p className="text-xs text-secondary-brown-dark mt-1">
                    {forSale === 1
                      ? t("1 listing you can buy right now", "1 listing yang bisa dibeli sekarang")
                      : t(`${forSale} listings you can buy right now`, `${forSale} listing yang bisa dibeli sekarang`)}
                  </p>
                </>
              ) : (
                <p className="text-sm text-secondary-brown-dark">
                  {over
                    ? t("This show is over, so nothing is on sale.", "Acara ini sudah lewat, jadi tidak ada yang dijual.")
                    : started
                    ? t("This show has started, so sales are closed.", "Acara ini sudah dimulai, jadi penjualan ditutup.")
                    : closed
                      ? t("Resale is closed by the organiser.", "Resale ditutup oleh penyelenggara.")
                      : FEATURES.emails
                        ? t("Nothing on sale right now. Join the waitlist and we will tell you.", "Belum ada yang dijual. Masuk waitlist, nanti kami kabari.")
                        : t("Nothing on sale right now. You can follow the show below; alert emails are coming soon.", "Belum ada yang dijual. Kamu bisa mengikuti acara ini di bawah; notifikasi email segera hadir.")}
                </p>
              )}
            </div>
          </div>
          {/* A fan with a ticket for this show goes straight to the sell form with the show picked. Not
              for a show that is over or forbids resale, nor one paid in USDC, where selling is not open. */}
          {!over && !started && !closed && event.currency !== "USDC" && (
            <Link
              href={`/sell?event=${event.id}`}
              data-sell-this-show
              className="group flex items-center justify-between gap-3 rounded-3xl border border-neutral-light-gray-1 bg-neutral-white px-5 py-4 hover:border-primary-navy transition"
            >
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-neutral-black">{t("Sell a ticket for this show", "Jual tiket untuk acara ini")}</span>
                <span className="block text-xs text-neutral-gray mt-0.5">{t("Listing is free.", "Pasang listing gratis.")}</span>
              </span>
              <ArrowRight className="w-4 h-4 text-primary-navy shrink-0 transition group-hover:translate-x-0.5" />
            </Link>
          )}
          {/* The name rules and the letter are for shows in Indonesia; abroad the organiser's own rules apply. */}
          {!over && event.currency !== "USDC" && <TransferPolicyNote policy={event.transferPolicy} audience="buyer" />}
          {/* A show that is over has no tickets left to wait for. */}
          {!closed && !over && <NotifyCard event={event} />}
        </aside>
      </div>
    </div>
  );
}

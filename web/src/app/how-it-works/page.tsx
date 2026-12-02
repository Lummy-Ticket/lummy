"use client";

import type React from "react";
import { useEffect, useRef, useSyncExternalStore } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight, Banknote, CalendarClock, CalendarX, ExternalLink, Eye, FileText, FileUp, Flag, Landmark, Lock, PackageX, QrCode, Repeat,
  ScanLine, Search, ShieldAlert, Tag, Timer, TrendingUp, XCircle, FileWarning, Wallet,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { TicketFeature } from "@/components/ui/ticket-feature";
import { TicketBand } from "@/components/ui/ticket-band";
import { Notch } from "@/components/ui/notch";
import { StepTimeline, MiniTrack, TONE_CHIP, type Step } from "@/components/how/StepTimeline";
import { Faq, type FaqItem } from "@/components/how/Faq";
import { cn } from "@/lib/utils";
import { useFormatters, useT } from "@/lib/i18n";
import { CAP_PCT, FLOOR_PCT, DISPUTE_WINDOW_H, LATE_LISTING_H, SELLER_PENALTY_PCT, MATERAI, platformFee, explorerAddr } from "@/lib/mock";
import { DEPLOYMENTS, LEDGERS } from "@/lib/chain/deployments";
import { FEATURES } from "@/lib/features";
import { TEST_MODE } from "@/components/layout/TestModeNotice";

// The contracts on Arbitrum Sepolia: the escrow that holds USDC, and the ledger that records each
// QRIS order. The escrow's claim window is short on purpose, so a demo runs to the end.
const ESCROW = DEPLOYMENTS[421614]?.escrow;
const LEDGER = LEDGERS[421614]?.ledger;
// The escrow on Arbitrum One, where orders paid through NEAR Intents lock real USDC (the team's own for now).
const MAINNET_ESCROW = DEPLOYMENTS[42161]?.escrow;
const TESTNET_WINDOW_MIN = Math.round((DEPLOYMENTS[421614]?.disputeWindow ?? 600) / 60);

// One ticket, followed from both sides: the buyer's order and the seller's listing are the
// same sale, so the numbers on the two tabs agree. Illustrative, and computed with the
// same fee rules checkout uses.
const FACE = 1_300_000;
const PRICE = 1_500_000;

// ---- Which side the page is explaining. Lives in the URL hash, so /how-it-works#selling
// can be linked from anywhere, and a plain link (or #coverage) opens on buying.
type Side = "buying" | "selling";
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  window.addEventListener("hashchange", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("hashchange", cb);
  };
};
const readSide = (): Side => (window.location.hash === "#selling" ? "selling" : "buying");
const writeSide = (s: Side) => {
  window.history.replaceState(null, "", s === "selling" ? "#selling" : window.location.pathname);
  listeners.forEach((l) => l());
};

function SideTabs({ side, onPick }: { side: Side; onPick: (s: Side) => void }) {
  const t = useT();
  const sides: { id: Side; label: string; Icon: typeof Wallet }[] = [
    { id: "buying", label: t("Buying a ticket", "Beli tiket"), Icon: Wallet },
    { id: "selling", label: t("Selling a ticket", "Jual tiket"), Icon: Tag },
  ];
  const at = sides.findIndex((s) => s.id === side);
  return (
    <div
      role="tablist"
      aria-label={t("Explain", "Jelaskan")}
      className="relative grid grid-cols-2 w-full max-w-md rounded-2xl border-2 border-primary-navy bg-neutral-white p-1"
      onKeyDown={(e) => {
        if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
        const other: Side = side === "buying" ? "selling" : "buying";
        onPick(other);
        e.currentTarget.querySelector<HTMLElement>(`#tab-${other}`)?.focus();
      }}
    >
      <span
        aria-hidden
        className="absolute top-1 bottom-1 left-1 w-[calc(50%-0.25rem)] rounded-xl bg-primary-navy transition-transform duration-500 ease-spring"
        style={{ transform: `translateX(${at * 100}%)` }}
      />
      {sides.map((s) => (
        <button
          key={s.id}
          role="tab"
          id={`tab-${s.id}`}
          aria-selected={side === s.id}
          aria-controls={`panel-${s.id}`}
          tabIndex={side === s.id ? 0 : -1}
          onClick={() => onPick(s.id)}
          className={cn(
            "relative z-10 flex items-center justify-center gap-2 h-11 rounded-xl font-semibold transition-colors duration-300 cursor-pointer",
            side === s.id ? "text-white" : "text-primary-navy hover:text-primary-navy-dark"
          )}
        >
          <s.Icon className="w-4 h-4" /> {s.label}
        </button>
      ))}
    </div>
  );
}

/** Ticket-shaped card for the example beside the steps. */
function ExampleCard({ label, children, stub }: { label: string; children: React.ReactNode; stub: React.ReactNode }) {
  const notch = "w-6 h-6 border border-primary-navy bg-neutral-white";
  return (
    <div className="relative rounded-3xl border border-primary-navy bg-neutral-white shadow-[5px_5px_0_#0D3B9A]">
      <div className="px-6 pt-5 pb-5">
        <div className="text-xs font-semibold text-neutral-gray">{label}</div>
        {children}
      </div>
      <div aria-hidden className="relative mx-6 border-t-2 border-dashed border-neutral-light-gray-1">
        <Notch side="left" className={`${notch} -left-[37px] -top-[11px]`} />
        <Notch side="right" className={`${notch} -right-[37px] -top-[11px]`} />
      </div>
      <div className="px-6 pt-5 pb-6 rounded-b-3xl bg-secondary-blue-extra">{stub}</div>
    </div>
  );
}

function Line({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-4 text-sm", strong ? "text-neutral-black font-semibold" : "text-neutral-gray")}>
      <span>{label}</span>
      <span className={cn("tabular-nums whitespace-nowrap", strong && "text-base text-primary-navy")}>{value}</span>
    </div>
  );
}

/** The status line in the stub. Keyed on the text, so each change eases in rather than snapping. */
function Status({ text, note, tone }: { text: string; note: string; tone: keyof typeof TONE_CHIP }) {
  return (
    <div key={text} className="lm-in">
      <span className={cn("inline-flex px-2.5 py-1 rounded-full text-xs font-semibold", TONE_CHIP[tone])}>{text}</span>
      <p className="text-sm text-neutral-gray mt-2 leading-relaxed min-h-[2.75rem]">{note}</p>
    </div>
  );
}

export default function HowItWorks() {
  const t = useT();
  const { formatIDR } = useFormatters();
  const side = useSyncExternalStore(subscribe, readSide, () => "buying" as Side);
  const panelRef = useRef<HTMLDivElement>(null);

  // Next changes the URL with pushState, which fires no hashchange, so a link to this page
  // from this page (the footer's #selling or #coverage) is caught on click instead.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href*='#']") as HTMLAnchorElement | null;
      if (!a) return;
      const url = new URL(a.href);
      if (url.pathname !== window.location.pathname) return;
      const next: Side = url.hash === "#selling" ? "selling" : "buying";
      if (next !== readSide()) writeSide(next);
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  const pick = (s: Side) => {
    if (s === side) return;
    writeSide(s);
    // Switching halfway down the page starts the other story from its top
    const top = (panelRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 160;
    if (window.scrollY > top) window.scrollTo({ top });
  };

  const fee = platformFee(PRICE);
  const total = PRICE + fee + MATERAI;
  const pct = Math.round((PRICE / FACE - 1) * 100);

  // ---------------- Buying
  const buySteps: Step[] = [
    {
      Icon: Search,
      title: t("Find a ticket", "Cari tiket"),
      body: t(
        `Every listing shows the tier, the price next to face value, and the checks it passed. Every price sits between ${FLOOR_PCT}% and ${CAP_PCT}% of face value.`,
        `Tiap listing menampilkan tier, harga di samping harga asli, dan pengecekan yang sudah dilewati. Tiap harga ada di antara ${FLOOR_PCT}% dan ${CAP_PCT}% harga asli.`
      ),
      state: t("Nothing paid yet", "Belum bayar apa-apa"),
      tone: "idle",
    },
    {
      Icon: QrCode,
      // The rupiah path only, as most buyers meet it; how a show abroad is paid in USDC is in the
      // "Two ways to pay" cards right after the steps (decision 3, UX review 5 Nov 2026).
      title: t("Pay with QRIS", "Bayar pakai QRIS"),
      body: t(
        FEATURES.eStamp
          ? "Pay in rupiah from any banking or e-wallet app. Xendit, our payment provider, holds the ticket price (in test mode for now) until the show, so the seller is not paid yet. The service fee and the e-stamp are shown before you pay."
          : "Pay in rupiah from any banking or e-wallet app. Xendit, our payment provider, holds the ticket price (in test mode for now) until the show, so the seller is not paid yet. The service fee is shown before you pay.",
        FEATURES.eStamp
          ? "Bayar dalam rupiah dari aplikasi bank atau e-wallet apa pun. Xendit, penyedia pembayaran kami, menahan harga tiketnya (untuk sekarang di mode uji) sampai acara, jadi penjual belum dibayar. Biaya layanan dan e-meterai tampil sebelum kamu bayar."
          : "Bayar dalam rupiah dari aplikasi bank atau e-wallet apa pun. Xendit, penyedia pembayaran kami, menahan harga tiketnya (untuk sekarang di mode uji) sampai acara, jadi penjual belum dibayar. Biaya layanan tampil sebelum kamu bayar."
      ) + (FEATURES.showcase ? t(" A show abroad is paid in USDC instead (below).", " Acara di luar negeri dibayar dengan USDC (di bawah).") : ""),
      state: t("Held in escrow", "Ditahan escrow"),
      tone: "held",
    },
    {
      Icon: FileText,
      title: t("Get the paperwork", "Terima dokumennya"),
      body: t(
        FEATURES.eStamp && FEATURES.sellerIdCard
          ? "A letter of authorisation, e-stamped and e-signed, ready to print straight away. If the venue checks ID, you can view the seller's ID card close to the show, with your name watermarked across it."
          : "A draft letter of authorisation with the order's details, ready to download. Where the venue checks names, the seller signs it on a Rp10,000 stamp and gives it to you with a copy of their ID card. Certified e-signatures and e-stamps come later.",
        FEATURES.eStamp && FEATURES.sellerIdCard
          ? "Surat kuasa ber-e-meterai dan TTE, langsung siap print. Kalau venue cek KTP, kamu bisa melihat KTP penjual mendekati acara, dengan namamu sebagai watermark."
          : "Draf surat kuasa berisi data pesanan, langsung bisa diunduh. Kalau venue mengecek nama, penjual menandatanganinya di atas meterai Rp10.000 dan menyerahkannya bersama fotokopi KTP-nya kepadamu. Tanda tangan elektronik tersertifikasi dan e-meterai menyusul."
      ),
      state: t("Still held", "Masih ditahan"),
      tone: "held",
    },
    {
      Icon: Flag,
      title: t("Go to the show", "Datang ke acara"),
      // Lummy's own door pass (components/tickets/EntryPass, docs/09 §8) is left out of this step
      // while no organiser scans it (decision 3b, UX review 5 Nov 2026; 8 Nov): the buyer's ticket
      // page explains it where it appears. The sentence this step carried, for when one does:
      //   "Lummy also has a pass a door can scan, which refuses a copy used before you and refunds you
      //    on the spot; no organiser uses it yet." / "Lummy juga punya pass yang bisa dipindai di pintu,
      //    yang menolak salinan yang dipakai lebih dulu dan langsung mengembalikan uangmu; belum ada
      //    penyelenggara yang memakainya."
      body: t(
        `Show your ticket at the door. Got in? You do nothing. Turned away? Take a photo there and file a claim within ${DISPUTE_WINDOW_H} hours of the show ending.`,
        `Tunjukkan tiketmu di pintu masuk. Berhasil masuk? Kamu tidak perlu apa-apa. Ditolak? Foto di sana dan ajukan klaim dalam ${DISPUTE_WINDOW_H} jam setelah acara selesai.`
      ),
      state: t(`${DISPUTE_WINDOW_H}h to raise a problem`, `${DISPUTE_WINDOW_H} jam untuk melapor`),
      tone: "open",
    },
    {
      Icon: Banknote,
      title: t("The seller is paid", "Penjual dibayar"),
      body: FEATURES.payouts
        ? t(
            `${DISPUTE_WINDOW_H} hours after the show, if nobody raised a problem, the escrow pays the seller by itself. Nobody has to approve it.`,
            `${DISPUTE_WINDOW_H} jam setelah acara, kalau tidak ada masalah, escrow membayar penjual dengan sendirinya. Tidak perlu persetujuan siapa pun.`
          )
        : t(
            // The USDC payout on chain is told in the "Two ways to pay" card (decision 3, 5 Nov 2026)
            `${DISPUTE_WINDOW_H} hours after the show, if nobody raised a problem, the money is released to the seller without anyone approving it. For now that release is recorded publicly, and bank payouts start with real money.`,
            `${DISPUTE_WINDOW_H} jam setelah acara, kalau tidak ada masalah, dananya dilepas untuk penjual tanpa perlu persetujuan siapa pun. Untuk sekarang pelepasan itu dicatat publik, dan pencairan ke rekening dimulai saat ada uang sungguhan.`
          ),
      state: FEATURES.payouts ? t("Paid to the seller", "Cair ke penjual") : t("Released to the seller", "Dilepas untuk penjual"),
      tone: "done",
    },
  ];
  const buyNotes = [
    t("You only pay once you have picked a listing.", "Kamu baru bayar setelah memilih listing."),
    t("The seller cannot touch it before the show is over.", "Penjual tidak bisa menyentuhnya sebelum acara selesai."),
    t("Documents in hand, money still waiting.", "Dokumen sudah di tangan, uang masih menunggu."),
    t("Any claim in this window stops the payout until it is settled.", "Klaim di masa ini menahan pencairan sampai diputus."),
    t("Silence means it went fine. The sale is done.", "Diam artinya lancar. Transaksi selesai."),
  ];
  const buyTrackAt = [-1, 1, 1, 2, 3];
  const buyTrack = [t("Paid", "Dibayar"), t("In escrow", "Di escrow"), t("Show over", "Acara selesai"), FEATURES.payouts ? t("Seller paid", "Penjual dibayar") : t("Released", "Dilepas")];

  // The show picks the rail (tasks/founder-house-usdc.md): crypto is no legal payment in
  // Indonesia, so shows there take rupiah, and shows abroad take USDC. Both run on test money.
  const rails = [
    {
      Icon: QrCode,
      title: t("Shows in Indonesia: QRIS", "Acara di Indonesia: QRIS"),
      body: t(
        `Any banking or e-wallet app can pay it, in rupiah. Xendit, a licensed payment company, holds the money until the show; each step is recorded publicly on Arbitrum. Service fee 5%, at least ${formatIDR(25_000)}. For now QRIS runs in Xendit's test mode, so no real money moves.`,
        `Aplikasi bank atau e-wallet apa pun bisa membayarnya, dalam rupiah. Xendit, perusahaan pembayaran berlisensi, memegang dananya sampai acara; tiap langkahnya tercatat publik di Arbitrum. Biaya layanan 5%, minimal ${formatIDR(25_000)}. Untuk sekarang QRIS berjalan di mode uji Xendit, jadi tidak ada uang sungguhan yang berpindah.`
      ),
    },
    {
      Icon: Wallet,
      title: t("Shows abroad: USDC", "Acara di luar negeri: USDC"),
      body: t(
        `Pay from your own wallet. You sign twice, Lummy pays the gas, and the USDC is locked in the escrow contract on Arbitrum, which releases it to the seller on chain once the claim window has passed. Holding something else on another chain? Through NEAR Intents the checkout takes 15 assets on 9 chains and delivers exactly the price into the same kind of escrow on Arbitrum One, in real USDC; that rail is open to the team's accounts only for now. Everyone else pays in test USDC on Arbitrum Sepolia: no real money, no service fee, and a claim window of ${TESTNET_WINDOW_MIN} minutes there instead of ${DISPUTE_WINDOW_H} hours.`,
        `Bayar dari wallet-mu sendiri. Kamu tanda tangan dua kali, gas dibayar Lummy, dan USDC-nya dikunci di kontrak escrow di Arbitrum, yang melepasnya untuk penjual di chain begitu masa klaim lewat. Pegang aset lain di chain lain? Lewat NEAR Intents, checkout menerima 15 aset di 9 chain dan mengantar tepat seharga tiket ke escrow yang sama jenisnya di Arbitrum One, dalam USDC sungguhan; jalur itu untuk sekarang hanya dibuka bagi akun tim. Yang lain membayar dengan USDC uji di Arbitrum Sepolia: bukan uang sungguhan, tanpa biaya layanan, dan masa klaimnya ${TESTNET_WINDOW_MIN} menit di sana, bukan ${DISPUTE_WINDOW_H} jam.`
      ),
    },
  ];

  const coverage: FaqItem[] = [
    {
      Icon: PackageX,
      q: t("What if the seller never hands it over?", "Kalau penjual tidak menyerahkan tiket?"),
      a: t(
        "Claim before the show. Our record of whether you opened the handover documents decides it, so there is nothing for you to prove.",
        "Klaim sebelum acara. Patokannya catatan kami soal kamu pernah membuka dokumen serah-terima atau belum, jadi kamu tidak perlu membuktikan apa-apa."
      ),
    },
    {
      Icon: XCircle,
      q: t("What if I am turned away at the gate?", "Kalau aku ditolak di gate?"),
      a: t(
        `File within ${DISPUTE_WINDOW_H} hours with a photo taken there. The time, the venue and the code on screen all have to match, so someone who walked in cannot claim. A person reviews it and decides.`,
        `Ajukan dalam ${DISPUTE_WINDOW_H} jam dengan foto yang diambil di sana. Waktu, venue, dan kode di layar harus cocok, jadi yang berhasil masuk tidak bisa mengklaim. Yang meninjau dan memutus tetap manusia, bukan mesin.`
      ),
    },
    {
      Icon: FileWarning,
      q: t("What if it is not the ticket that was listed?", "Kalau tiketnya beda dari listing?"),
      a: t(
        "Still got in on a lower tier? You get the difference back, not the full price.",
        "Tetap masuk dengan tier lebih rendah? Yang kembali selisihnya, bukan harga penuh."
      ),
    },
    {
      Icon: CalendarX,
      q: t("What if the organiser cancels?", "Kalau penyelenggara membatalkan?"),
      a: t(
        "Refunded automatically, service fee included. Nobody files anything and the seller is not penalised.",
        "Dikembalikan otomatis, termasuk biaya layanan. Tidak ada yang perlu mengajukan dan penjual tidak kena penalti."
      ),
    },
    {
      Icon: CalendarClock,
      q: t("What if the date moves?", "Kalau tanggalnya diundur?"),
      a: t(
        "Your ticket stays valid and the money stays held until the new date. If the new date does not work for you, take the refund.",
        "Tiketmu tetap berlaku dan dananya tetap ditahan sampai tanggal baru. Kalau tanggal barunya tidak cocok, ambil refund."
      ),
    },
    {
      Icon: Repeat,
      q: t("What if I cannot make it?", "Kalau aku berhalangan hadir?"),
      a: t(
        "That is not a refund, because the ticket works. Relist it before the show and get your money back from the next buyer.",
        "Itu bukan refund, karena tiketnya berfungsi. Jual lagi sebelum acara dan uangmu kembali dari pembeli berikutnya."
      ),
    },
    {
      Icon: Timer,
      q: t("And if nothing goes wrong?", "Kalau tidak ada masalah?"),
      a: t(
        FEATURES.payouts
          ? `You do nothing. ${DISPUTE_WINDOW_H} hours after the show, the seller is paid and the sale is closed.`
          : `You do nothing. ${DISPUTE_WINDOW_H} hours after the show, the money is released to the seller and the sale is closed.`,
        FEATURES.payouts
          ? `Kamu tidak perlu apa-apa. ${DISPUTE_WINDOW_H} jam setelah acara, penjual dibayar dan transaksi selesai.`
          : `Kamu tidak perlu apa-apa. ${DISPUTE_WINDOW_H} jam setelah acara, dananya dilepas untuk penjual dan transaksi selesai.`
      ),
    },
  ];

  // ---------------- Selling
  const sellSteps: Step[] = [
    {
      Icon: FileUp,
      title: t("Upload the PDF", "Upload PDF-nya"),
      body: t(
        FEATURES.sellerIdCard
          ? "Pick the event and tier, and Lummy reads every barcode in the PDF. If the venue checks ID, add a photo of your ID card too."
          : "Pick the event and tier, and Lummy reads every barcode in the PDF.",
        FEATURES.sellerIdCard
          ? "Pilih event dan kategorinya, lalu Lummy membaca semua barcode di PDF-nya. Kalau venue cek KTP, tambahkan juga foto KTP-mu."
          : "Pilih event dan kategorinya, lalu Lummy membaca semua barcode di PDF-nya."
      ),
      state: t("Reading the ticket", "Membaca tiket"),
      tone: "idle",
    },
    {
      Icon: ScanLine,
      title: t("It gets checked", "Tiketnya dicek"),
      body: t(
        `A barcode already sold on Lummy is blocked outright. The server also looks for signs the PDF was edited; a high score sends it to a person, it never rejects on its own. Listings made in the last ${LATE_LISTING_H} hours before a show are always seen by a person first.`,
        `Barcode yang pernah dijual di Lummy langsung diblokir. Server juga mencari jejak PDF yang diedit; skor tinggi dikirim ke manusia, bukan ditolak otomatis. Listing yang dibuat ${LATE_LISTING_H} jam terakhir sebelum acara selalu dilihat manusia dulu.`
      ),
      state: t("Checked", "Sudah dicek"),
      tone: "held",
    },
    {
      Icon: Tag,
      title: t("Set your price", "Pasang harga"),
      body: t(
        `Anywhere from ${FLOOR_PCT}% to ${CAP_PCT}% of face value, or lower where the organiser's terms set a lower ceiling; the show's page says so. Listing is free: the buyer pays the service fee on top, so the price you set is what you receive.`,
        `Bebas dari ${FLOOR_PCT}% sampai ${CAP_PCT}% harga asli, atau lebih rendah kalau aturan penyelenggaranya menetapkan batas sendiri; halaman acaranya menyebutnya. Pasang listing gratis: pembeli yang bayar biaya layanan, jadi harga yang kamu pasang itulah yang kamu terima.`
      ),
      state: t("Live, open to buyers", "Tayang untuk pembeli"),
      tone: "held",
    },
    {
      Icon: Lock,
      title: t("A buyer pays", "Pembeli membayar"),
      body: t(
        FEATURES.sellerIdCard
          ? "The money goes into escrow and the buyer gets the letter of authorisation straight away. Your ID card photo, if you added one, is stored encrypted, shown only close to the show with the buyer's name across it, and deleted after."
          : "The money goes into escrow and the buyer can download the draft letter of authorisation straight away. Where the venue checks names, you sign it on a Rp10,000 stamp and give it to the buyer with a copy of your ID card; Lummy does not store ID cards yet.",
        FEATURES.sellerIdCard
          ? "Uangnya masuk escrow dan pembeli langsung menerima surat kuasa. Foto KTP-mu, kalau ada, disimpan terenkripsi, hanya tampil mendekati acara dengan nama pembeli di atasnya, lalu dihapus setelahnya."
          : "Uangnya masuk escrow dan pembeli langsung bisa mengunduh draf surat kuasa. Kalau venue mengecek nama, kamu menandatanganinya di atas meterai Rp10.000 dan menyerahkannya ke pembeli bersama fotokopi KTP-mu; Lummy belum menyimpan KTP."
      ),
      state: t("Sold, held in escrow", "Terjual, ditahan escrow"),
      tone: "held",
    },
    {
      Icon: Landmark,
      title: t("You get paid", "Kamu dibayar"),
      // Until real money (FEATURES.payouts), a payout is an entry in the public ledger, not a transfer to a bank.
      body: FEATURES.payouts
        ? t(
            `${DISPUTE_WINDOW_H} hours after the show, if no claim stands, the escrow pays out to the bank account in your profile.`,
            `${DISPUTE_WINDOW_H} jam setelah acara, kalau tidak ada klaim yang terbukti, escrow mencairkan dana ke rekening di profilmu.`
          )
        : t(
            `${DISPUTE_WINDOW_H} hours after the show, if no claim stands, the escrow releases the money to you. Payouts to the bank account in your profile start when Lummy takes real money; until then a payout is a public record.`,
            `${DISPUTE_WINDOW_H} jam setelah acara, kalau tidak ada klaim yang terbukti, escrow melepas dananya untukmu. Pencairan ke rekening di profilmu dimulai saat Lummy menerima uang sungguhan; sampai saat itu, pencairan berupa catatan publik.`
          ),
      state: FEATURES.payouts ? t("Paid out", "Sudah cair") : t("Released to you", "Dilepas untukmu"),
      tone: "done",
    },
  ];
  const sellNotes = [
    t("Takes about a minute with the PDF in hand.", "Sekitar satu menit kalau PDF-nya sudah ada."),
    t("Most tickets go live straight away.", "Kebanyakan tiket langsung tayang."),
    t("Buyers see your price next to face value.", "Pembeli melihat hargamu di samping harga asli."),
    t("If the ticket does not work, the money goes back to the buyer, not to you.", "Kalau tiketnya tidak berfungsi, uangnya kembali ke pembeli, bukan ke kamu."),
    FEATURES.payouts
      ? t("The full price, to your bank account.", "Harga penuh, ke rekeningmu.")
      : t("The full price you set, on the public record.", "Harga penuh yang kamu pasang, di catatan publik."),
  ];
  const sellTrackAt = [0, 0, 1, 2, 3];
  const sellTrack = [
    t("Uploaded", "Diupload"),
    t("Live", "Tayang"),
    t("Sold", "Terjual"),
    FEATURES.payouts ? t("Paid out", "Cair") : t("Released", "Dilepas"),
  ];

  const sellFaq: FaqItem[] = [
    {
      Icon: Wallet,
      q: t("What does it cost me to list?", "Berapa biaya pasang listing?"),
      a: t(
        "Nothing. The buyer pays the service fee on top of your price, so you receive the full amount you set.",
        "Gratis. Pembeli membayar biaya layanan di atas hargamu, jadi kamu menerima penuh harga yang kamu pasang."
      ),
    },
    {
      Icon: Timer,
      q: t("Why am I only paid after the show?", "Kenapa baru dibayar setelah acara?"),
      a: t(
        "Because that is what lets a buyer trust a stranger's ticket, and it is why they will buy yours. Selling a fake ticket gets nobody paid.",
        "Karena itu yang membuat pembeli berani percaya tiket dari orang asing, dan itu alasan mereka mau membeli tiketmu. Menjual tiket palsu tidak membuat siapa pun dibayar."
      ),
    },
    {
      Icon: XCircle,
      q: t("A buyer says they were turned away. Now what?", "Pembeli bilang ditolak di gate. Terus?"),
      a: t(
        "You see the claim and their photo in your dashboard, and you can answer with your own evidence. The photo has to match the time, the venue and your ticket's code. A person decides; without evidence that holds up, you are paid.",
        "Kamu melihat klaim dan fotonya di dasbor, dan bisa menjawab dengan buktimu sendiri. Fotonya harus cocok dengan waktu, venue, dan kode tiketmu. Yang memutus tetap manusia; tanpa bukti yang kuat, kamu tetap dibayar."
      ),
    },
    {
      Icon: CalendarX,
      q: t("What if the show is cancelled or moved?", "Kalau acaranya batal atau diundur?"),
      a: t(
        "Cancelled: the buyer is refunded automatically and you are not penalised. Moved: the payout moves with the new date, and if that date does not work for the buyer, they can take a refund instead. No penalty for you either way.",
        "Batal: pembeli dikembalikan otomatis dan kamu tidak kena penalti. Diundur: pencairan ikut tanggal baru, dan kalau tanggal itu tidak cocok untuk pembeli, pembeli boleh ambil refund. Dua-duanya tanpa penalti untukmu."
      ),
    },
    {
      Icon: ShieldAlert,
      q: t("What if a ticket I sold does not work?", "Kalau tiket yang kujual tidak berfungsi?"),
      // Charged only once collection is built (FEATURES.sellerPenalty), not when real payouts start
      a: FEATURES.sellerPenalty
        ? t(
            `You lose the sale and are charged ${SELLER_PENALTY_PCT}% of the price, so selling a ticket that does not work never pays.`,
            `Penjualan batal dan kamu dikenai ${SELLER_PENALTY_PCT}% dari harga, jadi menjual tiket yang tidak berfungsi tidak pernah untung.`
          )
        : FEATURES.payouts
          ? t(
              `You lose the sale and owe a penalty of ${SELLER_PENALTY_PCT}% of the price, so selling a ticket that does not work never pays. Lummy records the penalty on the claim but does not collect it yet.`,
              `Penjualan batal dan kamu kena penalti ${SELLER_PENALTY_PCT}% dari harga, jadi menjual tiket yang tidak berfungsi tidak pernah untung. Lummy mencatat penaltinya di klaim, tapi belum menagihnya.`
            )
          : t(
              `You lose the sale and owe a penalty of ${SELLER_PENALTY_PCT}% of the price, so selling a ticket that does not work never pays. While Lummy runs on test money, the penalty is shown, not charged.`,
              `Penjualan batal dan kamu kena penalti ${SELLER_PENALTY_PCT}% dari harga, jadi menjual tiket yang tidak berfungsi tidak pernah untung. Selama Lummy memakai uang uji, penaltinya ditampilkan, tidak ditagih.`
            ),
    },
  ];

  const checks = [
    {
      Icon: ScanLine,
      title: t("Every ticket is read", "Tiap tiket dibaca"),
      // NEAR AI reads only for the team, and only while the hackathon showcase is on (FEATURES.showcase).
      body: FEATURES.showcase
        ? t(
            "The server reads each barcode and checks how the PDF was made and changed. A suspicious file goes to a person; the machine never decides alone. With a real PDF, an AI model reads its text after names and numbers are taken out, and fills in the show and tier for you to check: Claude (Anthropic's AI), or a model inside NEAR AI's Trusted Execution Environment, where the read leaves a signed receipt anyone can check.",
            "Server membaca tiap barcode dan memeriksa cara PDF dibuat dan diubah. File yang mencurigakan dikirim ke manusia, mesin tidak memutus sendiri. Untuk PDF asli, model AI membaca teksnya setelah nama dan nomor dibuang, lalu mengisi acara dan kategorinya untuk kamu cek: Claude (AI dari Anthropic), atau model di dalam Trusted Execution Environment NEAR AI, yang pembacaannya meninggalkan bukti bertanda tangan yang bisa dicek siapa pun."
          )
        : t("The server reads each barcode and checks how the PDF was made and changed. A suspicious file goes to a person; the machine never decides alone. With a real PDF, an AI model reads its text after names and numbers are taken out, and fills in the show and tier for you to check: Claude (Anthropic's AI).", "Server membaca tiap barcode dan memeriksa cara PDF dibuat dan diubah. File yang mencurigakan dikirim ke manusia, mesin tidak memutus sendiri. Untuk PDF asli, model AI membaca teksnya setelah nama dan nomor dibuang, lalu mengisi acara dan kategorinya untuk kamu cek: Claude (AI dari Anthropic)."),
    },
    {
      Icon: Lock,
      title: t("One barcode, one sale", "Satu barcode, satu penjualan"),
      body: t(
        "A barcode that has been sold on Lummy before is blocked outright. That check is exact, not a guess.",
        "Barcode yang pernah dijual di Lummy langsung diblokir. Pengecekannya pasti, bukan tebakan."
      ),
    },
    {
      Icon: TrendingUp,
      title: t(`Priced ${FLOOR_PCT}% to ${CAP_PCT}% of face value`, `Harga ${FLOOR_PCT}% sampai ${CAP_PCT}% harga asli`),
      body: t(
        "No listing can ask more than one and a half times face value, or less than half of it.",
        "Tidak ada listing yang boleh lebih dari satu setengah kali harga asli, atau kurang dari separuhnya."
      ),
    },
    // Only while the public ledger runs (FEATURES.ledger): with it off, nothing new is recorded there.
    ...(FEATURES.ledger
      ? [
          {
            Icon: Eye,
            title: t("Open to checking", "Bisa dicek"),
            body: t(
              "Whether money is held, released or refunded is recorded publicly on Arbitrum. You can check it yourself.",
              "Status dana (ditahan, cair, dikembalikan) tercatat publik di Arbitrum. Kamu bisa cek sendiri."
            ),
          },
        ]
      : []),
  ];

  const buyAside = (i: number) => (
    <ExampleCard
      label={t("Example order", "Contoh pesanan")}
      stub={
        <>
          <div className="text-xs font-semibold text-neutral-gray mb-2">{t("Where the money is", "Posisi uangnya")}</div>
          <Status text={buySteps[i].state} note={buyNotes[i]} tone={buySteps[i].tone} />
          <div className="mt-4"><MiniTrack stops={buyTrack} at={buyTrackAt[i]} /></div>
        </>
      }
    >
      <div className="mt-1 font-semibold text-lg text-neutral-black">{t("CAT 1 · 1 ticket", "CAT 1 · 1 tiket")}</div>
      <div className="mt-4 flex flex-col gap-2">
        <Line label={t("Ticket price", "Harga tiket")} value={formatIDR(PRICE)} />
        <Line label={t("Service fee (5%, min. Rp25,000)", "Biaya layanan (5%, min. Rp25.000)")} value={formatIDR(fee)} />
        {MATERAI > 0 && <Line label={t("e-stamp + e-signature", "e-Meterai + TTE")} value={formatIDR(MATERAI)} />}
        <div className="border-t border-neutral-light-gray-1 pt-2 mt-1">
          <Line label={t("You pay", "Kamu bayar")} value={formatIDR(total)} strong />
        </div>
      </div>
      <p className="mt-3 text-xs text-neutral-gray">
        {t("Only the ticket price sits in escrow. The fees are charged separately at checkout.", "Yang masuk escrow hanya harga tiketnya. Biaya-biayanya ditagih terpisah saat checkout.")}
      </p>
    </ExampleCard>
  );

  const sellAside = (i: number) => (
    <ExampleCard
      label={t("Example listing", "Contoh listing")}
      stub={
        <>
          <div className="text-xs font-semibold text-neutral-gray mb-2">{t("Status", "Status")}</div>
          <Status text={sellSteps[i].state} note={sellNotes[i]} tone={sellSteps[i].tone} />
          <div className="mt-4"><MiniTrack stops={sellTrack} at={sellTrackAt[i]} /></div>
        </>
      }
    >
      <div className="mt-1 font-semibold text-lg text-neutral-black">{t("CAT 1 · 1 ticket", "CAT 1 · 1 tiket")}</div>
      <div className="mt-4 flex flex-col gap-2">
        <Line label={t("Face value", "Harga asli")} value={formatIDR(FACE)} />
        <Line
          label={t(`Allowed range (${FLOOR_PCT} to ${CAP_PCT}%)`, `Rentang harga (${FLOOR_PCT} sampai ${CAP_PCT}%)`)}
          value={`${formatIDR(Math.round((FACE * FLOOR_PCT) / 100)).replace("Rp", "")} ${t("to", "sampai")} ${formatIDR(Math.round((FACE * CAP_PCT) / 100)).replace("Rp", "")}`}
        />
        <Line label={t(`Your price (+${pct}%)`, `Hargamu (+${pct}%)`)} value={formatIDR(PRICE)} />
        <Line label={t("Listing fee", "Biaya listing")} value={t("Free", "Gratis")} />
        <div className="border-t border-neutral-light-gray-1 pt-2 mt-1">
          <Line label={t("You receive", "Kamu terima")} value={formatIDR(PRICE)} strong />
        </div>
      </div>
    </ExampleCard>
  );

  return (
    <div className="pb-10">
      <section className="relative overflow-hidden bg-hero-gradient pt-28 pb-14">
        <div
          aria-hidden
          className="absolute inset-0 bg-[radial-gradient(#0F45B31f_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent_85%)]"
        />
        <div className="relative max-w-3xl mx-auto px-5 text-center flex flex-col items-center">
          <Image src="/assets/brand/maskot-menunggu-tanpa-bayangan.svg" alt="" width={152} height={130} priority className="mb-1 lm-in" />
          <h1 className="font-fredoka font-semibold leading-[1.05] text-4xl md:text-6xl tracking-tight">
            <span className="lm-line text-neutral-black"><span>{t("Your money waits", "Uangmu menunggu")}</span></span>
            <span className="lm-line text-primary-navy"><span style={{ "--i": 1 } as React.CSSProperties}>{t("until the show is over.", "sampai acara selesai.")}</span></span>
          </h1>
          <p className="lm-in text-lg text-neutral-gray mt-5 max-w-xl" style={{ "--d": "240ms" } as React.CSSProperties}>
            {t(
              "That one rule is what makes buying from a stranger safer. Here is every step, from either side of the sale.",
              "Satu aturan itu yang membuat beli dari orang asing jadi lebih aman. Ini tiap langkahnya, dari dua sisi transaksi."
            )}
          </p>
        </div>
      </section>

      {/* Stays under the navbar, so either story is one tap away at any point */}
      <div className={cn("sticky z-30 -mt-7 px-5 flex justify-center pointer-events-none", TEST_MODE ? "top-[104px]" : "top-20")}>
        <div className="pointer-events-auto w-full max-w-md rounded-[20px] shadow-lummy">
          <SideTabs side={side} onPick={pick} />
        </div>
      </div>

      <div ref={panelRef} id={side === "selling" ? "selling" : undefined} className="scroll-mt-40">
        {side === "buying" ? (
          <div role="tabpanel" id="panel-buying" aria-labelledby="tab-buying" key="buying" className="lm-page">
            <section className="max-w-6xl mx-auto px-5 lg:px-10 mt-14">
              <div className="max-w-2xl mb-10">
                <h2 className="font-bold text-2xl md:text-3xl text-neutral-black">{t("From checkout to the show", "Dari checkout sampai acara")}</h2>
                <p className="text-neutral-gray mt-2">
                  {t("Five steps. You only act in two of them.", "Lima langkah. Kamu cuma perlu bertindak di dua.")}
                </p>
              </div>
              <StepTimeline steps={buySteps} aside={buyAside} />
            </section>

            {/* Mobile has no side card, so the costs get their own block */}
            <section className="lg:hidden max-w-6xl mx-auto px-5 mt-12">{buyAside(1)}</section>

            {/* QRIS and USDC side by side: with the shows abroad off (FEATURES.showcase), QRIS is the only way. */}
            {FEATURES.showcase && (
            <section data-pay-rails className="max-w-6xl mx-auto px-5 lg:px-10 mt-20 lg:mt-6">
              <div data-reveal className="max-w-2xl">
                <h2 className="font-bold text-2xl md:text-3xl text-neutral-black">{t("Two ways to pay", "Dua cara bayar")}</h2>
                <p className="text-neutral-gray mt-2">
                  {t(
                    "Where the show is decides how you pay. For the public, both run on test money for now.",
                    "Lokasi acara menentukan cara bayarnya. Untuk umum, dua-duanya masih memakai uang uji."
                  )}
                </p>
              </div>
              <div data-reveal="stagger" className="grid sm:grid-cols-2 gap-5 mt-8">
                {rails.map((r) => (
                  <TicketFeature key={r.title} Icon={r.Icon} title={r.title} body={r.body} />
                ))}
              </div>
              {/* The two things built at NEAR HACKATHON live on their own page; this one only points there. */}
              <p data-near-link className="mt-5 text-sm text-neutral-gray">
                {t("Built at NEAR HACKATHON: ", "Dibuat di NEAR HACKATHON: ")}
                <Link href="/near" className="text-primary-navy font-medium">
                  {t("pay from any chain, and a ticket check you can verify", "bayar dari chain mana pun, dan cek tiket yang bisa kamu verifikasi")}
                </Link>
              </p>
            </section>
            )}

            <section id="coverage" className="max-w-6xl mx-auto px-5 lg:px-10 mt-20 scroll-mt-40">
              <div className="grid lg:grid-cols-[320px_minmax(0,1fr)] gap-8 lg:gap-16">
                <div data-reveal>
                  <h2 className="font-bold text-2xl md:text-3xl text-neutral-black">{t("What if something goes wrong?", "Kalau ada yang tidak beres?")}</h2>
                  <p className="text-neutral-gray mt-2">
                    {t(
                      "Each case has one path, and each path names what decides it. Nothing ends in \"contact support\".",
                      "Tiap kasus punya satu jalur, dan tiap jalur menyebut apa yang menentukannya. Tidak ada yang berakhir di \"hubungi CS\"."
                    )}
                  </p>
                </div>
                <Faq items={coverage} defaultOpen={1} />
              </div>
            </section>
          </div>
        ) : (
          <div role="tabpanel" id="panel-selling" aria-labelledby="tab-selling" key="selling" className="lm-page">
            <section className="max-w-6xl mx-auto px-5 lg:px-10 mt-14">
              <div className="max-w-2xl mb-10">
                <h2 className="font-bold text-2xl md:text-3xl text-neutral-black">{t("From PDF to payout", "Dari PDF sampai cair")}</h2>
                <p className="text-neutral-gray mt-2">
                  {t("List in a few minutes. Get paid once the show has happened.", "Pasang dalam beberapa menit. Dibayar setelah acaranya berlangsung.")}
                </p>
              </div>
              <StepTimeline steps={sellSteps} aside={sellAside} />
            </section>

            <section className="lg:hidden max-w-6xl mx-auto px-5 mt-12">{sellAside(2)}</section>

            <section className="max-w-6xl mx-auto px-5 lg:px-10 mt-20 lg:mt-6">
              <div className="grid lg:grid-cols-[320px_minmax(0,1fr)] gap-8 lg:gap-16">
                <div data-reveal>
                  <h2 className="font-bold text-2xl md:text-3xl text-neutral-black">{t("Good to know before you list", "Perlu tahu sebelum jualan")}</h2>
                  <p className="text-neutral-gray mt-2">
                    {t("The rules are the same for every seller, and they are the reason buyers trust you.", "Aturannya sama untuk semua penjual, dan itu alasan pembeli percaya padamu.")}
                  </p>
                </div>
                <Faq items={sellFaq} />
              </div>
            </section>
          </div>
        )}
      </div>

      <section className="max-w-6xl mx-auto px-5 lg:px-10 mt-20">
        <div data-reveal className="max-w-2xl">
          <h2 className="font-bold text-2xl md:text-3xl text-neutral-black">{t("Checked before it goes on sale", "Dicek sebelum dijual")}</h2>
          <p className="text-neutral-gray mt-2">{t("What protects both sides of every sale.", "Yang melindungi kedua sisi di tiap transaksi.")}</p>
        </div>
        <div data-reveal="stagger" className="grid sm:grid-cols-2 gap-5 mt-8">
          {checks.map((c) => (
            <TicketFeature key={c.title} Icon={c.Icon} title={c.title} body={c.body} />
          ))}
        </div>
        {/* "Open to checking" holds only if the reader can get there in one tap. */}
        {FEATURES.showcase && (ESCROW || LEDGER) && (
          <p data-audit-links className="mt-5 text-sm text-neutral-gray flex flex-wrap gap-x-5 gap-y-2">
            <span>{t("Check it yourself on Arbiscan:", "Cek sendiri di Arbiscan:")}</span>
            {ESCROW && (
              <a href={explorerAddr(ESCROW)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary-navy font-medium">
                {t("LummyEscrow, holding USDC", "LummyEscrow, yang menahan USDC")} <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {LEDGER && (
              <a href={explorerAddr(LEDGER)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary-navy font-medium">
                {t("LummyLedger, recording QRIS orders", "LummyLedger, yang mencatat pesanan QRIS")} <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            {MAINNET_ESCROW && (
              <a href={`https://arbiscan.io/address/${MAINNET_ESCROW}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-primary-navy font-medium">
                {t("LummyEscrow on Arbitrum One (real USDC, the team's own orders)", "LummyEscrow di Arbitrum One (USDC sungguhan, pesanan tim sendiri)")} <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <Link href="/proof" data-proof-link className="inline-flex items-center gap-1 text-primary-navy font-medium">
              {t("Every order in that escrow", "Semua pesanan di escrow itu")}
            </Link>
          </p>
        )}
      </section>

      <section data-reveal className="max-w-6xl mx-auto px-5 lg:px-10 mt-20">
        <TicketBand>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-5 text-center sm:text-left">
            <div>
              <h2 className="text-2xl md:text-3xl font-bold">
                {side === "buying" ? t("Now go find your ticket", "Sekarang tinggal cari tiketnya") : t("Got a ticket you can't use?", "Punya tiket yang gak kepakai?")}
              </h2>
              <p className="text-white mt-1">
                {side === "buying"
                  ? t("Every listing on Lummy works the way this page says.", "Tiap listing di Lummy bekerja seperti yang tertulis di halaman ini.")
                  : t("Upload the PDF and it is live in minutes.", "Upload PDF-nya dan tayang dalam hitungan menit.")}
              </p>
            </div>
            <Button.SecondaryLink href={side === "buying" ? "/events" : "/sell"} className="flex items-center gap-2 text-nowrap">
              {side === "buying" ? t("Browse events", "Jelajah event") : t("Sell a ticket", "Jual tiket")} <ArrowRight className="w-4 h-4" />
            </Button.SecondaryLink>
          </div>
        </TicketBand>
      </section>
    </div>
  );
}

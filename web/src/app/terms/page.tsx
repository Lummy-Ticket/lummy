"use client";

// The rules of the marketplace, in the words of the policy the app already enforces (docs/01,
// "Kebijakan sengketa & refund"; lib/mock/escrow.ts). Change the rules and this page together.
// A draft until counsel has reviewed it.
import { CONTROLLER, LegalPage, type LegalSection } from "@/components/legal/LegalPage";
import { DEPLOYMENTS } from "@/lib/chain/deployments";
import { FEATURES } from "@/lib/features";
import { DISPUTE_WINDOW_H, PENALTY_NOTE, SELLER_PENALTY_PCT } from "@/lib/mock";

/** The testnet escrow's claim window, in minutes: short on purpose, so a demo runs to the end. */
const TESTNET_WINDOW_MIN = Math.round((DEPLOYMENTS[421614]?.disputeWindow ?? 600) / 60);

const sections: LegalSection[] = [
  {
    title: { en: "Who you are dealing with", id: "Dengan siapa kamu bertransaksi" },
    body: [
      CONTROLLER,
      {
        en: "Lummy stands between buyer and seller. The money is held until the show is over, by our licensed payment provider for QRIS" + (FEATURES.showcase ? " or by the escrow contract for USDC" : "") + ", and released as these terms say. The ticket is sold by the seller, not by Lummy, and Lummy is not the organiser.",
        id: "Lummy berdiri di antara pembeli dan penjual. Uangnya ditahan sampai acara selesai, oleh penyedia pembayaran berlisensi kami untuk QRIS" + (FEATURES.showcase ? " atau oleh kontrak escrow untuk USDC" : "") + ", lalu dicairkan sesuai ketentuan ini. Tiketnya dijual penjual, bukan Lummy, dan Lummy bukan penyelenggara acara.",
      },
    ],
  },
  {
    title: { en: "Who can use Lummy", id: "Siapa yang boleh memakai Lummy" },
    body: [
      {
        en: "You must be 18 or older to buy or sell on Lummy. We may close an account that belongs to someone younger.",
        id: "Kamu harus berusia 18 tahun ke atas untuk membeli atau menjual di Lummy. Kami boleh menutup akun milik orang yang lebih muda.",
      },
    ],
  },
  {
    title: { en: "This is a beta", id: "Ini masih beta" },
    body: [
      {
        en: FEATURES.showcase
          ? "Payments are simulated: QRIS in Xendit's test mode, or test USDC on the Arbitrum Sepolia test network, neither of which has money value. Nothing you do here moves real money, and penalties below are shown as they would apply, not charged."
          : "Payments are simulated: QRIS in Xendit's test mode, which has no money value. Nothing you do here moves real money, and penalties below are shown as they would apply, not charged.",
        id: FEATURES.showcase
          ? "Pembayaran masih simulasi: QRIS di mode uji Xendit, atau USDC uji di jaringan uji Arbitrum Sepolia, yang dua-duanya tidak bernilai uang. Tidak ada yang kamu lakukan di sini yang memindahkan uang sungguhan, dan penalti di bawah ditampilkan sebagaimana nanti berlaku, tidak ditagihkan."
          : "Pembayaran masih simulasi: QRIS di mode uji Xendit, yang tidak bernilai uang. Tidak ada yang kamu lakukan di sini yang memindahkan uang sungguhan, dan penalti di bawah ditampilkan sebagaimana nanti berlaku, tidak ditagihkan.",
      },
    ],
  },
  {
    title: { en: "Selling", id: "Menjual" },
    list: [
      { en: "Only sell a ticket that is yours to sell. Each show page says what its organiser allows; shows that forbid resale cannot be listed.", id: "Jual hanya tiket yang memang berhak kamu jual. Halaman tiap acara menyebut aturan penyelenggaranya; acara yang melarang dijual ulang tidak bisa dipasang." },
      { en: "The price must be between 50% and 150% of face value, or under the lower ceiling a show's page states where its organiser's terms set one.", id: "Harga harus 50% sampai 150% dari harga asli, atau di bawah batas yang lebih rendah yang disebut halaman acara kalau aturan penyelenggaranya menetapkan begitu." },
      { en: "We read every barcode in the PDF. A barcode already held by another listing is refused, and an edited-looking file or a listing close to the show waits for a person to look at it.", id: "Kami membaca setiap barcode di PDF. Barcode yang sudah dipegang listing lain ditolak, dan file yang tampak diedit atau listing yang dekat dengan acara menunggu dicek manusia." },
      { en: "The buyer receives the whole file you upload. Selling the same ticket elsewhere as well is fraud.", id: "Pembeli menerima seluruh file yang kamu upload. Menjual tiket yang sama di tempat lain juga adalah penipuan." },
      { en: "You are paid after the show, once the claim window has passed without a claim, or as a decision says.", id: "Kamu dibayar setelah acara, begitu masa klaim lewat tanpa klaim, atau sesuai putusan." },
    ],
  },
  {
    title: { en: "Buying", id: "Membeli" },
    list: [
      FEATURES.eStamp
        ? { en: "You pay the ticket price plus a service fee (5%, at least Rp25,000) and the e-stamp duty, all shown before you pay. The ticket price is held; the fee is not.", id: "Kamu membayar harga tiket ditambah biaya layanan (5%, minimal Rp25.000) dan bea e-meterai, semuanya terlihat sebelum bayar. Harga tiket ditahan; biaya layanan tidak." }
        : { en: "You pay the ticket price plus a service fee (5%, at least Rp25,000), both shown before you pay. The ticket price is held; the fee is not.", id: "Kamu membayar harga tiket ditambah biaya layanan (5%, minimal Rp25.000), keduanya terlihat sebelum bayar. Harga tiket ditahan; biaya layanan tidak." },
      // lib/orders/create (priceOf) and lib/payments/usdc: no fee in USDC while it runs on testnet.
      // Shows abroad are listed only while the hackathon showcase is on (FEATURES.showcase).
      ...(FEATURES.showcase ? [{ en: "A show abroad is paid differently: in test USDC from your own wallet on the Arbitrum Sepolia test network, with no service fee while it runs there. You sign the payment in your wallet; Lummy sends the transaction and pays its network fee. A refund goes back to the wallet that paid.", id: "Acara luar negeri dibayar dengan cara lain: dengan USDC uji dari wallet-mu sendiri di jaringan uji Arbitrum Sepolia, tanpa biaya layanan selama masih berjalan di sana. Kamu menandatangani pembayarannya di wallet-mu; Lummy yang mengirim transaksinya dan membayar biaya jaringannya. Refund kembali ke wallet yang membayar." }] : []),
      ...(FEATURES.eStamp
        ? []
        : [{ en: "Where the venue checks names, Lummy gives you a draft letter of authorisation with the order's details. The seller signs it on a Rp10,000 stamp and gives it to you with a copy of their ID card. Lummy does not sign it, add an e-stamp or store ID cards yet.", id: "Kalau venue mengecek nama, Lummy memberimu draf surat kuasa berisi data pesanan. Penjual menandatanganinya di atas meterai Rp10.000 dan menyerahkannya kepadamu bersama fotokopi KTP-nya. Lummy belum menandatanganinya, membubuhkan e-meterai, atau menyimpan KTP." }]),
      // api/orders/[id]/ticket: while every payment is simulated, the buyer gets a stand-in, never the seller's file.
      FEATURES.payouts
        ? { en: "The ticket file and the handover documents are yours as soon as you pay. When you first open the ticket file is recorded, since it answers a \"never handed over\" claim.", id: "File tiket dan dokumen serah terima jadi milikmu begitu kamu bayar. Kapan kamu pertama membuka file tiket dicatat, karena itu yang menjawab klaim \"tidak diserahkan\"." }
        : { en: "During the beta every payment is simulated, so the ticket file you open is a stand-in with the order's details and no barcode, not the seller's ticket. The handover documents are yours once the order is placed, and when you first open the file is recorded.", id: "Selama beta semua pembayaran simulasi, jadi file tiket yang kamu buka adalah file pengganti berisi data pesanan tanpa barcode, bukan tiket penjual. Dokumen serah terima jadi milikmu begitu pesanan dibuat, dan kapan kamu pertama membuka filenya dicatat." },
      { en: "Without the organiser on board we cannot promise you get in. What we promise is the money back when you are turned away and can show it.", id: "Tanpa kerja sama penyelenggara, kami tidak bisa menjamin kamu masuk. Yang kami janjikan: uang kembali kalau kamu ditolak dan bisa membuktikannya." },
    ],
  },
  {
    title: { en: "When something goes wrong", id: "Kalau ada masalah" },
    list: [
      {
        en: `Silence settles it: ${DISPUTE_WINDOW_H} hours after the show with no claim, the seller is paid automatically.${FEATURES.showcase ? ` An order paid through the escrow on the test network gets ${TESTNET_WINDOW_MIN} minutes instead, so a demo can run to the end; in production it is ${DISPUTE_WINDOW_H} hours too.` : ""}`,
        id: `Diam berarti beres: ${DISPUTE_WINDOW_H} jam setelah acara tanpa klaim, penjual dibayar otomatis.${FEATURES.showcase ? ` Pesanan yang dibayar lewat escrow di jaringan uji cuma dapat ${TESTNET_WINDOW_MIN} menit, supaya demonya bisa diikuti sampai selesai; di produksi tetap ${DISPUTE_WINDOW_H} jam.` : ""}`,
      },
      { en: "A claim needs evidence recorded at the time, such as a photo of the gate scanner, filed within the window. The seller may answer before staff decide.", id: "Klaim butuh bukti yang direkam saat kejadian, misalnya foto layar scanner gate, diajukan dalam masa klaim. Penjual boleh menjawab sebelum staf memutus." },
      // lib/gate/server.ts (refundAtGate): the gate's own record decides, at once.
      {
        en: "At a door where Lummy's own scanner checks passes, a buyer's pass refused because the ticket already went in on another copy is proof in itself: the order is refunded in full on the spot and the seller is charged the penalty, with no claim for the seller to answer.",
        id: "Di pintu yang memakai pemindai Lummy sendiri, pass pembeli yang ditolak karena tiketnya sudah masuk lewat salinan lain sudah menjadi bukti: pesanan langsung direfund penuh dan penjual dikenai penalti, tanpa klaim yang perlu dijawab penjual.",
      },
      { en: "Not going is not a refund case: resell the ticket before the show instead.", id: "Tidak jadi datang bukan alasan refund: jual lagi tiketnya sebelum acara." },
      { en: "A cancelled show is refunded in full, fee included, without anyone filing. A postponed show: keep the ticket for the new date, or take the money back, fee included, until the new show starts.", id: "Acara batal direfund penuh, termasuk biaya layanan, tanpa perlu mengajukan apa pun. Acara diundur: pakai tiketnya di tanggal baru, atau ambil uangmu kembali, termasuk biaya layanan, selama acara barunya belum mulai." },
      // lib/mock/escrow.ts (penaltyFor, availableReasons): any ruling for the buyer costs the seller the
      // penalty, except a refusal over the name, which a buyer can only claim when the seller staged an
      // ID card for the gate (FEATURES.sellerIdCard). Change the rule and this line together.
      {
        en: `A seller whose ticket fails loses the sale and gets a penalty of ${SELLER_PENALTY_PCT}% of what is refunded to the buyer${PENALTY_NOTE.en}. The one exception is a genuine ticket refused at the gate over the name after the seller staged their ID card for the gate: the buyer is refunded and the seller pays no penalty.${
          FEATURES.sellerIdCard ? "" : " Sellers cannot stage an ID card yet, so for now a refusal over the name counts as a failed ticket."
        }`,
        id: `Penjual yang tiketnya gagal kehilangan penjualannya dan kena penalti ${SELLER_PENALTY_PCT}% dari nilai yang direfund ke pembeli${PENALTY_NOTE.id}. Satu-satunya pengecualian: tiket asli yang ditolak gate karena nama, padahal penjual sudah menyiapkan KTP-nya untuk gate. Pembeli tetap direfund dan penjual tidak kena penalti.${
          FEATURES.sellerIdCard ? "" : " Penjual belum bisa menyiapkan KTP, jadi untuk sekarang penolakan karena nama dihitung sebagai tiket gagal."
        }`,
      },
    ],
  },
  {
    title: { en: "Not allowed", id: "Yang dilarang" },
    list: [
      { en: "Edited or fake tickets, false claims, or evidence that is not what it says.", id: "Tiket editan atau palsu, klaim palsu, atau bukti yang tidak sesuai kenyataan." },
      { en: "Someone else's account or someone else's personal data.", id: "Memakai akun orang lain atau data pribadi orang lain." },
    ],
    after: [{ en: "We may hold listings, refuse claims, or close accounts that do these.", id: "Kami boleh menahan listing, menolak klaim, atau menutup akun yang melakukannya." }],
  },
  {
    title: { en: "Your data", id: "Datamu" },
    body: [{ en: "How we handle personal data is on the privacy policy page, which is part of these terms.", id: "Cara kami menangani data pribadi ada di halaman kebijakan privasi, yang menjadi bagian dari ketentuan ini." }],
  },
  {
    title: { en: "The rest", id: "Lain-lain" },
    body: [
      // Where to write is under the last section, on this page and the privacy policy alike.
      {
        en: "These terms follow Indonesian law. They have not yet been reviewed by a lawyer and will be before Lummy takes real payments; when they change, the date at the top changes.",
        id: "Ketentuan ini mengikuti hukum Indonesia. Ketentuan ini belum ditinjau penasihat hukum, dan akan ditinjau sebelum Lummy menerima pembayaran sungguhan; kalau berubah, tanggal di atas ikut berubah.",
      },
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title={{ en: "Terms of use", id: "Syarat dan ketentuan" }}
      effective={{ en: "7 Nov 2026", id: "7 Nov 2026" }}
      intro={{
        en: "The rules of buying and selling on Lummy Ticket. They are the same rules the app enforces.",
        id: "Aturan jual beli di Lummy Ticket. Isinya sama dengan aturan yang dijalankan aplikasinya.",
      }}
      sections={sections}
    />
  );
}

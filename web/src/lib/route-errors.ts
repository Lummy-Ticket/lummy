// Route errors are written in Indonesian, the language most visitors read, and every page is in both
// languages, so a route sends its error twice: `error` in Indonesian and, where this table has it,
// `error_en` in English, and the page shows the visitor's language (UX review 5 Nov 2026, decision 6:
// checkout, payments and orders first, then listings and the ticket reader). One table rather than a
// second argument at every call: a message the table lacks still reaches the visitor, in Indonesian,
// and live:check fails on any literal message in those routes that has no English here. Messages
// from the database are English already and pass through as they are. No server code here, so the
// browser imports it too.

const EXACT: Record<string, string> = {
  // Every route
  "database belum tersambung di server ini": "the database is not connected on this server",
  "khusus staf": "staff only",
  "cuma staf": "staff only",
  "masuk dulu": "sign in first",
  "masuk dulu untuk membeli": "sign in to buy",
  "masuk dulu untuk menjual": "sign in to sell",
  "masuk dulu untuk memeriksa tiket": "sign in to check a ticket",
  "masuk dulu untuk mengisi dari tiket": "sign in to fill the form from a ticket",
  "aksi tidak dikenal": "unknown action",
  "demo key salah atau belum diisi": "the demo key is wrong or missing",
  // Buying (api/orders, lib/orders/create)
  "listing tidak dikenal": "unknown listing",
  "pembayaran sekarang lewat QRIS: muat ulang halaman checkout": "payment is by QRIS now: reload the checkout page",
  "beli tanpa bayar sudah ditutup karena pembayaran sungguhan: bayar lewat QRIS": "buying without paying is closed now that payments are real: pay by QRIS",
  "tiketnya baru saja dibeli orang lain, atau jumlahnya tidak tersedia": "someone else just bought these tickets, or that many are not available",
  "listing ini sudah tidak dijual": "this listing is no longer for sale",
  "tidak bisa membeli listing sendiri": "you cannot buy your own listing",
  "acara untuk listing ini tidak ditemukan": "the show for this listing was not found",
  "acara ini dibatalkan": "this show was cancelled",
  "penjualan ditutup karena acaranya sudah dimulai": "sales closed because the show has started",
  "penyelenggara acara ini melarang tiketnya dijual ulang": "this show's organiser does not allow its tickets to be resold",
  // An order (api/orders/[id] and its files)
  "pesanan tidak ditemukan": "order not found",
  "cuma pembeli dan penjual yang bisa melampirkan bukti": "only the buyer and the seller can attach proof",
  "bukti tidak bisa dilampirkan ke pesanan ini sekarang": "proof cannot be attached to this order now",
  "kirim foto JPEG, PNG, atau WebP": "send a JPEG, PNG or WebP photo",
  "foto lebih dari 10 MB": "the photo is over 10 MB",
  "cuma pembeli yang membuka dokumen serah-terima": "only the buyer opens the handover documents",
  "dokumen tidak dikenal": "unknown document",
  "cuma pembeli yang bisa mengajukan klaim": "only the buyer can file a claim",
  "klaim sudah tidak bisa diajukan untuk pesanan ini": "a claim can no longer be filed for this order",
  "alasan ini tidak bisa dipakai sekarang": "this reason cannot be used now",
  "cuma pembeli dan penjual yang bisa menjawab klaim": "only the buyer and the seller can answer a claim",
  "klaim ini sudah tidak terbuka": "this claim is no longer open",
  "jawabanmu sudah masuk": "your answer is already in",
  "tulis jawabannya dulu": "write your answer first",
  "lampiran tidak dikenal": "unknown attachment",
  "cuma staf yang bisa memutus": "only staff can decide",
  "staf tidak bisa memutus klaim di pesanannya sendiri": "staff cannot decide a claim on their own order",
  "tidak ada klaim terbuka di pesanan ini": "there is no open claim on this order",
  "putusan ini tidak tersedia untuk klaim ini": "this decision is not available for this claim",
  "klaim ini baru saja diputus": "this claim was just decided",
  "cuma pembeli yang bisa memilih refund": "only the buyer can choose a refund",
  "refund karena acara diundur tidak tersedia untuk pesanan ini": "a refund for a postponed show is not available for this order",
  "pesanan ini baru saja berubah": "this order just changed",
  "pesanan ini tidak punya file tiket": "this order has no ticket file",
  "pesanan ini sudah direfund, jadi file tiketnya ditutup": "this order was refunded, so its ticket file is closed",
  "file tiketnya tidak ditemukan": "the ticket file was not found",
  "tidak ada foto bukti dari pihak ini": "there is no claim photo from this side",
  // Payments (api/payments, lib/payments/checkout)
  "pembayaran QRIS belum aktif di server ini": "QRIS payment is not on yet on this server",
  "pembayaran tidak ditemukan": "payment not found",
  "pembayaran ini sudah selesai": "this payment is already complete",
  "pembayaran gagal dimulai, coba lagi": "the payment could not be started, try again",
  "status pembayaran gagal dibaca": "the payment status could not be read",
  "hanya pembeli yang bisa mengubah pembayaran ini": "only the buyer can change this payment",
  "simulasi cuma ada di mode test": "simulating a payment only works in test mode",
  "listing contoh tidak dijual dengan uang sungguhan": "sample listings are not sold for real money",
  "masih ada pembayaran lain yang berjalan; selesaikan atau batalkan dulu": "another payment is still open; finish or cancel it first",
  // Selling (api/listings) and the ticket reader (api/tickets)
  "form tidak terbaca": "the form could not be read",
  "kirim file PDF tiketnya": "send the ticket's PDF file",
  "acara atau kategori tidak dikenal": "unknown show or category",
  "harga harus rupiah utuh": "the price must be in whole rupiah",
  "isi nama pemesan asli seperti tercetak di tiket": "type the original buyer's name as printed on the ticket",
  "pemeriksaan tiket belum aktif di server ini": "ticket checking is not on yet on this server",
  "pemeriksaan tiket gagal, coba lagi": "the ticket check failed, try again",
  "upload PDF tiketnya; tiket contoh tidak dipakai lagi": "upload the ticket's PDF; sample tickets are not used any more",
  "pilih salah satu tiket contoh": "pick one of the sample tickets",
  "acara tidak ditemukan": "show not found",
  "kategori ini bukan milik acara itu": "this category is not one of that show's",
  "acara ini sudah dimulai atau dibatalkan": "this show has started or was cancelled",
  "listing tidak ditemukan": "listing not found",
  "cuma staf yang bisa meninjau listing": "only staff can review listings",
  "staf tidak bisa meninjau listingnya sendiri": "staff cannot review their own listing",
  "cuma penjualnya yang bisa menarik listing ini": "only its seller can withdraw this listing",
  "ada pembeli yang sedang membayar listing ini; coba lagi setelah 20 menit": "a buyer is paying for this listing right now; try again after 20 minutes",
  "status listing ini sudah berubah": "this listing's status already changed",
  "cuma staf yang boleh membuka file tiket": "only staff may open ticket files",
  "listing ini tidak punya file tiket": "this listing has no ticket file",
  "link file gagal dibuat": "the file link could not be made",
  "link foto gagal dibuat": "the photo link could not be made",
  "akses file gagal dicatat, coba lagi": "opening the file could not be recorded; try again",
  "isi otomatis belum aktif di server ini": "filling from the ticket is not on yet on this server",
  "ketik dulu nama pemesan asli, supaya ikut dibuang sebelum tiketnya dibaca": "type the original buyer's name first, so it is taken out before the ticket is read",
  "isi otomatis gagal, isi sendiri ya": "filling from the ticket failed; please fill it in yourself",
  "barcode ini sudah pernah dijual di Lummy, jadi listing diblokir": "this barcode was already sold on Lummy, so the listing is blocked",
  "file ini bukan PDF": "this file is not a PDF",
  "PDF ini dikunci kata sandi, upload versi tanpa kata sandi dari penyelenggara": "this PDF is locked with a password; upload the organiser's copy without one",
  "PDF ini tidak bisa dibaca": "this PDF cannot be read",
  // Staff tools (api/admin)
  "cuma staf yang bisa mengirim email uji": "only staff can send a test email",
  "nomor pembayaran tidak dikenal": "unknown payment number",
  "pembayaran ini tidak sedang menunggu refund": "this payment is not waiting for a refund",
  // Notifications and alerts (api/notifications, api/alerts)
  "notifikasi tidak dikenal": "unknown notification",
  "notifikasi tidak ditemukan": "notification not found",
  // Demo accounts (api/demo)
  "akun demo tidak tersedia di server ini": "demo accounts are not available on this server",
  "persona tidak dikenal": "unknown persona",
  "akun demo staf tidak dibuka di lummy.id": "the staff demo account is not open on lummy.id",
  // Shows (api/events) and show requests (api/events/requests)
  "cuma staf yang bisa mencatat perubahan acara": "only staff can record a change to a show",
  "tempel link resmi template surat kuasa dari penyelenggara (https://...)": "paste the organiser's official link to the authorisation letter template (https://...)",
  "tempel koordinat dari Google Maps (misalnya -6.21858, 106.80251) atau tautan Maps-nya": "paste the coordinates from Google Maps (for example -6.21858, 106.80251) or its Maps link",
  "titik itu di luar Indonesia; lat dan lng mungkin tertukar": "that point is outside Indonesia; lat and lng may be swapped",
  "tanggal barunya tidak terbaca": "the new date could not be read",
  "acara ini sudah dibatalkan": "this show was already cancelled",
  "jadwal cuma bisa dimundurkan, tidak dimajukan": "a show can only be moved later, not earlier",
  "tanggal barunya sudah lewat": "the new date has already passed",
  "tanggal barunya terlalu jauh": "the new date is too far ahead",
  "cuma staf yang bisa memutus pengajuan acara": "only staff can decide on a show request",
  "pengajuan tidak ditemukan": "request not found",
  "pengajuan ini sudah diputus": "this request was already decided",
  "riset AI belum aktif di server ini": "AI research is not set up on this server",
  "riset AI belum selesai tepat waktu, coba lagi sebentar": "AI research did not finish in time, try again shortly",
  "riset AI tidak memberi jawaban yang bisa dipakai, coba lagi atau cek manual": "AI research gave no usable answer; try again or check by hand",
  "tulis alasannya untuk penjual": "write the reason for the seller",
  "aturan nama tidak dikenal; kalau S&K melarang resale, tolak pengajuannya": "unknown name rule; if the terms forbid resale, reject the request",
  "batas harga harus 100 sampai 150 persen harga asli": "the price cap must be 100 to 150 percent of face value",
  "link template surat kuasa harus link resmi https://": "the authorisation letter template must be an official https:// link",
  "acaranya sudah lewat, jadi tidak bisa masuk katalog": "the show is over, so it cannot go in the catalogue",
  "antrean ini khusus staf": "this queue is for staff only",
  "acara ini sudah kamu ajukan dan masih menunggu": "you already asked for this show and it is still waiting",
  // The gate at the door (api/gate)
  "cuma staf yang menjaga gate": "only staff work the gate",
  "acara tidak dikenal": "unknown show",
  "acara ini dibatalkan, gate-nya tutup": "this show was cancelled, so its gate is closed",
  "pesanan tidak dikenal": "unknown order",
  "kode kosong atau terlalu panjang": "the code is empty or too long",
  // The testers' feedback form (api/feedback, lib/feedback)
  "jawaban belum lengkap: isi semua pertanyaan bertanda bintang": "the answers are not complete: fill in every question marked with a star",
  "link rekaman harus diawali https://": "the recording link must start with https://",
  // The payout account (api/profile/payout)
  "permintaan ini bukan dari halaman Lummy": "this request did not come from a Lummy page",
  "bank tidak dikenal": "unknown bank",
  "nomor rekening 6 sampai 20 angka": "the account number is 6 to 20 digits",
  "akun tidak ditemukan": "account not found",
  // Attempt limits (lib/rate.ts)
  "terlalu banyak pemeriksaan tiket dalam 10 menit terakhir, coba lagi sebentar lagi": "too many ticket checks in the last 10 minutes; try again in a moment",
  "terlalu sering, coba lagi beberapa menit lagi": "too often; try again in a few minutes",
  "sudah terlalu banyak upload foto hari ini, coba lagi besok": "too many photo uploads today; try again tomorrow",
  "riset AI hari ini sudah mencapai batas, coba lagi besok": "today's AI research allowance is used up; try again tomorrow",
};

// Messages that carry a number or a reason in them.
const PATTERNS: [RegExp, string][] = [
  [/^jumlah tiket 1 sampai (\d+)$/, "1 to $1 tickets"],
  [/^selama pembayaran masih simulasi, satu akun paling banyak punya (\d+) pesanan berjalan$/, "while payments are simulated, one account can have at most $1 orders in progress"],
  [/^selama pembayaran masih mode test, satu akun paling banyak punya (\d+) pesanan berjalan$/, "while payments are in test mode, one account can have at most $1 orders in progress"],
  [/^foto bukti gagal dibaca: ([\s\S]*)$/, "the claim photo could not be read: $1"],
  [/^QRIS paling banyak (\S+) per pembayaran, sedangkan totalnya (\S+)\. Kurangi jumlah tiketnya\.$/, "QRIS takes at most $1 per payment, and the total is $2. Buy fewer tickets."],
  [/^terlalu banyak percobaan bayar dalam (\d+) menit terakhir; coba lagi sebentar lagi$/, "too many payment attempts in the last $1 minutes; try again in a moment"],
  [/^QRIS gagal dibuat: ([\s\S]*)$/, "the QRIS could not be created: $1"],
  [/^satu akun paling banyak punya (\d+) listing yang tayang atau direview$/, "one account can have at most $1 listings live or in review"],
  [/^satu listing paling banyak (\d+) tiket, pisahkan PDF-nya$/, "one listing holds at most $1 tickets; split the PDF"],
  [/^harga harus di antara 50% dan (\d+)% harga asli$/, "the price must be between 50% and $1% of face value"],
  [/^file tiket gagal disimpan: ([\s\S]*)$/, "the ticket file could not be stored: $1"],
  [/^file tiket dihapus (\d+) hari setelah acara, karena memuat data pribadi$/, "ticket files are deleted $1 days after the show, as they hold personal data"],
  [/^foto bukti dihapus (\d+) hari setelah klaim diputus, karena memuat data pribadi$/, "claim photos are deleted $1 days after the claim is decided, as they hold personal data"],
  [/^file lebih dari (\d+) MB$/, "the file is over $1 MB"],
  [/^email uji tidak terkirim: ([\s\S]*)$/, "the test email was not sent: $1"],
  [/^satu akun paling banyak mengikuti (\d+) acara atau kategori$/, "one account can follow at most $1 shows or categories"],
  [/^kamu sudah punya (\d+) pengajuan yang menunggu; tunggu staf memutusnya dulu$/, "you already have $1 requests waiting; wait for staff to decide them first"],
  [/^paling banyak (\d+) pengajuan dalam sehari; coba lagi besok$/, "at most $1 requests a day; try again tomorrow"],
  [/^demi keamanan, masuk ulang dulu: rekening hanya bisa diganti dalam (\d+) menit setelah masuk$/, "for your safety, sign in again first: the payout account can only be changed within $1 minutes of signing in"],
];

/** The English of a route's Indonesian error, or undefined when this table does not have it. */
export function englishFor(error: string): string | undefined {
  if (Object.prototype.hasOwnProperty.call(EXACT, error)) return EXACT[error];
  for (const [re, en] of PATTERNS) if (re.test(error)) return error.replace(re, en);
  return undefined;
}

/** The body a route sends for an error: the Indonesian, and the English where there is one. */
export const errorBody = (error: string) => ({ error, error_en: englishFor(error) });

/**
 * In the browser: an error body in the page's language. The page keeps <html lang> in step with the
 * language switch (lib/i18n.ts), so an English page shows the English where the route sent it.
 */
export function routeErrorText(json: { error?: unknown; error_en?: unknown }, status: number): string {
  const english = typeof document !== "undefined" && document.documentElement.lang === "en";
  if (english && typeof json.error_en === "string" && json.error_en) return json.error_en;
  return typeof json.error === "string" && json.error ? json.error : `HTTP ${status}`;
}

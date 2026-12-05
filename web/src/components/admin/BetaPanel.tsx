"use client";

// The beta at a glance for staff (tasks 11.7): what accounts did in each of the last four weeks,
// from /api/admin/metrics. Read at the weekly meeting; nothing here tracks a visitor.
import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Flag, Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { BetaMetrics, GoNoGo, MetricRow } from "@/lib/admin/metrics";
import { FEATURES } from "@/lib/features";
import { useT } from "@/lib/i18n";
import { useUser } from "@/lib/mock";

/**
 * One test email to the staff member's own address over the server's mail settings
 * (api/admin/email-test), so the SMTP credentials in Vercel are proven before the emails flag goes on
 * (tasks 11.3), and again whenever the mailbox password changes.
 */
function EmailTest() {
  const t = useT();
  const email = useUser((s) => s.user?.email ?? "");
  const [busy, setBusy] = useState(false);
  const send = async () => {
    setBusy(true);
    try {
      const r = await fetch("/api/admin/email-test", { method: "POST" });
      const body = (await r.json().catch(() => ({}))) as { error?: string; to?: string };
      if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`);
      toast.success(
        t(
          `Sent to ${body.to}. Check it is in the inbox, not spam, and in Gmail open "Show original": SPF, DKIM and DMARC should say PASS.`,
          `Terkirim ke ${body.to}. Cek masuk ke kotak masuk, bukan spam, lalu di Gmail buka "Show original": SPF, DKIM, dan DMARC harus PASS.`
        ),
        { duration: 10_000 }
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e), { duration: 10_000 });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div data-email-test className="bg-neutral-white rounded-3xl border border-neutral-light-gray-1 p-5 mt-4 flex flex-col sm:flex-row sm:items-center gap-4">
      <div className="flex-1 min-w-0 text-sm">
        <div className="font-semibold text-neutral-black flex items-center gap-2">
          <Mail className="w-4 h-4 text-primary-navy" />
          {FEATURES.emails ? t("Notification emails: on", "Email notifikasi: menyala") : t("Notification emails: off", "Email notifikasi: belum menyala")}
        </div>
        <p className="text-neutral-gray mt-1">
          {t(
            `Send one test email to ${email || "your address"} through the server's mail settings, to check the password in Vercel before turning emails on, or after it changes.`,
            `Kirim satu email uji ke ${email || "alamatmu"} lewat setelan email di server, untuk memastikan password di Vercel benar sebelum email dinyalakan, atau setelah password-nya diganti.`
          )}
        </p>
      </div>
      <Button.Ghost data-email-test-send className="text-sm shrink-0" disabled={busy} onClick={() => void send()}>
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
        {t("Send me a test email", "Kirim email uji ke saya")}
      </Button.Ghost>
    </div>
  );
}

/** The launch's go/no-go: real-money orders that went the whole way, against the target and the date. */
function GoNoGoCard({ g }: { g: GoNoGo }) {
  const t = useT();
  // One reading of the clock per mount, as the seller page does.
  const [now] = useState(() => Date.now());
  const daysLeft = Math.ceil((Date.parse(`${g.deadline}T23:59:59+07:00`) - now) / 86_400_000);
  const met = g.done >= g.target;
  return (
    <div data-go-no-go className={`bg-neutral-white rounded-3xl border p-5 mb-4 ${met ? "border-secondary-green-dark" : "border-neutral-light-gray-1"}`}>
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <div className="font-semibold text-neutral-black flex items-center gap-2">
            <Flag className="w-4 h-4 text-primary-navy" /> {t("Go/no-go: real-money orders, end to end", "Go/no-go: pesanan uang asli, end-to-end")}
          </div>
          <p className="text-sm text-neutral-gray mt-1">
            {t(
              `Paid with real money by someone outside the team, and paid out to the seller after the show. The launch needs ${g.target} by ${g.deadline}${daysLeft >= 0 ? ` (${daysLeft} days left)` : ""}. Test-mode orders never count.`,
              `Dibayar dengan uang asli oleh orang di luar tim, lalu dicairkan ke penjual setelah acara. Launch butuh ${g.target} paling lambat ${g.deadline}${daysLeft >= 0 ? ` (sisa ${daysLeft} hari)` : ""}. Pesanan mode uji tidak pernah dihitung.`
            )}
          </p>
        </div>
        <div className="text-3xl font-bold tabular-nums text-neutral-black" data-go-no-go-done>
          {g.done}<span className="text-neutral-gray text-lg font-normal"> / {g.target}</span>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-neutral-gray tabular-nums">
        <span>{t(`Still held: ${g.open}`, `Masih ditahan: ${g.open}`)}</span>
        <span>{t(`Refunded: ${g.refunded}`, `Direfund: ${g.refunded}`)}</span>
        <span>{t(`Test mode, whole way (not counted): ${g.testDone}`, `Mode uji, sampai cair (tidak dihitung): ${g.testDone}`)}</span>
      </div>
    </div>
  );
}

const LABEL: Record<MetricRow["key"], { en: string; id: string }> = {
  accounts: { en: "New accounts", id: "Akun baru" },
  listings: { en: "Listings posted", id: "Listing dipasang" },
  held: { en: "  of which held for review", id: "  di antaranya ditahan untuk review" },
  requests: { en: "Show requests", id: "Pengajuan acara" },
  orders: { en: "Orders", id: "Pesanan" },
  claims: { en: "Claims", id: "Klaim" },
};

export function BetaPanel() {
  const t = useT();
  const [data, setData] = useState<BetaMetrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    // Cancelled with the effect (lib/fetch-json); the body is read either way, for its error.
    const ctrl = new AbortController();
    fetch("/api/admin/metrics", { signal: ctrl.signal })
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`);
        return body as BetaMetrics;
      })
      .then(
        (d) => !ctrl.signal.aborted && setData(d),
        (e) => !ctrl.signal.aborted && setError(e instanceof Error ? e.message : String(e))
      );
    return () => ctrl.abort();
  }, []);

  if (error) return (<><p className="text-sm text-secondary-pink-dark">{error}</p><EmailTest /></>);
  if (!data) return (<><p className="text-sm text-neutral-gray flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> {t("Counting...", "Menghitung...")}</p><EmailTest /></>);

  const heads = [t("This week", "Minggu ini"), t("Last week", "Minggu lalu"), t("2 weeks ago", "2 minggu lalu"), t("3 weeks ago", "3 minggu lalu"), t("All time", "Total")];
  return (
    <>
    <GoNoGoCard g={data.goNoGo} />
    <div data-beta-metrics className="bg-neutral-white rounded-3xl border border-neutral-light-gray-1 p-5 overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-xs text-neutral-gray text-right">
            <th className="text-left font-normal pb-2">{t("Rolling weeks, newest first", "Per 7 hari, terbaru di kiri")}</th>
            {heads.map((h) => <th key={h} className="font-normal pb-2 pl-4 whitespace-nowrap">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {data.rows.map((r) => (
            <tr key={r.key} data-metric={r.key} className="border-t border-neutral-light-gray-1">
              <td className={`py-2 whitespace-pre ${r.key === "held" ? "text-neutral-gray" : "text-neutral-black"}`}>{t(LABEL[r.key].en, LABEL[r.key].id)}</td>
              {r.weeks.map((n, i) => <td key={i} className="py-2 pl-4 text-right">{n}</td>)}
              <td className="py-2 pl-4 text-right font-semibold">{r.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-neutral-gray mt-3">
        {data.reviewHours === null
          ? t("No held listing has been cleared yet.", "Belum ada listing ditahan yang selesai dicek.")
          : t(`A held listing waits ${data.reviewHours} hours for a person, on average (target: 24).`, `Listing yang ditahan rata-rata menunggu ${data.reviewHours} jam untuk dicek orang (target: 24).`)}{" "}
        {t("Demo accounts are left out; the team's own accounts count.", "Akun demo tidak dihitung; akun tim ikut terhitung.")}
      </p>
    </div>
    <EmailTest />
    </>
  );
}

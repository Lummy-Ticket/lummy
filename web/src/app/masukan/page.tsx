"use client";

// The beta testers' feedback form (lib/feedback.ts): one answer per account, saved by the server
// (api/feedback) and read by staff in Admin, Beta tab. A tester can come back and change it.
import { useEffect, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { CheckCircle2, Loader2, MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PageContainer } from "@/components/layout/PageContainer";
import { PageGate } from "@/components/layout/PageGate";
import { CONTACT_EMAIL } from "@/components/legal/LegalPage";
import { useAccessGuard } from "@/lib/access";
import { CHANNELS, FEE_VIEW, LONG_TEXT, ROLES, SCAMMED, SHORT_TEXT, WOULD_USE, type FeedbackAnswers, type Option } from "@/lib/feedback";
import { useT } from "@/lib/i18n";
import { useUser } from "@/lib/mock";
import { routeErrorText } from "@/lib/route-errors";

type Draft = Partial<FeedbackAnswers>;

function Question({ n, title, hint, required, children }: { n: number; title: string; hint?: string; required?: boolean; children: React.ReactNode }) {
  return (
    <fieldset className="bg-neutral-white rounded-3xl border border-neutral-light-gray-1 p-5 md:p-6">
      <legend className="sr-only">{title}</legend>
      <p className="font-semibold text-neutral-black" aria-hidden>
        <span className="text-lummy-500 mr-2">{n}.</span>
        {title}
        {required && <span className="text-secondary-pink-dark"> *</span>}
      </p>
      {hint && <p className="text-xs text-neutral-gray mt-1">{hint}</p>}
      <div className="mt-3">{children}</div>
    </fieldset>
  );
}

function Pills<T extends string>({ options, value, onChange, multi }: { options: readonly Option<T>[]; value: T | T[] | undefined; onChange: (v: T) => void; multi?: boolean }) {
  const t = useT();
  const on = (v: T) => (multi ? Array.isArray(value) && value.includes(v) : value === v);
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role={multi ? "checkbox" : "radio"}
          aria-checked={on(o.value)}
          onClick={() => onChange(o.value)}
          className={`rounded-full border px-4 py-2 text-sm transition ${on(o.value) ? "bg-primary-navy border-primary-navy text-white" : "bg-neutral-white border-neutral-light-gray-1 text-neutral-black hover:border-lummy-500"}`}
        >
          {t(o.en, o.id)}
        </button>
      ))}
    </div>
  );
}

function Scale({ value, onChange, low, high }: { value: number | undefined; onChange: (v: number) => void; low: string; high: string }) {
  return (
    <div>
      <div className="flex gap-2" role="radiogroup">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            onClick={() => onChange(n)}
            className={`w-11 h-11 rounded-xl border text-base font-semibold transition ${value === n ? "bg-primary-navy border-primary-navy text-white" : "bg-neutral-white border-neutral-light-gray-1 text-neutral-black hover:border-lummy-500"}`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="flex justify-between text-xs text-neutral-gray mt-1.5 max-w-[17rem]">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}

function Text({ value, onChange, max, rows = 3, placeholder }: { value: string | undefined; onChange: (v: string) => void; max: number; rows?: number; placeholder?: string }) {
  const field = "w-full rounded-xl border border-neutral-light-gray-1 px-4 py-3 text-sm text-neutral-black outline-none focus:border-lummy-500";
  return rows === 1 ? (
    <input value={value ?? ""} onChange={(e) => onChange(e.target.value)} maxLength={max} placeholder={placeholder} className={field} />
  ) : (
    <textarea value={value ?? ""} onChange={(e) => onChange(e.target.value)} maxLength={max} rows={rows} placeholder={placeholder} className={field} />
  );
}

export default function FeedbackPage() {
  const t = useT();
  const ready = useAccessGuard("account");
  const account = useUser((s) => !!s.user?.account);
  const [draft, setDraft] = useState<Draft>({ channels: [] });
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [sending, setSending] = useState(false);
  const set = <K extends keyof FeedbackAnswers>(k: K, v: FeedbackAnswers[K]) => setDraft((d) => ({ ...d, [k]: v }));

  // An account's earlier answers come back, so a second visit edits them.
  useEffect(() => {
    if (!ready || !account) return;
    const ctrl = new AbortController();
    fetch("/api/feedback", { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((body: { answers: FeedbackAnswers | null; updatedAt: string | null } | null) => {
        if (ctrl.signal.aborted) return;
        if (body?.answers) setDraft(body.answers);
        if (body?.updatedAt) setSavedAt(body.updatedAt);
        setLoaded(true);
      })
      .catch(() => !ctrl.signal.aborted && setLoaded(true));
    return () => ctrl.abort();
  }, [ready, account]);

  if (!ready) return <PageGate />;

  if (!account) {
    return (
      <PageContainer width="form">
        <h1 className="text-2xl md:text-3xl font-bold text-neutral-black">{t("Beta feedback", "Masukan beta")}</h1>
        <p className="text-neutral-gray mt-3">
          {t(
            "The form is for testers signed in with their own email, so we can match your answers to what you tried. ",
            "Formulir ini untuk tester yang masuk dengan email sendiri, supaya jawabanmu bisa kami cocokkan dengan yang kamu coba. "
          )}
          <Link href="/login?next=/masukan" className="text-primary-navy font-medium">{t("Sign in with your email", "Masuk dengan email")}</Link>
          {t(`, or write to ${CONTACT_EMAIL}.`, `, atau tulis ke ${CONTACT_EMAIL}.`)}
        </p>
      </PageContainer>
    );
  }

  const send = async () => {
    setSending(true);
    try {
      const r = await fetch("/api/feedback", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(draft) });
      const body = (await r.json().catch(() => ({}))) as { error?: string; error_en?: string; updatedAt?: string };
      if (!r.ok) throw new Error(routeErrorText(body, r.status));
      setSavedAt(body.updatedAt ?? new Date().toISOString());
      toast.success(t("Thank you! Your answers are saved.", "Terima kasih! Jawabanmu tersimpan."));
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e), { duration: 8000 });
    } finally {
      setSending(false);
    }
  };

  // From the latest answers, not this render's: two quick taps both count.
  const toggleChannel = (v: FeedbackAnswers["channels"][number]) =>
    setDraft((d) => {
      const now = d.channels ?? [];
      return { ...d, channels: now.includes(v) ? now.filter((c) => c !== v) : [...now, v] };
    });

  return (
    <PageContainer width="form" className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl md:text-3xl font-bold text-neutral-black flex items-center gap-2">
          <MessageSquareText className="w-6 h-6 text-lummy-500" /> {t("Beta feedback", "Masukan beta")}
        </h1>
        <p className="text-neutral-gray mt-2 text-sm">
          {t(
            "About five minutes. Tell us what was confusing, slow or broken, even small things. Only the Lummy team reads it.",
            "Sekitar lima menit. Ceritakan yang membingungkan, lambat, atau rusak, walaupun kecil. Hanya tim Lummy yang membacanya."
          )}
        </p>
        {savedAt && (
          <p data-feedback-saved className="mt-3 flex items-center gap-2 rounded-2xl bg-secondary-green-soft text-secondary-green-dark text-sm px-4 py-3">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {t("Your answers are saved. You can change them and save again.", "Jawabanmu sudah tersimpan. Kamu bisa mengubahnya dan menyimpan lagi.")}
          </p>
        )}
      </div>

      {!loaded ? (
        <p className="text-sm text-neutral-gray flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> {t("Loading...", "Memuat...")}</p>
      ) : (
        <form className="flex flex-col gap-4" noValidate onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <Question n={1} title={t("What did you try?", "Kamu mencoba sebagai apa?")} required>
            <Pills options={ROLES} value={draft.role} onChange={(v) => set("role", v)} />
          </Question>
          <Question n={2} title={t("Your phone and browser", "HP dan browser yang dipakai")} hint={t("For example: iPhone 13, Safari", "Misalnya: iPhone 13, Safari")} required>
            <Text value={draft.device} onChange={(v) => set("device", v)} max={SHORT_TEXT} rows={1} />
          </Question>
          <Question n={3} title={t("How easy was signing in?", "Seberapa mudah masuk ke Lummy?")} required>
            <Scale value={draft.easeSignIn} onChange={(v) => set("easeSignIn", v)} low={t("Very hard", "Sangat sulit")} high={t("Very easy", "Sangat mudah")} />
          </Question>
          <Question n={4} title={t("How easy was listing or buying a ticket?", "Seberapa mudah memasang atau membeli tiket?")} required>
            <Scale value={draft.easeTask} onChange={(v) => set("easeTask", v)} low={t("Very hard", "Sangat sulit")} high={t("Very easy", "Sangat mudah")} />
          </Question>
          <Question n={5} title={t("What was most confusing?", "Bagian mana yang paling membingungkan?")}>
            <Text value={draft.confusing} onChange={(v) => set("confusing", v)} max={LONG_TEXT} />
          </Question>
          <Question n={6} title={t("Did anything break or get stuck?", "Ada yang error atau macet?")} hint={t("Which page, and roughly when.", "Di halaman apa, dan kira-kira jam berapa.")}>
            <Text value={draft.problems} onChange={(v) => set("problems", v)} max={LONG_TEXT} />
          </Question>
          <Question n={7} title={t("How sure are you that your money is safe on Lummy?", "Seberapa yakin kamu uangmu aman di Lummy?")} required>
            <Scale value={draft.trust} onChange={(v) => set("trust", v)} low={t("Not at all", "Tidak yakin")} high={t("Fully", "Sangat yakin")} />
            <div className="mt-3">
              <Text value={draft.trustWhy} onChange={(v) => set("trustWhy", v)} max={LONG_TEXT} rows={2} placeholder={t("Why?", "Kenapa?")} />
            </div>
          </Question>
          <Question n={8} title={t("Where do you usually buy or sell resale tickets?", "Biasanya beli atau jual tiket resale lewat mana?")} hint={t("Pick all that apply.", "Boleh pilih lebih dari satu.")} required>
            <Pills options={CHANNELS} value={draft.channels} onChange={toggleChannel} multi />
          </Question>
          <Question n={9} title={t("Have you ever been scammed buying a resale ticket?", "Pernah tertipu atau hampir tertipu saat beli tiket resale?")} required>
            <Pills options={SCAMMED} value={draft.scammed} onChange={(v) => set("scammed", v)} />
          </Question>
          <Question n={10} title={t("Once real money is on, would you use Lummy?", "Kalau Lummy sudah buka dengan uang sungguhan, apakah kamu akan memakainya?")} required>
            <Pills options={WOULD_USE} value={draft.wouldUse} onChange={(v) => set("wouldUse", v)} />
            <div className="mt-3">
              <Text value={draft.wouldUseWhy} onChange={(v) => set("wouldUseWhy", v)} max={LONG_TEXT} rows={2} placeholder={t("Why?", "Kenapa?")} />
            </div>
          </Question>
          <Question n={11} title={t("After the beta, the buyer pays a 5% service fee (at least Rp25,000). That is:", "Setelah beta, pembeli membayar biaya layanan 5% (minimal Rp25.000). Menurutmu:")} required>
            <Pills options={FEE_VIEW} value={draft.fee} onChange={(v) => set("fee", v)} />
          </Question>
          <Question n={12} title={t("Link to your screen recording (for the bonus)", "Link rekaman layar (untuk bonus)")} hint={t("A Google Drive link that anyone with the link can open.", "Link Google Drive yang bisa dibuka siapa pun yang punya link-nya.")}>
            <Text value={draft.recording} onChange={(v) => set("recording", v)} max={300} rows={1} placeholder="https://drive.google.com/..." />
          </Question>
          <Question n={13} title={t("May we contact you for a 15-minute chat?", "Boleh kami hubungi untuk ngobrol 15 menit?")} required>
            <Pills
              options={[{ value: "yes", en: "Yes", id: "Boleh" }, { value: "no", en: "No", id: "Tidak" }] as const}
              value={draft.interview === undefined ? undefined : draft.interview ? "yes" : "no"}
              onChange={(v) => set("interview", v === "yes")}
            />
          </Question>
          <p className="text-xs text-neutral-gray">
            {t(
              "We never ask for your bank or e-wallet number here: the person who invited you pays the reward directly. Your answers are deleted with the rest of the beta's test data before real money starts.",
              "Kami tidak pernah menanyakan nomor rekening atau e-wallet di sini: imbalannya dibayar langsung oleh orang yang mengundangmu. Jawabanmu dihapus bersama data uji beta lainnya sebelum pembayaran sungguhan dibuka."
            )}
          </p>
          <Button.Primary type="submit" wrapperClass="w-full" className="w-full flex items-center justify-center gap-2" disabled={sending}>
            {sending && <Loader2 className="w-4 h-4 animate-spin" />}
            {savedAt ? t("Save my changes", "Simpan perubahan") : t("Send my answers", "Kirim jawaban")}
          </Button.Primary>
        </form>
      )}
    </PageContainer>
  );
}

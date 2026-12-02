"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import { AlertTriangle, Loader2, Mail, MailCheck } from "lucide-react";
import type { AuthError } from "@supabase/supabase-js";
import { Button } from "@/components/ui/button";
import Image from "next/image";
import Link from "next/link";
import { useUser, type Role } from "@/lib/mock";
import { useActiveLang, useT } from "@/lib/i18n";
import { TURNSTILE_SITE_KEY, Turnstile } from "@/components/auth/Turnstile";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { isDemoEmail } from "@/lib/supabase/demo";
import { supabasePublicEnv } from "@/lib/supabase/env";
import { safePath } from "@/lib/public-origin";
import { useCatalogue } from "@/lib/catalogue";
import { FEATURES } from "@/lib/features";

const ROLES: { role: Role; en: string; id: string; home: string }[] = [
  { role: "BUYER", en: "Buyer", id: "Pembeli", home: "/" },
  { role: "SELLER", en: "Seller", id: "Penjual", home: "/seller" },
  { role: "ADMIN", en: "Admin", id: "Admin", home: "/admin" },
];

function LoginInner() {
  const t = useT();
  const router = useRouter();
  const params = useSearchParams();
  const login = useUser((s) => s.login);
  const user = useUser((s) => s.user);
  // From the env, which the server and the browser see alike, so both render the same page.
  const accounts = !!supabasePublicEnv();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  // The code from the email (FEATURES.signInCode), for a link that opened in another browser.
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(
    params.get("error") === "link"
      ? t(
          "That sign-in link did not work. It may have expired or been used already. Ask for a new one below.",
          "Link masuk itu tidak berlaku. Mungkin sudah kedaluwarsa atau sudah dipakai. Minta link baru di bawah."
        )
      : null
  );
  const [role, setRole] = useState<Role>("BUYER");
  // Cloudflare Turnstile, only when its site key is set (components/auth/Turnstile.tsx).
  const lang = useActiveLang();
  const [captcha, setCaptcha] = useState<string | null>(null);
  const [captchaRound, setCaptchaRound] = useState(0);
  // Headed to a USDC checkout: a demo account would reach a button it cannot press, so say so here.
  const catalogue = useCatalogue();
  const usdcNext = (() => {
    const next = params.get("next");
    if (!next?.startsWith("/checkout")) return false;
    const listing = catalogue.listingById(new URL(next, "https://lummy.id").searchParams.get("listing") ?? "");
    return !!listing && catalogue.eventById(listing.eventId)?.currency === "USDC";
  })();

  // Already signed in with an account (a sign-in link opened in this browser, say): go on to where
  // the visitor was headed rather than offer a second sign-in.
  useEffect(() => {
    if (user?.account) router.replace(safePath(params.get("next")));
  }, [user, router, params]);

  // Fetch the Supabase library while the visitor types, not when they press send: other pages load
  // it only with a session (lib/supabase/browser.ts), and a slow phone would wait for it on the tap.
  useEffect(() => {
    if (accounts) void supabaseBrowser();
  }, [accounts]);

  const explain = (e: AuthError) => {
    const msg = `${e.code ?? ""} ${e.message}`.toLowerCase();
    if (msg.includes("not authorized"))
      return t(
        "Sign-in emails are not open to everyone yet. You can explore with a demo account below.",
        "Email masuk belum dibuka untuk umum. Kamu bisa menjelajah dengan akun demo di bawah."
      );
    if (msg.includes("captcha"))
      return t("The security check did not pass. Wait for it to finish under the email box, then send again.", "Cek keamanan belum lolos. Tunggu sampai selesai di bawah kotak email, lalu kirim lagi.");
    if (e.status === 429 || msg.includes("rate limit"))
      return t("Too many sign-in emails just now. Try again in a few minutes.", "Terlalu banyak email masuk barusan. Coba lagi beberapa menit lagi.");
    return t("We could not send the email. Try again.", "Email gagal dikirim. Coba lagi.");
  };

  const sendLink = async () => {
    const address = email.trim();
    setError(null);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(address)) {
      setError(t("Enter a valid email address.", "Masukkan alamat email yang benar."));
      return;
    }
    if (isDemoEmail(address)) {
      setError(t("Demo accounts open from the demo button below, not by email.", "Akun demo dibuka lewat tombol akun demo di bawah, bukan lewat email."));
      return;
    }
    if (TURNSTILE_SITE_KEY && !captcha) {
      setError(t("Wait for the security check under the email box, then send again.", "Tunggu cek keamanan di bawah kotak email selesai, lalu kirim lagi."));
      return;
    }
    setSending(true);
    const sb = await supabaseBrowser();
    if (!sb) {
      // The form only shows with accounts on, so no client here means its library did not load.
      setSending(false);
      setError(t("We could not send the email. Try again.", "Email gagal dikirim. Coba lagi."));
      return;
    }
    const next = safePath(params.get("next"));
    const { error: sendError } = await sb.auth.signInWithOtp({
      email: address,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`,
        // Supabase checks it when its CAPTCHA setting is on (components/auth/Turnstile.tsx).
        ...(captcha ? { captchaToken: captcha } : {}),
      },
    });
    // A token works once: the next send gets a fresh check.
    if (TURNSTILE_SITE_KEY) setCaptchaRound((n) => n + 1);
    setSending(false);
    if (sendError) setError(explain(sendError));
    else setSentTo(address);
  };

  // Signs this browser in with the code from the email. A full page load afterwards, so the server and
  // every part of the page read the new session the way they do after the link.
  const verifyCode = async () => {
    const token = code.replace(/\D/g, "");
    if (!sentTo) return;
    if (token.length < 6) {
      setError(t("Type the code from the email.", "Ketik kode dari email."));
      return;
    }
    setError(null);
    setVerifying(true);
    const sb = await supabaseBrowser();
    const result = sb && (await sb.auth.verifyOtp({ email: sentTo, token, type: "email" }));
    if (!result || result.error) {
      setVerifying(false);
      setError(
        result?.error && (result.error.status === 429 || /rate limit/i.test(result.error.message))
          ? t("Too many tries just now. Wait a few minutes, then try again.", "Terlalu banyak percobaan barusan. Tunggu beberapa menit, lalu coba lagi.")
          : t("That code did not work. Check it, or ask for a new email.", "Kode itu tidak cocok. Cek lagi, atau minta email baru.")
      );
      return;
    }
    window.location.assign(safePath(params.get("next")));
  };

  const sampleSignIn = () => {
    login(role);
    toast.success(t("Signed in with a demo account", "Masuk dengan akun demo"));
    // Back to where the visitor was headed (a checkout, say) when that page is the role's own;
    // another role's page (a buyer's ticket, the admin queue) gives way to the role's home.
    const next = params.get("next");
    const to = next ? safePath(next) : null;
    const fits = (p: string) =>
      role === "ADMIN" ? /^\/(admin|gate)/.test(p) : role === "SELLER" ? /^\/(sell|events)/.test(p) : !/^\/(admin|gate|seller)/.test(p);
    router.push(to && fits(to) ? to : ROLES.find((r) => r.role === role)!.home);
  };

  return (
    <div className="min-h-[80vh] flex items-center justify-center px-5 pt-28 pb-16">
      <div className="w-full max-w-md bg-neutral-white rounded-3xl border border-lummy-500 shadow-lummy-lg p-8">
        <Image src="/assets/brand/maskot-halo-tanpa-bayangan.svg" alt="" width={240} height={205} className="w-[120px] h-auto mx-auto mb-3" priority />
        <h1 className="text-2xl font-bold text-neutral-black text-center">{t("Sign in to Lummy", "Masuk ke Lummy")}</h1>
        <p className="text-neutral-gray text-sm text-center mt-1">
          {FEATURES.showcase
            ? t("Just an email. No wallet needed for shows in Indonesia.", "Cukup email. Tanpa wallet untuk acara di Indonesia.")
            : t("Just your email: we send you a link to sign in.", "Cukup email: kami kirim link untuk masuk.")}
        </p>

        {usdcNext && (
          <div data-login-usdc className="mt-5 rounded-xl border-2 border-secondary-orange-dark bg-secondary-orange-soft p-3 text-neutral-black">
            <p className="text-sm font-semibold">{t("This ticket is paid in USDC", "Tiket ini dibayar dengan USDC")}</p>
            <p className="text-xs mt-1">
              {t(
                "Sign in with your email below and have a browser wallet such as MetaMask ready. A demo account can look around but cannot pay in USDC.",
                "Masuk dengan email-mu di bawah dan siapkan wallet di browser seperti MetaMask. Akun demo bisa melihat-lihat, tapi tidak bisa membayar dengan USDC."
              )}
            </p>
          </div>
        )}

        {error && (
          <div role="alert" className="mt-5 flex items-start gap-2 rounded-xl bg-secondary-orange-soft text-secondary-orange-dark text-sm p-3">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> <span>{error}</span>
          </div>
        )}

        {accounts &&
          (sentTo ? (
            <div className="mt-6 rounded-2xl bg-secondary-blue-extra p-5 text-center" data-login-state="sent">
              <MailCheck className="w-8 h-8 text-lummy-500 mx-auto" />
              <p className="font-semibold text-neutral-black mt-2">{t("Check your inbox", "Cek email kamu")}</p>
              <p className="text-sm text-neutral-gray mt-1">
                {t(
                  `We sent a sign-in link to ${sentTo}. Open it on any device; it works once and expires in an hour. Not there in a minute? Check your spam folder.`,
                  `Link masuk sudah dikirim ke ${sentTo}. Bisa dibuka di perangkat mana pun; link hanya berlaku sekali dan kedaluwarsa dalam satu jam. Belum masuk dalam semenit? Cek folder spam.`
                )}
              </p>
              {FEATURES.signInCode && (
                <form data-login-code className="mt-4 flex flex-col gap-2 text-left" noValidate onSubmit={(e) => { e.preventDefault(); void verifyCode(); }}>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs text-neutral-gray">
                      {t("The link opened in another app? Type the code from the same email:", "Link-nya terbuka di aplikasi lain? Ketik kode dari email yang sama:")}
                    </span>
                    <input
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={10}
                      placeholder="123456"
                      aria-label={t("Code from the email", "Kode dari email")}
                      className="rounded-xl border border-lummy-500 bg-neutral-white px-4 py-3 text-center text-lg tracking-[0.3em] text-neutral-black outline-none"
                    />
                  </label>
                  <Button.Primary type="submit" wrapperClass="w-full" className="w-full flex items-center justify-center gap-2" disabled={verifying}>
                    {verifying && <Loader2 className="w-4 h-4 animate-spin" />}
                    {t("Sign in with the code", "Masuk dengan kode")}
                  </Button.Primary>
                </form>
              )}
              <button onClick={() => { setSentTo(null); setEmail(""); setCode(""); }} className="mt-3 text-sm text-primary-navy font-medium cursor-pointer">
                {t("Use a different email", "Pakai email lain")}
              </button>
            </div>
          ) : (
            <form className="mt-6" noValidate onSubmit={(e) => { e.preventDefault(); void sendLink(); }}>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs text-neutral-gray">Email</span>
                <div className="flex items-center gap-2 rounded-xl border border-lummy-500 px-4 py-3">
                  <Mail className="w-4 h-4 text-neutral-gray" />
                  <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" autoComplete="email" placeholder="you@email.com" className="w-full outline-none text-sm text-neutral-black" />
                </div>
              </label>
              <Turnstile onToken={setCaptcha} round={captchaRound} lang={lang} />
              <Button.Primary type="submit" wrapperClass="w-full mt-4" className="w-full flex items-center justify-center gap-2" disabled={sending}>
                {sending && <Loader2 className="w-4 h-4 animate-spin" />}
                {t("Email me a sign-in link", "Kirim link masuk ke email")}
              </Button.Primary>
              <p className="text-[11px] text-neutral-gray text-center mt-3 leading-relaxed">
                {t("By signing in you confirm you are 18 or older and agree to the ", "Dengan masuk, kamu menyatakan berusia 18 tahun ke atas dan setuju dengan ")}
                <Link href="/terms" className="text-primary-navy underline underline-offset-2">{t("terms", "syarat dan ketentuan")}</Link>
                {t(" and the ", " dan ")}
                <Link href="/privacy" className="text-primary-navy underline underline-offset-2">{t("privacy policy", "kebijakan privasi")}</Link>.
              </p>
            </form>
          ))}

        <div id="demo" className={accounts ? "mt-8 pt-6 border-t border-dashed border-neutral-light-gray-1 scroll-mt-24" : "mt-6 scroll-mt-24"}>
          {accounts && (
            <>
              <p className="font-semibold text-neutral-black">{t("Just looking around?", "Cuma mau lihat-lihat?")}</p>
              <p className="text-xs text-neutral-gray mt-0.5">{t("Explore with a demo account: sample orders and simulated payments, kept in this browser.", "Jelajahi dengan akun demo: pesanan contoh dan pembayaran simulasi, tersimpan di browser ini.")}</p>
            </>
          )}
          <span className="block text-xs text-neutral-gray mt-3">{t("Demo account", "Akun demo")}</span>
          <div role="group" aria-label={t("Demo account", "Akun demo")} className="grid grid-cols-3 gap-2 mt-1.5">
            {ROLES.map((r) => (
              <button key={r.role} type="button" aria-pressed={role === r.role} onClick={() => setRole(r.role)} className={`px-2 py-2 rounded-lg text-sm border cursor-pointer ${role === r.role ? "bg-primary-navy text-white border-primary-navy" : "bg-neutral-white text-neutral-gray border-neutral-light-gray-1"}`}>
                {t(r.en, r.id)}
              </button>
            ))}
          </div>
          {accounts ? (
            <Button.Ghost className="w-full mt-4 text-sm" onClick={sampleSignIn}>{t("Continue with a demo account", "Lanjut dengan akun demo")}</Button.Ghost>
          ) : (
            <Button.Primary wrapperClass="w-full mt-6" className="w-full" onClick={sampleSignIn}>{t("Sign in", "Masuk")}</Button.Primary>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginInner />
    </Suspense>
  );
}

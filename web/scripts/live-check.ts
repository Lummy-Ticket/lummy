/**
 * What changes once money is real (a live Xendit key, or payouts turned on), checked without either:
 * the straight order path that presenters and staff take stays open only for the seed
 * listings (lib/orders/unpaid.ts, production audit 2 Nov 2026, M2), and the switches are read from
 * the server's env the way api/orders reads them (moneyNow). Offline, run in CI.
 *
 *   npm run live:check
 */
import { FEATURES } from "../src/lib/features";
import { PENALTY_NOTE, penaltyNoteFor } from "../src/lib/mock/escrow";
import { FEE_LABEL, launchFee, platformFee } from "../src/lib/mock/util";
import { goNoGo, type GoNoGoOrder } from "../src/lib/admin/metrics";
import { FEEDBACK_BAD_LINK, FEEDBACK_INCOMPLETE, feedbackOf } from "../src/lib/feedback";
import { followersToTell, isTestAddress } from "../src/lib/email/test-accounts";
import { isCheckShow, publicShows } from "../src/lib/catalogue";
import { CAP_PCT, SEED_LISTINGS, capOf, seedEvents } from "../src/lib/mock/seed";
import { inPriceBand, priceBand } from "../src/lib/listings/rules";
import { moneyIsReal, moneyNow, paidListingAllowed, unpaidOrderAllowed } from "../src/lib/orders/unpaid";
import { xenditConfig, xenditKeyIsLive } from "../src/lib/payments/xendit";
import { FRESH_SIGN_IN_MINUTES, freshSignIn, isPayoutBank, payoutNumberOf, signedInAt } from "../src/lib/profile/payout";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const results: { name: string; ok: boolean; note?: string }[] = [];
const check = (name: string, ok: boolean, note?: string) => results.push({ name, ok, note: ok ? undefined : note });

const seed = SEED_LISTINGS[0].id;
// The shape of a listing an account posts (api/listings), made up.
const real = "ls-0123456789ab";
const simulated = { payouts: false, xenditLive: false };
const live = { payouts: false, xenditLive: true };
const paying = { payouts: true, xenditLive: false };

check("simulated money: any listing may be bought without paying", unpaidOrderAllowed(real, simulated) && unpaidOrderAllowed(seed, simulated));
check("live Xendit key: a real seller's listing is refused", !unpaidOrderAllowed(real, live));
check("live Xendit key: a seed listing stays open to presenters", unpaidOrderAllowed(seed, live));
check("payouts on: a real seller's listing is refused", !unpaidOrderAllowed(real, paying));
check("payouts on and a live key: still only the seed", !unpaidOrderAllowed(real, { payouts: true, xenditLive: true }) && unpaidOrderAllowed(seed, { payouts: true, xenditLive: true }));
check("a made-up id is not a seed listing", !unpaidOrderAllowed("ls-not-in-the-seed", live));
check("money is real with either switch, not without", moneyIsReal(live) && moneyIsReal(paying) && !moneyIsReal(simulated));

// The switches as api/orders reads them from the server's env (moneyNow), made-up keys only. A live
// key counts on its own: without its webhook token QRIS is off (xenditConfig null), but the money
// is still real, so the straight path must not open for a real seller's listing (review, 4 Nov 2026).
const withEnv = <T>(key: string | undefined, token: string | undefined, f: () => T): T => {
  const before = { key: process.env.XENDIT_SECRET_KEY, token: process.env.XENDIT_WEBHOOK_TOKEN };
  const set = (name: string, v: string | undefined) => (v === undefined ? delete process.env[name] : (process.env[name] = v));
  set("XENDIT_SECRET_KEY", key);
  set("XENDIT_WEBHOOK_TOKEN", token);
  try {
    return f();
  } finally {
    set("XENDIT_SECRET_KEY", before.key);
    set("XENDIT_WEBHOOK_TOKEN", before.token);
  }
};
const liveKey = "xnd_production_madeup0123456789";
const testKey = "xnd_development_madeup0123456789";
check("no key: simulated, a real listing may be bought unpaid", withEnv(undefined, undefined, () => !moneyIsReal(moneyNow()) && unpaidOrderAllowed(real, moneyNow())));
check("test key and token: simulated", withEnv(testKey, "tok", () => !moneyIsReal(moneyNow())));
check("live key and token: real, a real listing is refused", withEnv(liveKey, "tok", () => moneyIsReal(moneyNow()) && !unpaidOrderAllowed(real, moneyNow())));
check(
  "live key, webhook token empty: QRIS is off but money is still real, a real listing is refused",
  withEnv(liveKey, "", () => xenditConfig() === null && xenditKeyIsLive() && !unpaidOrderAllowed(real, moneyNow()))
);
check("live key, webhook token missing: the same", withEnv(liveKey, undefined, () => xenditConfig() === null && !unpaidOrderAllowed(real, moneyNow())));
check("live key with spaces around it is still live", withEnv(`  ${liveKey}\n`, "", () => xenditKeyIsLive()));
check("a test key is never live, token or not", withEnv(testKey, "", () => !xenditKeyIsLive()) && !xenditKeyIsLive(testKey));
check(
  "a wrong key pasted in (a public key, a typo) counts as real money, so the straight path stays shut",
  withEnv("xnd_public_madeup0123", "", () => xenditConfig() === null && xenditKeyIsLive() && !unpaidOrderAllowed(real, moneyNow())) && xenditKeyIsLive("xnd_prod_typo")
);
check("an empty or blank key is not live", !xenditKeyIsLive("") && !xenditKeyIsLive("   ") && !xenditKeyIsLive(undefined));

// Paying real rupiah (a live key) for a sample: a seed listing, one without a seller, or one without
// the ticket file it was checked from has no ticket to hand over (money and authorization audits).
const someone = "11111111-1111-1111-1111-111111111111";
const file = "ls-0123456789ab/ticket.pdf";
check("live key: a seed listing cannot be paid for", !paidListingAllowed({ id: seed, seller_id: someone, ticket_path: file }, false));
check("live key: a listing without a seller cannot be paid for", !paidListingAllowed({ id: real, seller_id: null, ticket_path: file }, false));
check("live key: a sample listing (no ticket file) cannot be paid for, whoever posted it", !paidListingAllowed({ id: real, seller_id: someone, ticket_path: null }, false));
check("live key: a real seller's listing with its file can", paidListingAllowed({ id: real, seller_id: someone, ticket_path: file }, false));
check("test key: any listing can, seed, sample and sellerless included", paidListingAllowed({ id: seed, seller_id: null, ticket_path: null }, true) && paidListingAllowed({ id: real, seller_id: null, ticket_path: null }, true));

// The seller penalty reads as charged only once something collects it (FEATURES.sellerPenalty),
// never because real payouts started: no code takes it yet (UX review 5 Nov 2026).
const note = (payouts: boolean, sellerPenalty: boolean) => penaltyNoteFor({ payouts, sellerPenalty });
check("test money: the penalty is recorded, not charged", /not charged/.test(note(false, false).en) && /tidak ditagih/.test(note(false, false).id));
check("payouts on, collection not built: the penalty is not collected yet", /not collected yet/.test(note(true, false).en) && /belum ditagih/.test(note(true, false).id));
check("collection built: the penalty needs no note", note(true, true).en === "" && note(true, true).id === "");
check("the site today says the penalty is not charged", PENALTY_NOTE.en !== "" && FEATURES.sellerPenalty === false);

// A show's own price ceiling (events.cap_pct): 150% unless the organiser's terms allow less, as
// N.Flying's forbid resale above the official price. A real show takes resale money once payments
// are live, so a price its organiser forbids must never reach the catalogue (tasks 12.7).
check("no ceiling set: 150% of face value, as before", capOf(null) === CAP_PCT && capOf({}) === CAP_PCT && priceBand(1_000_000).cap === 1_500_000 && inPriceBand(1_500_000, 1_000_000) && !inPriceBand(1_500_001, 1_000_000));
check("a show at face value: the ceiling is the face value", priceBand(1_400_000, 100).cap === 1_400_000 && inPriceBand(1_400_000, 1_400_000, 100) && !inPriceBand(1_400_001, 1_400_000, 100));
check("a show's ceiling never raises the 150% one", capOf({ capPct: 200 }) === CAP_PCT && priceBand(1_000_000, 200).cap === 1_500_000 && !inPriceBand(1_600_000, 1_000_000, 200));
check("the floor stays 50% under any ceiling", priceBand(1_000_000, 100).floor === 500_000 && !inPriceBand(499_999, 1_000_000, 100));
const shows = seedEvents();
const nflying = shows.find((e) => e.id === "ev-nflying-jakarta");
check("N.Flying's Jakarta show is held at face value, as Karalas Live's terms say", capOf(nflying) === 100, String(nflying?.capPct));
const over = SEED_LISTINGS.filter((l) => !inPriceBand(l.askPrice, l.faceValue, capOf(shows.find((e) => e.id === l.eventId))));
check("no seed listing sits outside its show's band", over.length === 0, over.map((l) => l.id).join(", "));

// The service fee: 5%, at least Rp25,000 once charged; nothing while the beta waives it, and every
// breakdown says which.
check("fee: 5% of the price, at least Rp25,000, once charged", launchFee(1_000_000) === 50_000 && launchFee(200_000) === 25_000);
check(
  FEATURES.serviceFee ? "fee: charged, and the breakdown says 5%" : "fee: waived for the beta, and the breakdown says so",
  FEATURES.serviceFee ? platformFee(1_000_000) === 50_000 && FEE_LABEL.en.includes("5%") : platformFee(1_000_000) === 0 && FEE_LABEL.en.includes("beta") && FEE_LABEL.id.includes("beta")
);

// The launch's go/no-go counts only real money outside the team, paid out to the seller (plan of
// 1 and 2 Dec 2026): a test-mode or simulated order, a staff buyer and a demo account never count.
{
  const o = (buyerId: string, status: string, testMode: boolean | null, sellerId = "s"): GoNoGoOrder => ({ buyerId, sellerId, status, testMode });
  const g = goNoGo(
    [
      o("fan1", "Released", false), o("fan2", "Released", false), o("fan3", "Funded", false), o("fan4", "Refunded", false),
      o("fan5", "Released", true), o("fan6", "Released", null), o("staff", "Released", false), o("demo", "Released", false), o("fan7", "Released", false, "demo"),
    ],
    (id) => id === "staff",
    (id) => id === "demo"
  );
  check("go/no-go: two real orders paid out count, nothing else", g.done === 2 && g.open === 1 && g.refunded === 1 && g.testDone === 1 && g.target === 10, JSON.stringify(g));
}

// The testers' feedback form (/masukan) keeps only known answers, asks for every starred one, takes
// only an https link for the recording, and never carries a payment detail.
{
  const full = {
    role: "buyer", device: "iPhone 13, Safari", easeSignIn: 4, easeTask: 5, confusing: "", problems: "", trust: 4, trustWhy: "",
    channels: ["x", "x", "whatsapp", "made-up"], scammed: "almost", wouldUse: "yes", wouldUseWhy: "", fee: "fair", recording: "", interview: true,
    bank: "BCA", number: "1234567890",
  };
  const ok = feedbackOf(full);
  check(
    "feedback: a full answer is kept, channels without repeats or unknowns, and nothing it was not asked",
    ok.ok && ok.answers.channels.join(",") === "x,whatsapp" && !("bank" in ok.answers) && !("number" in ok.answers),
    JSON.stringify(ok)
  );
  const missing = feedbackOf({ ...full, trust: 6 });
  check("feedback: a score outside 1 to 5 is incomplete", !missing.ok && missing.error === FEEDBACK_INCOMPLETE);
  const link = feedbackOf({ ...full, recording: "javascript:alert(1)" });
  check("feedback: a recording link must be https", !link.ok && link.error === FEEDBACK_BAD_LINK);
  check("feedback: nothing at all is incomplete", !feedbackOf(null).ok && !feedbackOf({}).ok);
}

// The nightly deep check lists on real shows during the beta: a test account's listing reaches only
// test accounts, and the checks' own shows stay off the public lists.
{
  const to = new Map<string, string | null>([
    ["real-seller", "budi@gmail.com"],
    ["check-seller", "deep-20261206-seller@example.com"],
    ["demo-seller", "maya@demo.lummy.id"],
    ["fan", "sari@yahoo.co.id"],
    ["check-fan", "email-check-1-follower@example.com"],
    ["unknown", null],
  ]);
  const people = ["fan", "check-fan", "unknown"];
  check("alerts: a real seller's listing reaches every follower", followersToTell("real-seller", people, to).join() === "fan,check-fan,unknown");
  check(
    "alerts: a check or demo account's listing reaches only test accounts",
    followersToTell("check-seller", people, to).join() === "check-fan" && followersToTell("demo-seller", people, to).join() === "check-fan"
  );
  check("alerts: a seller whose address is unknown counts as a person", followersToTell("unknown", people, to).join() === "fan,check-fan,unknown");
  check(
    "test addresses: example domains and demo personas, not lookalikes",
    isTestAddress("A@Example.com ") && isTestAddress("x@sub.example.org") && isTestAddress("raka@demo.lummy.id") && !isTestAddress("me@example.co.id") && !isTestAddress("team@lummy.id")
  );
  const shows = [{ id: "ev-zz-pay" }, { id: "ev-westlife-jakarta" }, { id: "ev-zzz-real" }] as Parameters<typeof publicShows>[0];
  check(
    "catalogue: the checks' own shows (ev-zz-) stay off the public lists",
    publicShows(shows).map((e) => e.id).join() === "ev-westlife-jakarta,ev-zzz-real" && isCheckShow({ id: "ev-zz-mail" })
  );
}

// The payout account changes only with a sign-in made in the last minutes (audit M7): a session
// stolen earlier, or refreshed for days, cannot send a seller's money elsewhere.
const now = Date.UTC(2026, 10, 7, 12, 0, 0);
const at = (minutesAgo: number) => ({ amr: [{ method: "otp", timestamp: Math.floor((now - minutesAgo * 60_000) / 1000) }] });
check("payout: a sign-in 5 minutes ago may change the account", freshSignIn(signedInAt(at(5)), now));
check(`payout: one ${FRESH_SIGN_IN_MINUTES + 1} minutes ago may not`, !freshSignIn(signedInAt(at(FRESH_SIGN_IN_MINUTES + 1)), now));
check("payout: a token that does not say when it signed in may not", !freshSignIn(signedInAt({}), now) && !freshSignIn(signedInAt({ amr: ["otp"] }), now) && !freshSignIn(signedInAt(null), now));
check("payout: the latest of several sign-in methods counts", signedInAt({ amr: [{ method: "otp", timestamp: 100 }, { method: "totp", timestamp: 200 }] }) === 200_000);
check("payout: a sign-in dated in the future does not count", !freshSignIn(signedInAt(at(-5)), now));
check("payout: only a known bank, and 6 to 20 digits with spaces taken out", isPayoutBank("BCA") && !isPayoutBank("bca") && !isPayoutBank("Jago") && payoutNumberOf("1234 5678 90") === "1234567890" && payoutNumberOf("12345") === null && payoutNumberOf("12345678901234567890123") === null && payoutNumberOf("12a456789") === null);

// Task 4.7: an ID card never goes to an AI. Only the cleaned text of the ticket PDF does
// (lib/tickets/clean.ts), and the show request research sends the show's details alone. So no file
// that talks to a model, directly or through the two modules that do, may touch where ID cards are
// kept: the `ktp` bucket or the ktp_assets table. Checked on the source, so it holds the day the
// seller's ID card (FEATURES.sellerIdCard) is built, not only while it is off.
const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? sourceFiles(path.join(dir, d.name)) : /\.(ts|tsx)$/.test(d.name) ? [path.join(dir, d.name)] : []
  );
const srcRoot = path.join(__dirname, "..", "src");
const TALKS_TO_AI = /from\s+["'](?:@anthropic-ai\/sdk|@google\/genai|@google\/generative-ai|@\/lib\/tickets\/ai|@\/lib\/events\/research|\.\/ai|\.\/research)["']/;
const TOUCHES_ID_CARDS = /ktp_assets|\.from\(\s*["']ktp["']\s*\)|bucket(?:Id|_id)?\s*[:=]\s*["']ktp["']/;
const aiFiles = sourceFiles(srcRoot)
  .filter((f) => !f.includes(`${path.sep}supabase${path.sep}types.ts`))
  .filter((f) => TALKS_TO_AI.test(readFileSync(f, "utf8")));
const leaking = aiFiles.filter((f) => TOUCHES_ID_CARDS.test(readFileSync(f, "utf8"))).map((f) => path.relative(srcRoot, f));
check(`4.7: the code that calls an AI (${aiFiles.length} files) never touches the ID card store`, aiFiles.length >= 3 && leaking.length === 0, leaking.join(", ") || `only ${aiFiles.length} files call an AI: the pattern no longer finds them`);

// The staff test email (api/admin/email-test): it names what the server is missing, and refuses an
// address that cannot receive mail before it opens any connection. Offline: no address here is ever
// sent to, and with the settings unset it stops before the mail server.
async function emailTest() {
  const { sendTestEmail } = await import("../src/lib/email/send");
  const names = ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM"] as const;
  const saved = Object.fromEntries(names.map((n) => [n, process.env[n]]));
  try {
    for (const n of names) delete process.env[n];
    const unset = await sendTestEmail("someone@gmail.com");
    check(
      "email test: with no mail settings it names each one missing and sends nothing",
      !unset.ok && ["SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "MAIL_FROM"].every((n) => unset.reason.includes(n)),
      JSON.stringify(unset)
    );
    Object.assign(process.env, { SMTP_HOST: "smtp.invalid", SMTP_PORT: "465", SMTP_USER: "u@lummy.id", SMTP_PASSWORD: "not-real", MAIL_FROM: "Lummy <u@lummy.id>" });
    const example = await sendTestEmail("staff@example.com");
    const demo = await sendTestEmail("admin@demo.lummy.id");
    check(
      "email test: an example or demo address is refused before any connection",
      !example.ok && !demo.ok && example.reason === "alamat ini tidak bisa menerima email" && demo.reason === example.reason,
      JSON.stringify({ example, demo })
    );
  } finally {
    for (const n of names) {
      if (saved[n] === undefined) delete process.env[n];
      else process.env[n] = saved[n];
    }
  }

  // The payout account email (audit M7), the one email:check does not send. It is given the last four
  // digits only (lib/email/notify.ts cuts them from the number); here: it names the bank and those
  // digits, leads with Indonesian, links back to the profile, and has no em-dash.
  const { payoutChanged } = await import("../src/lib/email/templates");
  const m = payoutChanged({ bank: "BCA", last4: "7890", at: "2026-11-08T04:00:00Z" });
  check(
    "payout email: names the bank and the last four digits, Indonesian first, links to the profile",
    m.subject.startsWith("Rekening pencairanmu diganti") && m.text.includes("BCA") && m.text.includes("...7890") && m.html.includes("/profile") && m.text.includes("/profile"),
    m.subject
  );
  check("payout email: no em-dash", !/—/.test(m.text + m.html + m.subject));

  // The seller's sale email: while payments are simulated it must say the file stayed with Lummy,
  // and once payouts are on it must stop saying so.
  const { orderSold } = await import("../src/lib/email/templates");
  const sale = { id: "ord-1", eventTitle: "Show", eventDate: "2027-04-10T12:00:00Z", tierName: "CAT 2", quantity: 1, amount: 1_450_000, fee: 72_500, materai: 10_000, currency: "IDR" as const, chainId: null };
  const sold = orderSold(sale);
  check(
    "sale email: Indonesian first, the sale amount without the buyer's fee, links to the seller page",
    sold.subject.startsWith("Tiketmu terjual") && sold.text.includes("Rp1.450.000") && !sold.text.includes("1.532.500") && sold.html.includes("/seller") && sold.text.includes("/seller"),
    sold.subject
  );
  check(
    "sale email: says the ticket file is not handed over exactly while payouts are off",
    sold.text.includes("file tiketmu tidak diserahkan") === !FEATURES.payouts,
    `payouts ${FEATURES.payouts}`
  );
  check("sale email: no em-dash", !/—/.test(sold.text + sold.html + sold.subject));

  // Staff's decisions, read by the seller who is waiting on them. email:check sends these; here the
  // words, without a database.
  const { listingReviewed, showRequestDecided } = await import("../src/lib/email/templates");
  const listing = { eventId: "ev-1", eventTitle: "Show", eventDate: "2027-04-10T12:00:00Z", tierName: "CAT 2", quantity: 2, askPrice: 1_450_000, currency: "IDR" as const };
  const live = listingReviewed(listing, true);
  const refusedListing = listingReviewed(listing, false);
  check(
    "review email: says live or refused, the price per ticket, links to the seller page",
    live.subject.startsWith("Listingmu tayang") && refusedListing.subject.startsWith("Listingmu tidak lolos") && live.text.includes("Rp1.450.000") && live.text.includes("/seller") && refusedListing.text.includes("/seller"),
    `${live.subject} | ${refusedListing.subject}`
  );
  const asked = { title: "Show", startsAt: "2027-04-10T12:00:00Z", eventId: "ev-show-1", note: "<b>S&K</b> melarang resale" };
  const refusedShow = showRequestDecided(asked, false);
  const approvedShow = showRequestDecided({ ...asked, note: null }, true);
  check(
    "show request email: a refusal carries staff's reason, escaped, an approval links to listing on that show",
    refusedShow.text.includes("<b>S&K</b> melarang resale") && !refusedShow.html.includes("<b>S&K") && approvedShow.html.includes('href="https://lummy.id/sell?event=ev-show-1"'),
    refusedShow.subject
  );
  check(
    "seller decision emails: no em-dash",
    !/—/.test([live, refusedListing, refusedShow, approvedShow].map((r) => r.text + r.html + r.subject).join(""))
  );
}
emailTest()
  .catch((e) => check("email test: the checks ran", false, e instanceof Error ? e.message : String(e)))
  .finally(() => {
    for (const r of results) console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.name}${r.note ? `  (${r.note})` : ""}`);
    const failed = results.filter((r) => !r.ok).length;
    console.log(`\n${results.length - failed}/${results.length} checks pass`);
    process.exit(failed ? 1 : 0);
  });

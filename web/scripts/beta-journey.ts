/**
 * The beta, walked through on the live site the way the gladi does it by hand (tasks/gladi-beta.md),
 * with three accounts made for the run. A seller on a phone downloads a sample ticket from the Sell
 * page, uploads that very file and lists it; staff on a laptop open its PDF and clear it; a buyer on
 * a phone finds it on the show's page and pays it by QRIS in test mode, opens the stand-in ticket
 * and files a claim with a photo; the seller answers it; staff refund it in full; the buyer fills
 * in the feedback form, comes back to it, and staff read it in the Beta tab.
 *
 * The accounts sit at example.com, so no email reaches anyone (lib/email/send) and their listing
 * tells no real follower of the show (lib/email/test-accounts). They are signed in with links the
 * admin key makes. Everything the run made is deleted at the end, accounts included, and the last
 * check says so. It writes to the database and storage of the site it drives, and it pays nothing:
 * it stops before the first step unless QRIS is in test mode. Part of the nightly deep check
 * (scripts/deep-check.sh).
 *
 *   BASE=https://lummy.id LUMMY_ENV=production npm run beta:journey
 */
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { chromium, type Browser, type BrowserContextOptions, type Page } from "playwright-core";
import { analyzeTicket } from "../src/lib/tickets/analyze";
import type { Database } from "../src/lib/supabase/types";
import { initWriter, photo } from "./ticket-fixtures";
import { loadTarget } from "./lib/target-env.mjs";
import { openSignInLink } from "./lib/confirm.mjs";

loadTarget();
const BASE = (process.env.BASE ?? "https://lummy.id").replace(/\/$/, "");
const EXEC = process.env.CHROME ?? "/opt/google/chrome/chrome";
const RUN = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, "");
const email = (who: string) => `deep-${RUN}-${who}@example.com`;
// The checks read the English page; the language follows the browser's.
const PHONE: BrowserContextOptions = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "en-US" };
const LAPTOP: BrowserContextOptions = { viewport: { width: 1280, height: 900 }, locale: "en-US" };
/** Only for reading barcodes off a file here; the site hashes with its own. */
const PEPPER = "deep-check, not the site's";

type Admin = ReturnType<typeof createClient<Database>>;
const results: { name: string; ok: boolean; note?: string }[] = [];
function check(name: string, ok: boolean, note?: string) {
  results.push({ name, ok, note: ok ? undefined : note });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && note ? `  (${note.slice(0, 240)})` : ""}`);
  return ok;
}
/** A step the next ones depend on: when it fails, the run goes straight to cleaning up. */
function must(name: string, ok: boolean, note?: string) {
  if (!check(name, ok, note)) throw new Error(`stopped at: ${name}`);
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
const flat = (s: string) => s.replace(/\s+/g, " ");

/** Asks until the answer is truthy or the time is up (the database and the 30-second catalogue cache). */
async function until<T>(get: () => Promise<T>, ms = 45_000, every = 1500): Promise<T> {
  const end = Date.now() + ms;
  let last = await get();
  while (!last && Date.now() < end) {
    await sleep(every);
    last = await get();
  }
  return last;
}

/** Signs an account in the way its email link would, with a link the admin key makes (none is sent). */
async function signIn(admin: Admin, browser: Browser, address: string, options: BrowserContextOptions, errors: string[]) {
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: address });
  const hashed = link.data.properties?.hashed_token;
  if (!hashed) throw new Error(`no sign-in link for ${address}: ${link.error?.message ?? "?"}`);
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(`${new URL(page.url()).pathname}: ${e.message.slice(0, 120)}`));
  await openSignInLink(page, `${BASE}/auth/confirm?token_hash=${hashed}&type=email`);
  return page;
}

/** Whether the page fits the screen sideways, as on a phone with nothing to scroll left and right. */
const fitsScreen = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("needs NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY for the site's database");
  const admin = createClient<Database>(url, key, { auth: { persistSession: false } });

  // Never with live money: the buyer pays with Xendit's simulator, which only test mode has.
  const config = (await (await fetch(`${BASE}/api/payments`)).json()) as { enabled?: boolean; testMode?: boolean };
  if (!config.enabled || config.testMode !== true) {
    check("QRIS is on, in test mode (the journey never pays live money)", false, JSON.stringify(config));
    process.exit(1);
  }
  check("QRIS is on, in test mode", true);

  await initWriter();
  const dir = await mkdtemp(path.join(tmpdir(), "beta-journey-"));
  const errors: string[] = [];
  const userIds: string[] = [];
  let listingId = "";
  let orderId = "";
  const browser = await chromium.launch({ executablePath: EXEC, args: ["--no-sandbox"] });
  try {
    // --- Three accounts of our own. Staff for this run only, deleted with the others.
    const made = await Promise.all(
      (["seller", "buyer", "staff"] as const).map((who) =>
        admin.auth.admin.createUser({ email: email(who), email_confirm: true, user_metadata: { full_name: `Deep ${who[0].toUpperCase()}${who.slice(1)}` } })
      )
    );
    const [sellerId, buyerId, staffId] = made.map((m) => m.data.user?.id ?? "");
    for (const id of [sellerId, buyerId, staffId]) if (id) userIds.push(id);
    must("three accounts made for the run", !!(sellerId && buyerId && staffId), made.map((m) => m.error?.message ?? "ok").join(", "));
    const promoted = await admin.from("profiles").update({ role: "admin" }).eq("id", staffId).select("id");
    must("the staff account is staff for the run", !promoted.error && promoted.data.length === 1, promoted.error?.message);

    const seller = await signIn(admin, browser, email("seller"), PHONE, errors);
    const staff = await signIn(admin, browser, email("staff"), LAPTOP, errors);
    const buyer = await signIn(admin, browser, email("buyer"), PHONE, errors);

    // --- 1. The seller, on a phone, downloads a sample ticket and lists that very file.
    await seller.goto(`${BASE}/sell`, { waitUntil: "networkidle" });
    await seller.locator('[data-upload="real"]').waitFor({ timeout: 30_000 });
    const download = seller.locator("[data-tester-sample-download]");
    must("sell: an account sees the beta's sample ticket button", await download.isVisible());
    const [file] = await Promise.all([seller.waitForEvent("download", { timeout: 30_000 }), download.click()]);
    const saved = path.join(dir, file.suggestedFilename());
    await file.saveAs(saved);
    const madeLine = seller.locator("[data-tester-sample-made]");
    await madeLine.waitFor({ timeout: 15_000 });
    const showId = (await madeLine.getAttribute("data-show")) ?? "";
    const tierId = (await madeLine.getAttribute("data-tier")) ?? "";
    const holder = (await madeLine.getAttribute("data-holder-name")) ?? "";
    const ticket = new Uint8Array(await readFile(saved));
    const read = await analyzeTicket(ticket, PEPPER);
    must(
      `sample ticket (${showId}, ${tierId}): one barcode, flagged only for its CONTOH stamp`,
      !!showId && read.barcodes.length === 1 && read.forensics.reasons.map((r) => r.code).join() === "void_marker",
      JSON.stringify({ file: file.suggestedFilename(), barcodes: read.barcodes.length, reasons: read.forensics.reasons })
    );

    await seller.locator('input[type=file][accept="application/pdf"]').setInputFiles(saved);
    await seller.getByRole("button", { name: "Check the ticket" }).click();
    await seller.getByRole("heading", { name: "Ticket check" }).waitFor({ timeout: 60_000 });
    const checked = flat(await seller.locator("main").innerText());
    must("check: its one barcode read, none listed before", checked.includes("1 read, none listed before"), checked.slice(0, 240));
    check("check: the stamp is named as the reason", checked.includes('Printed as a sample or a test, not a ticket: "CONTOH"'), checked.slice(0, 400));
    const holderField = seller.locator("[data-holder]");
    if (await holderField.count()) {
      const typed = await holderField.inputValue();
      check("the holder's name fills itself in from the downloaded file", typed === holder, `"${typed}" vs "${holder}"`);
      // The rest of the journey still runs when it did not.
      if (typed !== holder) await holderField.fill(holder);
    }
    await seller.locator("select").nth(0).selectOption(showId);
    await seller.locator("select").nth(1).selectOption(tierId);
    await seller.getByRole("button", { name: "Continue to price" }).click();
    await seller.locator("[data-consent]").check();
    const publish = seller.getByRole("button", { name: /^(Publish listing|Submit for review)$/ });
    check("a stamped ticket goes for review, not straight on sale", (await publish.innerText()).trim() === "Submit for review", await publish.innerText());
    check("the Sell page fits a phone", await fitsScreen(seller));
    await publish.click();
    await seller.waitForURL((u) => u.pathname === "/seller", { timeout: 60_000 });
    const listed = await until(async () => (await admin.from("listings").select("id, status, event_id, tier_id").eq("seller_id", sellerId).maybeSingle()).data);
    listingId = listed?.id ?? "";
    must("listed on the show and category picked, waiting for staff", listed?.status === "review" && listed.event_id === showId && listed.tier_id === tierId, JSON.stringify(listed));

    // --- 2. Staff, on a laptop, open the PDF and clear the listing.
    await staff.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
    await staff.getByRole("button", { name: /^Listings held/ }).click();
    const card = staff.locator(`[data-listing="${listingId}"]`);
    await card.waitFor({ timeout: 30_000 });
    check("staff: the held listing says why it waits", flat(await card.innerText()).includes("CONTOH"), flat(await card.innerText()).slice(0, 300));
    const pdf = await staff.request.get(`${BASE}/api/listings/${listingId}/ticket`, { maxRedirects: 0 });
    const signed = pdf.headers()["location"];
    const opened = signed ? new Uint8Array(await (await staff.request.get(signed)).body()) : null;
    check("staff: the ticket PDF opens, the very file the seller uploaded", pdf.status() === 302 && !!opened && sha(opened) === sha(ticket), `HTTP ${pdf.status()}`);
    await card.getByRole("button", { name: "Clear listing" }).click();
    const live = await until(async () => (await admin.from("listings").select("status, cleared_at").eq("id", listingId).single()).data?.status === "active");
    must("staff cleared it: on sale", live);

    // --- 3. The buyer, on a phone, finds it, pays by QRIS (test mode) and opens the ticket.
    const onShowPage = await until(
      async () => {
        await buyer.goto(`${BASE}/events/${showId}`, { waitUntil: "networkidle" });
        return (await buyer.locator(`a[href*="${listingId}"]`).count()) > 0;
      },
      75_000,
      10_000
    );
    check("the show's page offers the listing", onShowPage);
    await buyer.goto(`${BASE}/checkout?listing=${listingId}&qty=1`, { waitUntil: "networkidle" });
    check("checkout: the service fee is free during the beta", await buyer.getByText("Service fee (free during the beta)").first().isVisible());
    check("checkout: QRIS says it is test mode", await buyer.locator("[data-qris-note]").isVisible());
    const pay = buyer.getByRole("button", { name: /^Pay / });
    // A show with a name rule asks the buyer to say they know it first.
    if (await pay.isDisabled()) for (const box of await buyer.locator("main input[type=checkbox]").all()) if (!(await box.isChecked())) await box.check();
    await pay.click();
    const simulate = buyer.locator("[data-qris-simulate]").filter({ visible: true }).first();
    await simulate.waitFor({ timeout: 30_000 });
    check("QRIS: the code fits the phone's screen", await fitsScreen(buyer));
    await simulate.click();
    await buyer.waitForURL(/\/tickets\/[\w-]+$/, { timeout: 90_000 });
    orderId = new URL(buyer.url()).pathname.split("/").pop() ?? "";
    const order = (await admin.from("orders").select("id, buyer_id, listing_id, escrow_status").eq("id", orderId).maybeSingle()).data;
    must("paid: the order is the buyer's, for this listing", order?.buyer_id === buyerId && order.listing_id === listingId, JSON.stringify(order));
    await buyer.locator('[data-ticket-file="open"]').waitFor({ timeout: 30_000 });
    const handed = await buyer.request.get(`${BASE}/api/orders/${orderId}/ticket`, { maxRedirects: 0 });
    const standIn = new Uint8Array(await handed.body());
    const standInRead = await analyzeTicket(standIn, PEPPER).catch(() => null);
    check(
      "ticket: a stand-in PDF without a barcode, never the seller's file",
      handed.status() === 200 && handed.headers()["x-lummy-stand-in"] === "1" && sha(standIn) !== sha(ticket) && standInRead?.barcodes.length === 0,
      `HTTP ${handed.status()}, barcodes ${standInRead?.barcodes.length}`
    );

    // --- 4. A claim with a photo, the seller's answer, and staff's full refund.
    await buyer.goto(`${BASE}/tickets/${orderId}`, { waitUntil: "networkidle" });
    await buyer.getByRole("button", { name: /^(Problem with this ticket\?|Something went wrong at the gate)$/ }).click();
    await buyer.getByText("Ticket differs from the listing").click();
    await buyer.locator('input[type=file][accept="image/jpeg,image/png,image/webp"]').setInputFiles({
      name: "gate.png",
      mimeType: "image/png",
      buffer: Buffer.from(await photo(null, "png")),
    });
    await buyer.getByText("Read from your photo").waitFor({ timeout: 60_000 });
    await buyer.locator("input[type=checkbox]").check();
    await buyer.getByRole("button", { name: "File dispute" }).click();
    const claim = await until(async () => (await admin.from("disputes").select("reason").eq("order_id", orderId).maybeSingle()).data);
    must("claim filed with its photo", claim?.reason === "NOT_AS_LISTED", JSON.stringify(claim));

    await seller.goto(`${BASE}/seller`, { waitUntil: "networkidle" });
    const sellerCard = seller.locator(`[data-claim="${orderId}"]`);
    await sellerCard.waitFor({ timeout: 30_000 });
    await sellerCard.getByText("Answer this claim").click();
    await sellerCard.locator("textarea").fill("Tiketnya sudah saya serahkan lewat Lummy. (cek malam)");
    await sellerCard.locator('input[type=file][accept="image/jpeg,image/png,image/webp"]').setInputFiles({
      name: "handover.png",
      mimeType: "image/png",
      buffer: Buffer.from(await photo(null, "png")),
    });
    await sellerCard.locator('[data-evidence-photo="seller"]').waitFor({ timeout: 60_000 });
    await sellerCard.getByRole("button", { name: "Send answer" }).click();
    const answered = await until(async () => ((await admin.from("dispute_replies").select("from_seller").eq("order_id", orderId)).data ?? []).length > 0);
    check("the seller answers from their phone, with a photo", answered);

    await staff.goto(`${BASE}/admin`, { waitUntil: "networkidle" });
    const staffCard = staff.locator(`[data-claim="${orderId}"]`);
    await staffCard.waitFor({ timeout: 30_000 });
    await staffCard.getByRole("button", { name: /^Full refund/ }).click();
    const dialog = staff.getByRole("dialog");
    check("a verdict asks to be confirmed first", flat(await dialog.innerText()).includes("A verdict is final"));
    await dialog.getByRole("button", { name: "Yes, record it" }).click();
    const refunded = await until(async () => (await admin.from("orders").select("escrow_status").eq("id", orderId).single()).data?.escrow_status === "Refunded");
    check("staff refund it in full", refunded);

    // --- 5. The buyer's feedback, kept and shown again, and read by staff.
    await buyer.goto(`${BASE}/masukan`, { waitUntil: "networkidle" });
    const q = (name: string) => buyer.getByRole("group", { name });
    await q("What did you try?").getByRole("radio", { name: "Buyer" }).click();
    await q("Your phone and browser").locator("input").fill("Deep check, Chromium on a phone");
    await q("How easy was signing in?").getByRole("radio", { name: "4" }).click();
    await q("How easy was listing or buying a ticket?").getByRole("radio", { name: "5" }).click();
    await q("Did anything break or get stuck?").locator("textarea").fill(`Cek malam ${RUN}`);
    await q("How sure are you that your money is safe on Lummy?").getByRole("radio", { name: "4" }).click();
    await q("Where do you usually buy or sell resale tickets?").getByRole("checkbox", { name: "Instagram" }).click();
    await q("Have you ever been scammed buying a resale ticket?").getByRole("radio", { name: "No" }).click();
    await q("Once real money is on, would you use Lummy?").getByRole("radio", { name: "Yes" }).click();
    await q("After the beta, the buyer pays a 5% service fee (at least Rp25,000). That is:").getByRole("radio", { name: "Fair" }).click();
    await q("May we contact you for a 15-minute chat?").getByRole("radio", { name: "No" }).click();
    check("the feedback form fits a phone", await fitsScreen(buyer));
    await buyer.getByRole("button", { name: "Send my answers" }).click();
    await buyer.locator("[data-feedback-saved]").waitFor({ timeout: 30_000 });
    const kept = (await admin.from("beta_feedback").select("answers").eq("account_id", buyerId).maybeSingle()).data?.answers as Record<string, unknown> | undefined;
    check("feedback: saved, one row for the account", kept?.role === "buyer" && kept.wouldUse === "yes", JSON.stringify(kept));
    await buyer.reload({ waitUntil: "networkidle" });
    await buyer.getByRole("button", { name: "Save my changes" }).waitFor({ timeout: 30_000 });
    check(
      "feedback: coming back shows the answers to change",
      (await q("What did you try?").getByRole("radio", { name: "Buyer" }).getAttribute("aria-checked")) === "true"
    );
    await staff.getByRole("button", { name: /^Beta/ }).click();
    const panel = staff.locator("[data-beta-feedback]");
    const listedForStaff = await until(async () => (await panel.innerText().catch(() => "")).includes(email("buyer")) || (await panel.innerText().catch(() => "")).includes("Deep Buyer"));
    check("staff read it in the Beta tab", listedForStaff, (await panel.innerText().catch(() => "")).slice(0, 200));

    check("no script error on any page", errors.length === 0, errors.join(" | "));
  } catch (e) {
    check("journey ran to the end", false, (e as Error).message.split("\n")[0].slice(0, 300));
  } finally {
    await browser.close().catch(() => undefined);
    await cleanUp(admin, userIds, listingId, orderId);
    await rm(dir, { recursive: true, force: true });
  }

  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} checks pass`);
  process.exit(failed ? 1 : 0);
}

/**
 * Everything the run made, whatever step it stopped at: the claim, its answer and both photos, the
 * order and its QRIS, the listing and its file, the staff's file reads, then the accounts (their
 * feedback, profile and attempt counts go with them).
 */
async function cleanUp(admin: Admin, userIds: string[], listingId: string, orderId: string) {
  if (!userIds.length) return;
  const [sellerId = "", buyerId = "", staffId = ""] = userIds;
  // Xendit's webhook for this run may still land; let it settle, then go round until nothing is left.
  await sleep(4000);
  const listings = (await admin.from("listings").select("id, ticket_path").eq("seller_id", sellerId)).data ?? [];
  const listingIds = [...new Set([listingId, ...listings.map((l) => l.id)].filter(Boolean))];
  const orderIds = [
    ...new Set([orderId, ...((await admin.from("orders").select("id").eq("buyer_id", buyerId)).data ?? []).map((o) => o.id)].filter(Boolean)),
  ];
  for (const o of orderIds) {
    const photos = (await admin.storage.from("evidence").list(o)).data ?? [];
    if (photos.length) await admin.storage.from("evidence").remove(photos.map((p) => `${o}/${p.name}`));
  }
  const paths = listings.map((l) => l.ticket_path).filter((p): p is string => !!p);
  if (paths.length) await admin.storage.from("tickets").remove(paths);
  for (let round = 0; round < 3; round++) {
    if (orderIds.length) {
      await admin.from("dispute_replies").delete().in("order_id", orderIds);
      await admin.from("disputes").delete().in("order_id", orderIds);
      await admin.from("orders").delete().in("id", orderIds);
    }
    await admin.from("payments").delete().eq("buyer_id", buyerId);
    if (listingIds.length) {
      await admin.from("payments").delete().in("listing_id", listingIds);
      await admin.from("listings").delete().in("id", listingIds);
    }
    if (!listingIds.length || !(await admin.from("listings").select("id").in("id", listingIds)).data?.length) break;
    await sleep(2000);
  }
  // Staff file reads keep their row when the account goes (staff_id set null), so they go first.
  await admin.from("file_access").delete().eq("staff_id", staffId);
  if (listingIds.length) await admin.from("file_access").delete().in("ref", [...listingIds, ...orderIds]);
  const users = await Promise.all(userIds.map((id) => admin.auth.admin.deleteUser(id)));
  const left = {
    listings: listingIds.length ? ((await admin.from("listings").select("id").in("id", listingIds)).data ?? []).length : 0,
    orders: orderIds.length ? ((await admin.from("orders").select("id").in("id", orderIds)).data ?? []).length : 0,
    payments: ((await admin.from("payments").select("id").eq("buyer_id", buyerId)).data ?? []).length,
    feedback: ((await admin.from("beta_feedback").select("account_id").in("account_id", userIds)).data ?? []).length,
    files: (paths.length ? ((await admin.storage.from("tickets").list("", { search: listingIds[0] ?? "-" })).data ?? []).length : 0),
  };
  const userError = users.find((u) => u.error)?.error?.message;
  check(
    "cleanup: the run's accounts, listing, order, QRIS, claim, files and feedback are gone",
    !userError && Object.values(left).every((n) => n === 0),
    JSON.stringify({ userError, left })
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

// Puts the demo back where a presentation starts: every seed listing on sale again with the seats
// it started with, the demo accounts holding one order in every phase (the same five the sample
// personas see), and the demo seller owning the seed listing under her name plus one flagged
// listing waiting in the admin queue. Presenter only, behind the same gate as the demo accounts.
// Orders of real accounts are left alone.
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { demoKeyAllowed, demoMode } from "@/lib/demo-key";
import { SEED_LISTINGS, seedEvents } from "@/lib/mock/seed";
import { seedOrders } from "@/lib/mock/seed-orders";
import { SAMPLE_SIGNALS, publicSellerName } from "@/lib/listings/rules";
import { rowsFromOrder } from "@/lib/orders/map";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { DEMO_ACCOUNTS } from "@/lib/supabase/demo";
import { ensureDemoAccount } from "@/lib/supabase/demo-accounts";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const noStore = { "Cache-Control": "private, no-store" };
const fail = (status: number, error: string) => {
  // A reset that breaks halfway leaves the demo accounts empty, so the reason has to reach the log.
  if (status >= 500) console.error("[demo reset] failed:", error);
  return NextResponse.json({ error }, { status, headers: noStore });
};

/** Stable ids, so a presenter's links keep working across resets. */
const demoOrderId = (seedId: string) => seedId.replace("or-seed-", "or-demo-");
/** The demo seller's flagged listing, so the review queue has something to clear or reject. */
const HELD_LISTING_ID = "ls-demo-held";

export async function POST(req: Request) {
  const admin = supabaseAdmin();
  if (!admin || demoMode() === "off") return fail(503, "akun demo tidak tersedia di server ini");
  if (!demoKeyAllowed(req)) return fail(401, "demo key salah atau belum diisi");

  try {
    const [buyer, seller, staff] = await Promise.all(
      (["BUYER", "SELLER", "ADMIN"] as const).map((persona) => ensureDemoAccount(admin, persona))
    );
    const demoIds = [buyer, seller, staff];

    // Their QRIS holds go too (docs/09 §6). An open one gives its seats back first.
    const holds = await admin.from("payments").select("id, status").in("buyer_id", demoIds);
    if (holds.error) return fail(500, holds.error.message);
    for (const h of holds.data.filter((h) => h.status === "pending")) {
      const shut = await admin.rpc("close_payment", { p_id: h.id, p_status: "canceled" });
      if (shut.error) return fail(500, shut.error.message);
    }

    // Their scans at the door go too (docs/09 §8), so the next rehearsal's door starts empty: by
    // order, by sample ticket, and by the barcodes of their tickets, which a copy went in on.
    const doomed = await Promise.all([
      admin.from("orders").select("id, listing_id").in("buyer_id", demoIds),
      admin.from("orders").select("id, listing_id").like("id", "or-demo-%"),
    ]);
    const doomedError = doomed.find((r) => r.error)?.error;
    if (doomedError) return fail(500, doomedError.message);
    const leaving = doomed.flatMap((r) => r.data ?? []);
    if (leaving.length) {
      const listingIds = [...new Set(leaving.flatMap((o) => (o.listing_id ? [o.listing_id] : [])))];
      const codes = listingIds.length ? await admin.from("listing_barcodes").select("barcode_hmac").in("listing_id", listingIds) : null;
      if (codes?.error) return fail(500, codes.error.message);
      const units = [...leaving.map((o) => `order:${o.id}`), ...(codes?.data ?? []).map((c) => c.barcode_hmac)];
      const scans = await Promise.all([
        admin.from("gate_scans").delete().in("order_id", leaving.map((o) => o.id)),
        admin.from("gate_scans").delete().in("unit", units),
      ]);
      const scanError = scans.find((r) => r.error)?.error;
      if (scanError) return fail(500, scanError.message);
    }

    // The demo accounts' orders, and whatever an earlier reset seeded. Their claims go with them.
    const removed = await Promise.all([
      admin.from("orders").delete().in("buyer_id", demoIds).select("id"),
      admin.from("orders").delete().like("id", "or-demo-%").select("id"),
    ]);
    const removeError = removed.find((r) => r.error)?.error;
    if (removeError) return fail(500, removeError.message);
    // With their orders gone, a paid hold left behind would write its order again on the next
    // read, so the holds go as well.
    const holdsError = (await admin.from("payments").delete().in("buyer_id", demoIds)).error;
    if (holdsError) return fail(500, holdsError.message);

    // Every seed listing on sale again, with the seats it started with and no clearance from a
    // rehearsal. Shows are left as they are: every seed show is a real one since 29 Oct 2026, so a
    // show that is cancelled or moved was cancelled or moved by staff, and a reset putting it back
    // on sale would undo that (production audit 2 Nov 2026, B1). So are their listings, and no demo
    // order goes on such a show, since its dates come from the seed (review, 4 Nov 2026): only a
    // show still scheduled at its seed time is restored. A rehearsal of a cancellation makes a
    // throwaway show of its own, as cancel:check does.
    const seededAt = new Map(seedEvents().map((e) => [e.id, Date.parse(e.dateISO)]));
    const shows = await admin.from("events").select("id, status, starts_at").in("id", [...seededAt.keys()]);
    if (shows.error) return fail(500, shows.error.message);
    const asSeeded = new Set(shows.data.filter((e) => e.status === "scheduled" && Date.parse(e.starts_at) === seededAt.get(e.id)).map((e) => e.id));
    const restored = await Promise.all(
      SEED_LISTINGS.filter((l) => asSeeded.has(l.eventId)).map((l) =>
        admin.from("listings").update({ quantity: l.quantity, status: l.status, cleared_at: null }).eq("id", l.id).select("id")
      )
    );
    const restoreError = restored.find((r) => r.error)?.error;
    if (restoreError) return fail(500, restoreError.message);

    // What the demo seller posted in earlier runs goes, with its ticket file. One a real buyer's
    // order or QRIS payment still points at is withdrawn instead, since those keep their listing.
    const seedIds = SEED_LISTINGS.map((l) => l.id);
    const posted = await admin.from("listings").select("id, ticket_path").eq("seller_id", seller).not("id", "in", `(${[...seedIds, HELD_LISTING_ID].join(",")})`);
    if (posted.error) return fail(500, posted.error.message);
    const postedIds = posted.data.map((l) => l.id);
    if (postedIds.length) {
      const [referenced, paidFor] = await Promise.all([
        admin.from("orders").select("listing_id").in("listing_id", postedIds),
        admin.from("payments").select("listing_id").in("listing_id", postedIds),
      ]);
      if (referenced.error || paidFor.error) return fail(500, (referenced.error ?? paidFor.error)!.message);
      const inUse = new Set<string | null>([...referenced.data.map((o) => o.listing_id), ...paidFor.data.map((p) => p.listing_id)]);
      const unused = postedIds.filter((id) => !inUse.has(id));
      const files = posted.data.filter((l) => !inUse.has(l.id) && l.ticket_path).map((l) => l.ticket_path!);
      const cleared = await Promise.all([
        unused.length ? admin.from("listings").delete().in("id", unused) : Promise.resolve({ error: null }),
        inUse.size ? admin.from("listings").update({ status: "cancelled" }).in("id", [...inUse] as string[]) : Promise.resolve({ error: null }),
        files.length ? admin.storage.from("tickets").remove(files) : Promise.resolve({ error: null }),
      ]);
      const clearError = cleared.find((r) => r.error)?.error;
      if (clearError) return fail(500, clearError.message);
    }

    // The seed listing under her name is hers, so her dashboard shows a real listing, and one
    // flagged listing of hers waits in the admin queue.
    const sellerName = publicSellerName(DEMO_ACCOUNTS.SELLER.name);
    const linked = await admin.from("listings").update({ seller_id: seller }).in("id", seedIds).eq("seller_name", sellerName);
    if (linked.error) return fail(500, linked.error.message);
    const flagged = SAMPLE_SIGNALS.edited;
    const HELD_EVENT_ID = "ev-westlife-jakarta";
    // On a show staff have changed, the flagged listing is not put back in the queue.
    const heldListing = !asSeeded.has(HELD_EVENT_ID) ? { error: null } : await admin.from("listings").upsert({
      id: HELD_LISTING_ID,
      event_id: HELD_EVENT_ID,
      tier_id: "t-wl-cat3",
      seller_id: seller,
      seller_name: sellerName,
      ask_price: 2_000_000,
      face_value: 1_850_000,
      quantity: 1,
      splittable: false,
      gate_ktp: false,
      status: "review",
      late_listing: false,
      autofilled: flagged.autofilled,
      forgery_score: flagged.forgeryScore,
      pdf_suspicious: flagged.pdfSuspicious,
      barcode_duplicate: false,
      extraction: { source: "sample", sample: "edited" },
    });
    if (heldListing.error) return fail(500, heldListing.error.message);

    // One order in every phase. The claim in review is against the demo seller, and the staff
    // account decided the one already settled.
    const [events, listings] = await Promise.all([
      admin.from("events").select("id"),
      admin.from("listings").select("id").in("id", SEED_LISTINGS.map((l) => l.id)),
    ]);
    if (events.error || listings.error) return fail(500, (events.error ?? listings.error)!.message);
    const eventIds = new Set(events.data.map((e) => e.id));
    const listingIds = new Set(listings.data.map((l) => l.id));
    const rows = seedOrders().filter((o) => asSeeded.has(o.eventId)).map((o) =>
      rowsFromOrder(
        { ...o, id: demoOrderId(o.id) },
        { buyerId: buyer, sellerId: o.sellerName === sellerName ? seller : null, decidedBy: staff, eventIds, listingIds }
      )
    );
    const ordersIn = await admin.from("orders").insert(rows.map((r) => r.order));
    if (ordersIn.error) return fail(500, ordersIn.error.message);
    const claims = rows.flatMap((r) => (r.dispute ? [r.dispute] : []));
    const claimsIn = await admin.from("disputes").insert(claims);
    if (claimsIn.error) return fail(500, claimsIn.error.message);

    revalidateTag("catalogue", { expire: 0 });
    return NextResponse.json(
      { ok: true, orders: rows.length, listings: restored.slice(0, SEED_LISTINGS.length).filter((r) => r.data?.length).length },
      { headers: noStore }
    );
  } catch (e) {
    return fail(500, e instanceof Error ? e.message : String(e));
  }
}

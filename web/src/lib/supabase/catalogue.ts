// The catalogue from Supabase, read on the server with the publishable key: public rows
// under RLS, nothing private. Without the env, or when the read fails, it returns null and
// the app keeps running on the sample seed.
import { createClient } from "@supabase/supabase-js";
import { unstable_cache } from "next/cache";
import type { Category, EventItem, Listing } from "@/lib/mock/types";
import { GRACE_SECONDS } from "@/lib/payments/hold";
import { eventPoster } from "@/lib/poster";
import { supabaseAdmin } from "./admin";
import { supabasePublicEnv } from "./env";
import type { Database } from "./types";

if (typeof window !== "undefined") throw new Error("lib/supabase/catalogue hanya boleh dipakai di server");

export type CatalogueData = { events: EventItem[]; listings: Listing[] };

/**
 * QRIS holds nobody paid give their seats back before the listings are counted (docs/09 §6).
 * Runs whenever the catalogue is rebuilt, so the seats come back without anyone watching the clock.
 */
async function releaseUnpaidHolds() {
  const admin = supabaseAdmin();
  if (!admin) return;
  const { error } = await admin.rpc("expire_payments", { p_grace_seconds: GRACE_SECONDS });
  if (error) console.error("[catalogue] could not release unpaid QRIS holds:", error.message);
}

async function fetchCatalogue(url: string, key: string): Promise<CatalogueData> {
  await releaseUnpaidHolds();
  const db = createClient<Database>(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const [ev, ti, ls] = await Promise.all([
    db.from("catalogue_events").select("*").order("starts_at"),
    db.from("tiers").select("id, event_id, name, face_value").order("sort"),
    db
      .from("listings")
      .select("id, event_id, tier_id, seller_name, ask_price, face_value, quantity, splittable, gate_ktp, autofilled, forgery_score, pdf_suspicious, barcode_duplicate, cleared_at, seat:checks->ai->facts->>seat, barcodes_read:checks->>barcodes")
      .eq("status", "active")
      .order("created_at"),
  ]);
  const error = ev.error ?? ti.error ?? ls.error;
  if (error) throw new Error(error.message);

  // A cancelled show leaves the catalogue: nothing about it can be bought or sold any more, and
  // its orders read their own snapshot. So does a show priced in anything but rupiah: the three
  // test shows paid in USDC are history (archive/web3-2026-12).
  const events: EventItem[] = (ev.data ?? []).flatMap((e) =>
    e.id && e.title && e.starts_at && e.category && e.venue && e.city && e.status !== "cancelled" && (e.currency ?? "IDR") === "IDR"
      ? [{
          id: e.id,
          title: e.title,
          category: e.category as Category,
          dateISO: e.starts_at,
          venue: e.venue,
          city: e.city,
          image: e.image_url ?? eventPoster(e.id),
          imageCredit: e.image_credit ?? undefined,
          tiers: (ti.data ?? []).filter((t) => t.event_id === e.id).map((t) => ({ id: t.id, name: t.name, faceValue: t.face_value })),
          fromPrice: e.from_price ?? 0,
          listingCount: e.listing_count ?? 0,
          featured: !!e.featured,
          transferPolicy: e.transfer_policy,
          capPct: e.cap_pct ?? undefined,
          letterTemplateUrl: e.letter_template_url ?? undefined,
          postponed: e.status === "postponed",
        }]
      : []
  );
  // Their listings leave with them: the browser gets the catalogue on every page, and a listing of
  // a show it does not have would only carry the old show's ids and prices along.
  const shown = new Set(events.map((e) => e.id));
  const listings: Listing[] = (ls.data ?? []).filter((l) => shown.has(l.event_id)).map((l) => ({
    id: l.id,
    eventId: l.event_id,
    tierId: l.tier_id,
    sellerName: l.seller_name,
    askPrice: l.ask_price,
    faceValue: l.face_value,
    quantity: l.quantity,
    splittable: l.splittable,
    status: "active",
    gateKtp: l.gate_ktp,
    ai: {
      autofilled: l.autofilled,
      forgeryScore: l.forgery_score,
      barcodeDuplicate: l.barcode_duplicate,
      pdfSuspicious: l.pdf_suspicious,
    },
    cleared: !!l.cleared_at,
    // Only the seat leaves listings.checks, and whether a real file was read: the rest is for the
    // seller and staff.
    seat: l.seat || null,
    realTicket: l.barcodes_read != null,
  }));
  return { events, listings };
}

// Shared across requests for 30 seconds: every page needs the catalogue, and the database
// sits in Singapore. Anything that changes a listing should call revalidateTag("catalogue").
const cachedCatalogue = unstable_cache(fetchCatalogue, ["catalogue"], { revalidate: 30, tags: ["catalogue"] });

/** A show staff cancelled: out of the catalogue, but a link to it says so (UX review 5 Nov 2026, decision 5). */
export type CancelledShow = { id: string; title: string; dateISO: string; venue: string; city: string; cancelledAt: string | null };

/**
 * The cancelled show behind an id the catalogue does not have, or null. Read only then, and apart
 * from the catalogue, so cancelled shows never travel to the browser with it. Any failure reads as
 * "not a cancelled show", and the page falls back to not found.
 */
export async function loadCancelledShow(id: string): Promise<CancelledShow | null> {
  const env = supabasePublicEnv();
  if (!env) return null;
  try {
    const db = createClient<Database>(env.url, env.key, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await db
      .from("catalogue_events")
      .select("id, title, starts_at, venue, city, status, cancelled_at")
      .eq("id", id)
      .maybeSingle();
    if (error || !data || data.status !== "cancelled" || !data.id || !data.title || !data.starts_at) return null;
    return { id: data.id, title: data.title, dateISO: data.starts_at, venue: data.venue ?? "", city: data.city ?? "", cancelledAt: data.cancelled_at };
  } catch {
    return null;
  }
}

export async function loadCatalogue(): Promise<CatalogueData | null> {
  const env = supabasePublicEnv();
  if (!env) return null;
  try {
    return await cachedCatalogue(env.url, env.key);
  } catch (e) {
    console.error("[catalogue] Supabase read failed, using the sample seed:", e instanceof Error ? e.message : e);
    return null;
  }
}

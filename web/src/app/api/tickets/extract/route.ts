// Fills the sell form in from a ticket PDF (docs/09 §5.1): the text, with every name and number taken
// out, goes to the model with the categories of every show on sale, and the answer comes back as a
// suggestion the seller confirms. Nothing is stored. Off unless this server has an AI provider
// (docs/config/01), so lummy.id answers "not available" until the Claude key is in place there.
import { nearTeam } from "@/lib/near/team";
import { FEATURES } from "@/lib/features";
import { verificationUrl } from "@/lib/tickets/near-ai";
import { NextResponse } from "next/server";
import { isEventOver } from "@/lib/mock/seed";
import { resaleAllowed } from "@/lib/mock/transfer";
import { RATE_REFUSED, takeAttempt } from "@/lib/rate";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { loadCatalogue } from "@/lib/supabase/catalogue";
import { currentUser } from "@/lib/supabase/session";
import { aiProvider } from "@/lib/tickets/ai";
import { MAX_TICKET_BYTES, TicketError } from "@/lib/tickets/analyze";
import { MIN_HOLDER_CHARS } from "@/lib/tickets/checks";
import { catalogueTiers, fillAllowed, namesToTakeOut, readTicketFacts } from "@/lib/tickets/fill";
import { TICKET_ERRORS } from "@/lib/tickets/server";
import { errorBody } from "@/lib/route-errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

const noStore = { "Cache-Control": "private, no-store" };
const fail = (status: number, error: string, code?: string) => NextResponse.json({ ...errorBody(error), code }, { status, headers: noStore });

/** Whether this server fills the form in from a ticket, and which AI reads it, for the page to name. */
export async function GET() {
  // The sell page names who reads the ticket, and for a team account that is NEAR AI.
  const onNear = FEATURES.showcase && !!process.env.NEAR_AI_API_KEY && nearTeam(await currentUser().catch(() => null));
  const by = onNear ? "near" : aiProvider();
  return NextResponse.json({ available: !!by, by }, { headers: noStore });
}

export async function POST(req: Request) {
  if (!aiProvider()) return fail(503, "isi otomatis belum aktif di server ini", "off");
  const user = await currentUser();
  if (!user) return fail(401, "masuk dulu untuk mengisi dari tiket");

  const form = await req.formData().catch(() => null);
  const file = form?.get("ticket");
  if (!(file instanceof File)) return fail(400, "kirim file PDF tiketnya");
  if (file.size > MAX_TICKET_BYTES) return fail(413, TICKET_ERRORS.too_big, "too_big");
  // The original buyer's name is what keeps it out of the text the model reads, so it comes first.
  const holder = form?.get("holder");
  const typed = typeof holder === "string" ? holder.trim() : "";
  if (typed.length < MIN_HOLDER_CHARS) return fail(400, "ketik dulu nama pemesan asli, supaya ikut dibuang sebelum tiketnya dibaca", "need_holder");
  const names = namesToTakeOut(user, typed);
  // Counted only once the request could go to the model: in the database, so every instance sees
  // the same count (lib/rate.ts), and in this instance's memory too, which is the whole brake on a
  // server without a database and the fallback if the database count fails.
  const admin = supabaseAdmin();
  const allowed = (admin ? await takeAttempt(admin, user.id, "ai_fill") : true) && fillAllowed(user.id);
  if (!allowed) return fail(429, RATE_REFUSED.ai_fill);

  const events = ((await loadCatalogue())?.events ?? []).filter((e) => !isEventOver(e) && resaleAllowed(e.transferPolicy));
  if (!events.length) return NextResponse.json({ outcome: "no_shows" }, { headers: noStore });

  try {
    // Every word of the typed name must be printed on the ticket, or nothing is sent (holder_not_found).
    // A team account reads on NEAR AI, with a receipt it can check (lib/near/team.ts).
    const onNear = FEATURES.showcase && nearTeam(user) && !!process.env.NEAR_AI_API_KEY;
    const out = await readTicketFacts(new Uint8Array(await file.arrayBuffer()), { holder: typed, names }, catalogueTiers(events), onNear ? 25_000 : undefined, onNear ? "near" : undefined);
    if (!out.ok) return NextResponse.json({ outcome: out.reason }, { headers: noStore });
    // The show is read on its own, so a category the catalogue lacks still finds it; none is an answer too.
    const event = events.find((e) => e.id === out.facts.showId);
    return NextResponse.json({ outcome: "filled", facts: out.facts, eventId: event?.id ?? null, ...(out.receipt?.signature ? { receiptUrl: verificationUrl(out.receipt) } : {}) }, { headers: noStore });
  } catch (e) {
    if (e instanceof TicketError) return fail(422, TICKET_ERRORS[e.code], e.code);
    console.error("ticket fill failed:", e);
    return fail(500, "isi otomatis gagal, isi sendiri ya");
  }
}

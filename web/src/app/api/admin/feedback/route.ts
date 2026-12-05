// Every beta tester's latest feedback, newest first, for staff (Admin, Beta tab). Read with the
// server's key, since beta_feedback has no grant for the browser roles.
import { NextResponse } from "next/server";
import type { FeedbackAnswers, FeedbackEntry } from "@/lib/feedback";
import { errorBody } from "@/lib/route-errors";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/supabase/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const noStore = { "Cache-Control": "private, no-store" };
const fail = (status: number, error: string) => NextResponse.json(errorBody(error), { status, headers: noStore });

export async function GET() {
  const admin = supabaseAdmin();
  if (!admin) return fail(503, "database belum tersambung di server ini");
  const user = await currentUser();
  if (!user) return fail(401, "masuk dulu");
  if (!user.staff) return fail(403, "khusus staf");

  const rows = await admin.from("beta_feedback").select("account_id, answers, updated_at").order("updated_at", { ascending: false }).limit(200);
  if (rows.error) return fail(500, rows.error.message);
  const ids = (rows.data ?? []).map((r) => r.account_id);
  const profiles = ids.length ? await admin.from("profiles").select("id, full_name").in("id", ids) : { data: [], error: null };
  if (profiles.error) return fail(500, profiles.error.message);
  const names = new Map((profiles.data ?? []).map((p) => [p.id, p.full_name]));
  const emails = new Map<string, string>();
  for (const id of ids) {
    const u = await admin.auth.admin.getUserById(id);
    if (u.data.user?.email) emails.set(id, u.data.user.email);
  }
  const entries: FeedbackEntry[] = (rows.data ?? []).map((r) => ({
    email: emails.get(r.account_id) ?? "",
    name: names.get(r.account_id) ?? "",
    updatedAt: r.updated_at,
    answers: r.answers as FeedbackAnswers,
  }));
  return NextResponse.json({ entries }, { headers: noStore });
}

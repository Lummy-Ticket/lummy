// A beta tester's feedback (/masukan, lib/feedback.ts): GET reads the signed-in account's own answers
// so the page can show them again, POST saves them, one row per account (the latest answers win).
// Server only (beta_feedback has no grant for the browser roles); staff read them through
// api/admin/feedback.
import { NextResponse, type NextRequest } from "next/server";
import { feedbackOf, type FeedbackAnswers } from "@/lib/feedback";
import { postedFromThisSite, publicOrigin } from "@/lib/public-origin";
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
  const { data, error } = await admin.from("beta_feedback").select("answers, updated_at").eq("account_id", user.id).maybeSingle();
  if (error) return fail(500, error.message);
  return NextResponse.json(
    { answers: (data?.answers as FeedbackAnswers | undefined) ?? null, updatedAt: data?.updated_at ?? null },
    { headers: noStore }
  );
}

export async function POST(req: NextRequest) {
  const admin = supabaseAdmin();
  if (!admin) return fail(503, "database belum tersambung di server ini");
  if (!postedFromThisSite(req.headers, publicOrigin(req))) return fail(403, "permintaan ini bukan dari halaman Lummy");
  const user = await currentUser();
  if (!user) return fail(401, "masuk dulu");
  const parsed = feedbackOf(await req.json().catch(() => null));
  if (!parsed.ok) return fail(400, parsed.error);
  const at = new Date().toISOString();
  const { error } = await admin
    .from("beta_feedback")
    .upsert({ account_id: user.id, answers: parsed.answers, updated_at: at }, { onConflict: "account_id" });
  if (error) return fail(500, error.message);
  return NextResponse.json({ ok: true, updatedAt: at }, { headers: noStore });
}

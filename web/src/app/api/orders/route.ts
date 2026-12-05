// Buying with an account. The seats are claimed in one database call, so two buyers pressing Pay
// together cannot both get them, and the price, fee and stamp duty are worked out from the listing
// (lib/orders/create), never taken from the browser. Payment here is simulated. Once QRIS is switched
// on (docs/09 §6), an ordinary account pays through POST /api/payments instead.
import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { notifyOrderPaid } from "@/lib/email/notify";
import { checkPurchase, orderInsert } from "@/lib/orders/create";
import { HELD } from "@/lib/orders/map";
import { moneyNow, unpaidOrderAllowed } from "@/lib/orders/unpaid";
import { xenditConfig, xenditKeyIsLive } from "@/lib/payments/xendit";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { isDemoEmail } from "@/lib/supabase/demo";
import { currentUser } from "@/lib/supabase/session";
import { errorBody } from "@/lib/route-errors";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * While payment is simulated, buying costs nothing, so one account could empty the catalogue
 * everyone shares. An ordinary account holds at most this many open orders at a time; demo
 * accounts (presenters, behind the demo key) and staff are not limited.
 */
const OPEN_ORDER_LIMIT = 3;
const noStore = { "Cache-Control": "private, no-store" };
const fail = (status: number, error: string) => NextResponse.json(errorBody(error), { status, headers: noStore });

export async function POST(req: Request) {
  const admin = supabaseAdmin();
  if (!admin) return fail(503, "database belum tersambung di server ini");
  const user = await currentUser();
  if (!user) return fail(401, "masuk dulu untuk membeli");

  const body = (await req.json().catch(() => null)) as { listingId?: unknown; quantity?: unknown } | null;
  const listingId = typeof body?.listingId === "string" ? body.listingId : "";
  const quantity = Number(body?.quantity);
  if (!/^[\w-]{1,64}$/.test(listingId)) return fail(400, "listing tidak dikenal");
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 8) return fail(400, "jumlah tiket 1 sampai 8");

  const ordinary = !user.staff && !isDemoEmail(user.email);
  // With QRIS on, the money has to come through it; this straight path stays for presenters and
  // staff, and once money is real, for the seed listings only (lib/orders/unpaid). A live key
  // without its webhook token leaves QRIS off but money real: this path stays shut too.
  const qris = xenditConfig();
  if (ordinary && (qris || xenditKeyIsLive())) return fail(409, "pembayaran sekarang lewat QRIS: muat ulang halaman checkout");
  if (!unpaidOrderAllowed(listingId, moneyNow())) {
    return fail(409, "beli tanpa bayar sudah ditutup karena pembayaran sungguhan: bayar lewat QRIS");
  }
  if (ordinary) {
    const open = await admin.from("orders").select("id", { count: "exact", head: true }).eq("buyer_id", user.id).in("escrow_status", HELD);
    if (open.error) return fail(500, open.error.message);
    if ((open.count ?? 0) >= OPEN_ORDER_LIMIT) {
      return fail(429, `selama pembayaran masih simulasi, satu akun paling banyak punya ${OPEN_ORDER_LIMIT} pesanan berjalan`);
    }
  }

  const check = await checkPurchase(admin, user.id, listingId);
  if (!check.ok) return fail(check.status, check.error);
  const purchase = check.purchase;

  const claim = await admin.rpc("claim_listing", { p_listing_id: listingId, p_quantity: quantity });
  if (claim.error) return fail(500, claim.error.message);
  // Nothing claimed comes back as a row of nulls, not as null.
  if (!claim.data?.id) return fail(409, "tiketnya baru saja dibeli orang lain, atau jumlahnya tidak tersedia");
  const giveBack = () => admin.rpc("release_listing", { p_listing_id: listingId, p_quantity: quantity });

  // The show's end starts the window.
  const endsAt = purchase.scheduledEnd;

  const { data: order, error: orderError } = await admin
    .from("orders")
    .insert(orderInsert(user.id, purchase, quantity, { endsAt }))
    .select("id")
    .single();
  if (orderError || !order) {
    await giveBack();
    return fail(500, orderError?.message ?? "pesanan gagal disimpan");
  }

  // The catalogue shows what is left on sale: expire it now, not in 30 seconds.
  revalidateTag("catalogue", { expire: 0 });
  notifyOrderPaid(admin, order.id);
  return NextResponse.json({ id: order.id }, { headers: noStore });
}

// What /api/admin/metrics answers: counts per rolling week, newest first, and the total.
export type MetricRow = { key: "accounts" | "listings" | "held" | "requests" | "orders" | "claims"; weeks: number[]; total: number };
export type BetaMetrics = { rows: MetricRow[]; reviewHours: number | null; since: string; goNoGo: GoNoGo };

/**
 * The launch's go/no-go (team plan of 1 Dec 2026): at least ten orders paid with real money that went
 * the whole way, the seller paid after the show, by Wed 20 Jan 2027. Test-mode and simulated orders
 * never count (decided 2 Dec 2026), and neither does a purchase by a demo or staff account.
 */
export const GO_NO_GO = { target: 10, deadline: "2027-01-20" } as const;
export type GoNoGo = {
  /** Real money, paid out to the seller. */
  done: number;
  /** Real money, still held: before the show, in the claim window, or in a claim. */
  open: number;
  /** Real money that went back to the buyer. */
  refunded: number;
  /** Test-mode orders that went the whole way: a rehearsal, shown so nobody counts them. */
  testDone: number;
  target: number;
  deadline: string;
};
export type GoNoGoOrder = { buyerId: string | null; sellerId: string | null; status: string; testMode: boolean | null };

/** `testMode` is null for an order with no QRIS payment behind it (simulated). */
export function goNoGo(orders: GoNoGoOrder[], isTeam: (id: string | null) => boolean, isDemo: (id: string | null) => boolean): GoNoGo {
  const counted = orders.filter((o) => !!o.buyerId && !isTeam(o.buyerId) && !isDemo(o.buyerId) && !isDemo(o.sellerId));
  const real = counted.filter((o) => o.testMode === false);
  return {
    done: real.filter((o) => o.status === "Released").length,
    open: real.filter((o) => o.status === "Listed" || o.status === "Funded" || o.status === "DisputeWindow").length,
    refunded: real.filter((o) => o.status === "Refunded").length,
    testDone: counted.filter((o) => o.testMode === true && o.status === "Released").length,
    ...GO_NO_GO,
  };
}

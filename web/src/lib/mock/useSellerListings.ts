import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { ListingChecks } from "@/lib/tickets/checks";
import type { ListingAI } from "./types";
import { capOf, getEventById, seedEvents } from "./seed";

export type SellerListingStatus = "active" | "sold" | "review" | "rejected";

export interface SellerListing {
  id: string;
  eventId: string;
  eventTitle: string;
  tierName: string;
  askPrice: number;
  faceValue: number;
  quantity: number;
  status: SellerListingStatus;
  views: number;
  ai: ListingAI;
  createdAtISO: string;
  /** Held because it was listed close to doors, not because the AI flagged it. */
  lateListing?: boolean;
  /** The venue checks ID, so the seller staged a KTP photo for the buyer at listing time. */
  gateKtp?: boolean;
  /** What the check of a real ticket PDF found. Absent for sample tickets. */
  checks?: ListingChecks | null;
}

const DAY = 86_400_000;

/**
 * The sample seller's live listing: two tickets on the soonest show at least a week away whose rules
 * allow a 10% markup, worked out when the page loads, so it never sits on a show that is over.
 */
function liveSample(now: number): SellerListing[] {
  const show = seedEvents()
    .filter((e) => Date.parse(e.dateISO) > now + 7 * DAY && e.transferPolicy !== "no_resale" && capOf(e) >= 110 && e.tiers.length > 0)
    .sort((a, b) => a.dateISO.localeCompare(b.dateISO))[0];
  if (!show) return [];
  const tier = show.tiers[Math.min(1, show.tiers.length - 1)];
  return [{
    id: "sl-1", eventId: show.id, eventTitle: show.title, tierName: tier.name,
    askPrice: Math.round((tier.faceValue * 1.1) / 10_000) * 10_000, faceValue: tier.faceValue, quantity: 2, status: "active", views: 142,
    ai: { autofilled: true, forgeryScore: 8, barcodeDuplicate: false, pdfSuspicious: false },
    createdAtISO: new Date(now - 9 * DAY).toISOString(),
  }];
}

// The sample seller's own listings: one on sale (above), one sold on Ye, the show that has happened
// (whose buyer's claim waits in the admin queue, lib/mock/seed-orders.ts), and one held for a check
// since this morning on Westlife CAT 3, as the presenter's reset holds one in the database
// (api/demo/reset, ls-demo-held).
const SEED: SellerListing[] = [
  ...liveSample(Date.now()),
  {
    id: "sl-2", eventId: "ev-ye-jakarta", eventTitle: "Ye Live in Jakarta",
    tierName: "Festival A", askPrice: 4_200_000, faceValue: 3_500_000, quantity: 1, status: "sold", views: 310,
    ai: { autofilled: true, forgeryScore: 7, barcodeDuplicate: false, pdfSuspicious: false },
    createdAtISO: "2026-10-06T14:00:00+07:00",
  },
  {
    id: "sl-3", eventId: "ev-westlife-jakarta", eventTitle: "Westlife 25: The Anniversary World Tour, Jakarta",
    tierName: "CAT 3", askPrice: 2_000_000, faceValue: 1_850_000, quantity: 1, status: "review", views: 12,
    ai: { autofilled: true, forgeryScore: 78, barcodeDuplicate: false, pdfSuspicious: true },
    createdAtISO: new Date(Date.now() - 5 * 3_600_000).toISOString(),
  },
];

interface SellerState {
  listings: SellerListing[];
  add: (l: Omit<SellerListing, "id" | "createdAtISO" | "views">) => void;
  /** Staff clearing a held listing. The sell flow promises this queue exists. */
  approve: (id: string) => void;
  reject: (id: string) => void;
}

export const useSellerListings = create<SellerState>()(
  persist(
    (set) => ({
      listings: SEED,
      add: (l) =>
        set((s) => ({
          listings: [
            { ...l, id: "sl-" + Date.now(), createdAtISO: new Date().toISOString(), views: 0 },
            ...s.listings,
          ],
        })),
      approve: (id) =>
        set((s) => ({
          listings: s.listings.map((l) => (l.id === id ? { ...l, status: "active" } : l)),
        })),
      reject: (id) =>
        set((s) => ({
          listings: s.listings.map((l) => (l.id === id ? { ...l, status: "rejected" } : l)),
        })),
    }),
    {
      name: "lummy:seller",
      // v1: real shows replaced the made-up ones on 23 Oct 2026. The sample listings start over; a
      // listing made in this browser stays while its show is still in the catalogue. v2 (29 Oct 2026):
      // the made-up sample show is gone, so its sold listing became one on Ye. v3 (5 Dec 2026): the
      // listing on sale moves with the calendar, and the held one is on Westlife, as in the database.
      version: 3,
      migrate: (persisted) => {
        const stored = (persisted as { listings?: SellerListing[] } | null)?.listings ?? [];
        const made = stored.filter((l) => !SEED.some((s) => s.id === l.id) && !!getEventById(l.eventId));
        return { listings: [...made, ...SEED] };
      },
    }
  )
);

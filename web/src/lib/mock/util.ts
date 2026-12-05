// Money and date helpers.
import { FEATURES } from "../features";

// Fee model (docs): a service fee of max(5%, IDR 25,000), waived during the beta
// (FEATURES.serviceFee), plus the e-stamp and e-signature passed through at cost once a licensed
// provider signs the letter. Until then it is not charged.
export const E_STAMP_FEE = 12000;
export const MATERAI = FEATURES.eStamp ? E_STAMP_FEE : 0;
/** The service fee once it is charged: 5% of the ticket price, at least Rp25,000. */
export const launchFee = (price: number) => Math.max(Math.round(price * 0.05), 25000);
/** The service fee a buyer pays now: nothing while the beta waives it. */
export const platformFee = (price: number) => (FEATURES.serviceFee ? launchFee(price) : 0);
/** The fee's line on a price breakdown, saying why it is 0 during the beta. */
export const FEE_LABEL = FEATURES.serviceFee
  ? { en: "Service fee (5%, min. Rp25,000)", id: "Biaya layanan (5%, min. Rp25.000)" }
  : { en: "Service fee (free during the beta)", id: "Biaya layanan (gratis selama beta)" };

// The interface is English-first, so dates render in English while amounts stay
// in rupiah, which is the currency people actually pay in.
export const formatDateTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit",
  });

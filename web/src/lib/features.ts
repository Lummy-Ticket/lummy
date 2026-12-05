// What works for real, and what is still a stand-in. A stand-in stays in the code for the sample
// personas and the demo, labelled as a sample, but an account never sees it as if it worked, and
// nothing that is not live is charged for (docs/04, "Status fitur"). Flip a flag only when the
// thing behind it is built, tested and, where it touches law, reviewed.
export const FEATURES = {
  /**
   * A certified e-signature (TTE) and e-stamp (e-meterai) on the letter of authorisation, through a
   * licensed provider (PSrE, docs/04 §4-5). Not contracted yet: the buyer gets a draft the seller
   * signs on a paper stamp, and no stamp fee is charged.
   */
  eStamp: false,
  /**
   * The seller's ID card, stored encrypted and shown to the buyer near the show with a watermark
   * (docs/02, gate KTP). Not built: the upload kept only a file name. Until it is, an account
   * cannot stage an ID card, and the buyer's page offers none.
   */
  sellerIdCard: false,
  /**
   * Real money: QRIS in live mode and payouts to the seller's bank account through Xendit
   * xenPlatform (docs/04 §5). Needs the business entity and Xendit's KYB first. Until then QRIS runs
   * in Xendit's test mode, a payout is only recorded, and the payout account says so.
   */
  payouts: false,
  /**
   * Collecting the seller penalty (SELLER_PENALTY_PCT of what a failed ticket refunds) for real:
   * taken from the seller's next payouts, or invoiced. Not built: the amount is recorded on the
   * claim, but no code takes it.
   * Apart from payouts on purpose, so real payouts alone never make a page say the penalty is
   * charged (UX review 5 Nov 2026). Until this is on, every page says it is not collected.
   */
  sellerPenalty: false,
  /**
   * The buyer's service fee, 5% of the ticket price and at least Rp25,000 (lib/mock/util.ts). Off
   * for the beta: Zahra's beta plan of 1 Dec 2026 sets the fee at 0% until the public launch
   * (planned 25 Jan 2027), so testers pay the ticket price only. Off, checkout, How it works and
   * the terms say the fee is free during the beta, and new orders record a fee of 0. Turn it on for
   * the launch; orders made before keep the fee they recorded.
   */
  serviceFee: false,
  /**
   * Real sellers. The shows are real (tasks/real-events-2026.md), but every listing on them is a
   * sample until the beta with real accounts, so each show's page says so; a fan who finds one
   * through a search engine must not take them for tickets on sale. Turn it off when real sellers
   * list there.
   */
  realListings: false,
  /**
   * Email from Lummy beyond sign-in: an order paid or sold, a claim and its ruling, staff's decision on a held listing or a show request, a show cancelled, and
   * an alert when tickets for a show someone follows go on sale (decided 23 Oct 2026: email, not
   * WhatsApp, since every account already has a verified address and a phone number would be more
   * personal data to keep). The sending is built (lib/email) and checked (npm run email:check, which
   * writes the emails to a folder instead of sending them). On since 8 Nov 2026: the mail credentials
   * have been in Vercel since 24 Oct, and a test email from production (admin, Beta tab, "Send me a
   * test email") reached a Gmail inbox, which lummy.id's DMARC p=reject allows only when SPF or DKIM
   * passes. Turned off, nothing but the sign-in link is sent, the alert buttons say so, and the
   * privacy page follows. WhatsApp and Telegram are not offered.
   */
  emails: true,
  /**
   * Nightly encrypted database backups kept with GitHub for 14 days (docs/ops/backups.md). Built,
   * but not running yet: the SUPABASE_DB_URL secret is not in GitHub, so every night's run skips.
   * Turn it on once a production run has uploaded its copy; the privacy page follows it.
   */
  backups: false,
  /**
   * Signing in with the code in the email as well as its link. On a phone the link often opens in the
   * mail app's own browser, so the visitor is signed in there and not in the browser they came from
   * (UX review, 2 Dec 2026); typing the code signs in the browser that asked. On since 5 Dec 2026,
   * when Luthfi pasted both templates in supabase/templates, which print {{ .Token }}, into Supabase
   * (Auth, Emails). Turned off, the email still carries the code, but the page no longer asks for it.
   */
  signInCode: true,
} as const;

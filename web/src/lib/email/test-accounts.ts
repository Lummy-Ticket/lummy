// The accounts that are not people (Dec 2026): the demo personas' (lib/supabase/demo) and the ones
// the checks make for a run, at the domains kept for examples (RFC 2606). Mail never reaches them
// (lib/email/send), and since the nightly deep check (scripts/deep-check.sh) lists tickets on real
// shows during the beta, their listings never reach a real follower either (lib/email/notify).
import { isDemoEmail } from "@/lib/supabase/demo";

/** The domains kept for examples. The checks make their accounts there. */
export const RESERVED = /@(?:[\w-]+\.)*example\.(?:com|net|org)$/i;

/** Whether an address belongs to a demo persona or a check's account rather than a person. */
export function isTestAddress(address: string) {
  const a = address.trim().toLowerCase();
  return isDemoEmail(a) || RESERVED.test(a);
}

/**
 * Who hears about a new listing: every follower, except when its seller is a test account, whose
 * listing reaches only test accounts (so email:check still sees its own alert, and nobody real is
 * told about a ticket that is gone a minute later). An address that could not be looked up counts
 * as a person's.
 */
export function followersToTell(sellerId: string | null, people: string[], addresses: Map<string, string | null>) {
  const seller = sellerId ? addresses.get(sellerId) : null;
  if (!seller || !isTestAddress(seller)) return people;
  return people.filter((id) => {
    const a = addresses.get(id);
    return !!a && isTestAddress(a);
  });
}

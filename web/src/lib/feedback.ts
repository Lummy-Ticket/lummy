// The beta testers' feedback form (/masukan, Dec 2026): its questions and the one check of the
// answers, shared by the page and the server (api/feedback). One answer per account, kept until the
// beta's test data is deleted before real money (tasks 13.8). It asks nothing about payment: the
// founder who invited a tester pays the Rp50,000 reward directly, so no account or e-wallet number
// is stored here. No server code here, so the browser imports it too.

export type Bi = { en: string; id: string };
export type Option<T extends string> = { value: T } & Bi;

export const ROLES = [
  { value: "seller", en: "Seller", id: "Penjual" },
  { value: "buyer", en: "Buyer", id: "Pembeli" },
  { value: "both", en: "Both", id: "Keduanya" },
] as const satisfies readonly Option<string>[];

export const CHANNELS = [
  { value: "x", en: "X (Twitter)", id: "X (Twitter)" },
  { value: "instagram", en: "Instagram", id: "Instagram" },
  { value: "whatsapp", en: "WhatsApp groups", id: "Grup WhatsApp" },
  { value: "jastip", en: "Jastip", id: "Jastip" },
  { value: "carousell", en: "Carousell", id: "Carousell" },
  { value: "never", en: "Never bought resale", id: "Belum pernah" },
  { value: "other", en: "Somewhere else", id: "Lainnya" },
] as const satisfies readonly Option<string>[];

export const SCAMMED = [
  { value: "yes", en: "Yes", id: "Pernah" },
  { value: "almost", en: "Almost", id: "Hampir" },
  { value: "no", en: "No", id: "Tidak" },
] as const satisfies readonly Option<string>[];

export const WOULD_USE = [
  { value: "yes", en: "Yes", id: "Ya" },
  { value: "maybe", en: "Maybe", id: "Mungkin" },
  { value: "no", en: "No", id: "Tidak" },
] as const satisfies readonly Option<string>[];

export const FEE_VIEW = [
  { value: "fair", en: "Fair", id: "Wajar" },
  { value: "high", en: "A bit high", id: "Agak mahal" },
  { value: "too_high", en: "Too high", id: "Terlalu mahal" },
] as const satisfies readonly Option<string>[];

type Of<T extends readonly { value: string }[]> = T[number]["value"];

export type FeedbackAnswers = {
  role: Of<typeof ROLES>;
  /** Phone and browser, as the tester names them. */
  device: string;
  /** 1 (very hard) to 5 (very easy). */
  easeSignIn: number;
  easeTask: number;
  confusing: string;
  problems: string;
  /** 1 (not at all) to 5 (fully). */
  trust: number;
  trustWhy: string;
  channels: Of<typeof CHANNELS>[];
  scammed: Of<typeof SCAMMED>;
  wouldUse: Of<typeof WOULD_USE>;
  wouldUseWhy: string;
  fee: Of<typeof FEE_VIEW>;
  /** A link to a screen recording, for the bonus. Empty when none. */
  recording: string;
  interview: boolean;
};

export const SHORT_TEXT = 120;
export const LONG_TEXT = 1500;

const pick = <T extends readonly { value: string }[]>(list: T, v: unknown): Of<T> | null =>
  typeof v === "string" && list.some((o) => o.value === v) ? (v as Of<T>) : null;
const score = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 5 ? v : null);
const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

export const FEEDBACK_INCOMPLETE = "jawaban belum lengkap: isi semua pertanyaan bertanda bintang";
export const FEEDBACK_BAD_LINK = "link rekaman harus diawali https://";

/** The answers as the server keeps them, or the one error the page shows. */
export function feedbackOf(raw: unknown): { ok: true; answers: FeedbackAnswers } | { ok: false; error: string } {
  const b = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const role = pick(ROLES, b.role);
  const scammed = pick(SCAMMED, b.scammed);
  const wouldUse = pick(WOULD_USE, b.wouldUse);
  const fee = pick(FEE_VIEW, b.fee);
  const easeSignIn = score(b.easeSignIn);
  const easeTask = score(b.easeTask);
  const trust = score(b.trust);
  const channels = Array.isArray(b.channels)
    ? [...new Set(b.channels.map((c) => pick(CHANNELS, c)).filter((c): c is Of<typeof CHANNELS> => !!c))]
    : [];
  const device = text(b.device, SHORT_TEXT);
  if (!role || !scammed || !wouldUse || !fee || !easeSignIn || !easeTask || !trust || !channels.length || !device || typeof b.interview !== "boolean") {
    return { ok: false, error: FEEDBACK_INCOMPLETE };
  }
  const recording = text(b.recording, 300);
  if (recording && !/^https:\/\/\S+$/.test(recording)) return { ok: false, error: FEEDBACK_BAD_LINK };
  return {
    ok: true,
    answers: {
      role,
      device,
      easeSignIn,
      easeTask,
      confusing: text(b.confusing, LONG_TEXT),
      problems: text(b.problems, LONG_TEXT),
      trust,
      trustWhy: text(b.trustWhy, LONG_TEXT),
      channels,
      scammed,
      wouldUse,
      wouldUseWhy: text(b.wouldUseWhy, LONG_TEXT),
      fee,
      recording,
      interview: b.interview,
    },
  };
}

/** One tester's answers, as staff read them (api/admin/feedback). */
export type FeedbackEntry = { email: string; name: string; updatedAt: string; answers: FeedbackAnswers };

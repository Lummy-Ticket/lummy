"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./Logo";
import { Mail, ShieldCheck } from "lucide-react";
import { CONTACT_EMAIL } from "@/components/legal/LegalPage";
import { TEST_MODE, feedbackHref } from "./TestModeNotice";
import { useT } from "@/lib/i18n";
import { FEATURES } from "@/lib/features";

// Only pages that exist. A footer full of "#" links reads as a template.
const cols: { en: string; id: string; links: { en: string; id: string; href: string }[] }[] = [
  {
    en: "Buy", id: "Beli",
    links: [
      { en: "Browse events", id: "Jelajah event", href: "/events" },
      { en: "My tickets", id: "Tiket saya", href: "/tickets" },
    ],
  },
  {
    en: "Sell", id: "Jual",
    links: [
      { en: "Sell a ticket", id: "Jual tiket", href: "/sell" },
      { en: "Seller dashboard", id: "Dasbor penjual", href: "/seller" },
      { en: "How selling works", id: "Cara jualan", href: "/how-it-works#selling" },
    ],
  },
  {
    en: "Lummy", id: "Lummy",
    links: [
      { en: "How it works", id: "Cara kerja", href: "/how-it-works" },
      { en: "When something goes wrong", id: "Kalau ada masalah", href: "/how-it-works#coverage" },
      { en: "About", id: "Tentang", href: "/about" },
      // Both still open by URL; linked only while the hackathon showcase is on (FEATURES.showcase).
      ...(FEATURES.showcase
        ? [
            { en: "NEAR HACKATHON entry", id: "Karya NEAR HACKATHON", href: "/near" },
            { en: "Public proof", id: "Bukti publik", href: "/proof" },
          ]
        : []),
      { en: "Privacy", id: "Privasi", href: "/privacy" },
      { en: "Terms", id: "Syarat dan ketentuan", href: "/terms" },
    ],
  },
];

/** Staff tools are worked in, not browsed: no buyer and seller links under the console or the scanner. */
const STAFF_PAGES = ["/admin", "/gate"];

export function Footer() {
  const t = useT();
  const path = usePathname() ?? "";
  if (STAFF_PAGES.some((p) => path === p || path.startsWith(`${p}/`))) return null;
  return (
    <footer className="mt-24 border-t border-neutral-light-gray-1 bg-secondary-blue-extra">
      <div className="max-w-7xl mx-auto px-5 lg:px-10 py-14 grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-[1.4fr_1fr_1fr_1fr]">
        <div className="col-span-2 md:col-span-1 flex flex-col gap-3">
          <Logo />
          <p className="text-neutral-gray text-sm max-w-xs">
            {t("Resale tickets, with your money held until the show is over.", "Tiket resale, uangmu ditahan sampai acara selesai.")}
          </p>
          <span className="mt-1 inline-flex items-center gap-2 text-sm text-primary-navy font-medium">
            <ShieldCheck className="w-4 h-4" /> {t("Every ticket checked first, every claim decided by a person.", "Tiap tiket dicek dulu, tiap klaim diputus manusia.")}
          </span>
          {/* The one address people write to: the team inbox, the same one the policy pages name. */}
          <a data-contact href={`mailto:${CONTACT_EMAIL}`} className="inline-flex items-center gap-2 text-sm text-neutral-gray hover:text-primary-navy transition w-fit">
            <Mail className="w-4 h-4" /> {CONTACT_EMAIL}
          </a>
          {TEST_MODE && (
            <a href={feedbackHref()} className="text-sm text-primary-navy font-medium w-fit">
              {t("Tried the beta? Tell us what was confusing", "Sudah coba beta? Kasih tahu kami yang membingungkan")}
            </a>
          )}
        </div>
        {cols.map((c) => (
          <div key={c.en} className="flex flex-col gap-0.5">
            <h2 className="font-semibold text-neutral-black text-base mb-2">{t(c.en, c.id)}</h2>
            {c.links.map((l) => (
              <Link key={l.en} href={l.href} prefetch={false} className="text-neutral-gray text-sm hover:text-primary-navy transition py-1.5">
                {t(l.en, l.id)}
              </Link>
            ))}
          </div>
        ))}
      </div>
      <div className="border-t border-neutral-light-gray-1">
        <div className="max-w-7xl mx-auto px-5 lg:px-10 py-5 flex flex-col sm:flex-row justify-between gap-2 text-xs text-neutral-gray">
          <span>© 2026 Lummy Ticket · {TEST_MODE ? t("Beta, test payments for the public", "Beta, pembayaran uji untuk umum") : t("Ticket resale, money held until the show", "Resale tiket, uang ditahan sampai acara selesai")}</span>
          <span>{t("Built for Indonesia.", "Dibangun untuk Indonesia.")}</span>
        </div>
      </div>
    </footer>
  );
}

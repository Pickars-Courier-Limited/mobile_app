/**
 * Support contacts for the Support dialog: email, WhatsApp, socials.
 * Source of truth is the server (GET /api/v1/app-settings → `support`, set via
 * SUPPORT_EMAIL / SUPPORT_WHATSAPP_NUMBER), so they change without an app
 * release. Falls back to the built-in values below (WhatsApp from
 * EXPO_PUBLIC_SUPPORT_WHATSAPP) when the server can't be reached.
 */
import { useEffect, useState } from "react";
import { BaseUrl } from "@/config/env";

export type SupportContacts = {
  email: string;
  mailto: string;
  whatsapp: { number: string; url: string } | null;
  socials: { key: string; label: string; url: string }[];
};

const digits = (raw?: string | null) => {
  let d = String(raw || "").replace(/[^\d]/g, "");
  if (/^0\d{10}$/.test(d)) d = `234${d.slice(1)}`;
  return /^\d{10,15}$/.test(d) ? d : null;
};

const envWa = digits(process.env.EXPO_PUBLIC_SUPPORT_WHATSAPP);

export const DEFAULT_SUPPORT_CONTACTS: SupportContacts = {
  email: "support@pickars.com",
  mailto: "mailto:support@pickars.com",
  whatsapp: envWa
    ? { number: `+${envWa}`, url: `https://wa.me/${envWa}?text=${encodeURIComponent("Hi Pickars Support, I need help with")}` }
    : null,
  socials: [
    { key: "instagram", label: "Instagram", url: "https://www.instagram.com/pickars_official?igsh=MWY4aTJieHVtMGltYg%3D%3D&utm_source=qr" },
    { key: "x", label: "X", url: "https://x.com/pickars_app?s=21" },
    { key: "facebook", label: "Facebook", url: "https://www.facebook.com/share/1cW4kyitrJ/?mibextid=wwXIfr&wa_status_inline=true" },
    { key: "linkedin", label: "LinkedIn", url: "https://www.linkedin.com/company/pickars/" },
  ],
};

let cached: SupportContacts | null = null;

/** Validates what the server sent (only https / mailto links get through). */
const clean = (s: any): SupportContacts => {
  const https = (u: unknown) => (typeof u === "string" && /^https:\/\//i.test(u) ? u : null);
  const email = typeof s?.email === "string" && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.email) ? s.email : DEFAULT_SUPPORT_CONTACTS.email;
  const waUrl = https(s?.whatsapp?.url);
  const socials = Array.isArray(s?.socials)
    ? s.socials.filter((x: any) => x && typeof x.key === "string" && typeof x.label === "string" && https(x.url)).slice(0, 8)
    : DEFAULT_SUPPORT_CONTACTS.socials;
  return {
    email,
    mailto: `mailto:${email}`,
    whatsapp: waUrl && /^https:\/\/(wa\.me|api\.whatsapp\.com)\//i.test(waUrl) ? { number: String(s.whatsapp.number || ""), url: waUrl } : DEFAULT_SUPPORT_CONTACTS.whatsapp,
    socials: socials.length ? socials : DEFAULT_SUPPORT_CONTACTS.socials,
  };
};

export async function loadSupportContacts(): Promise<SupportContacts> {
  try {
    const r = await fetch(`${BaseUrl}/api/v1/app-settings`);
    const j = await r.json();
    if (j?.support) cached = clean(j.support);
  } catch {
    /* offline → defaults */
  }
  return cached ?? DEFAULT_SUPPORT_CONTACTS;
}

export function useSupportContacts(): SupportContacts {
  const [c, setC] = useState<SupportContacts>(cached ?? DEFAULT_SUPPORT_CONTACTS);
  useEffect(() => {
    let alive = true;
    loadSupportContacts().then((v) => alive && setC(v));
    return () => {
      alive = false;
    };
  }, []);
  return c;
}

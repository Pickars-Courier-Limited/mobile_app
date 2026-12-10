import { WEB_BASE_URL } from "@/config/env";

/**
 * Legal pages on pickars.com. Sign Up requires the person to tick the
 * agreement box; the server stores { version, acceptedAt } with the account.
 * LEGAL_VERSION = the pages' "Last updated" date (bump it when they change).
 */
export const LEGAL_VERSION = "2026-12-07";
export const TERMS_URL = `${WEB_BASE_URL}/app/terms-of-use`;
export const PRIVACY_URL = `${WEB_BASE_URL}/app/privacy-policy`;

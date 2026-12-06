/** Accounts that see the Admin Push Notifications panel (the server enforces the same list). */
export const PUSH_ADMIN_EMAILS = [
  "ikennaibenemee@gmail.com",
  "admin@boringthinkers.com",
  "ibeneme@boringthinkers.com",
];

export const isPushAdmin = (email?: string | null) =>
  !!email && PUSH_ADMIN_EMAILS.includes(email.trim().toLowerCase());

/** Accounts that can switch in-app calling on/off per platform (server enforces). */
export const CALL_TOGGLE_ADMIN_EMAILS = ["ikennaibenemee@gmail.com", "ibeneme@boringthinkers.com"];

export const isCallToggleAdmin = (email?: string | null) =>
  !!email && CALL_TOGGLE_ADMIN_EMAILS.includes(email.trim().toLowerCase());

/**
 * Support admins: see the Support inbox, reply to tickets and are the only
 * accounts that can call a complainant (the server enforces the same list).
 */
export const SUPPORT_ADMIN_EMAILS = ["ikennaibenemee@gmail.com", "ibeneme@boringthinkers.com"];

export const isSupportAdmin = (email?: string | null) =>
  !!email && SUPPORT_ADMIN_EMAILS.includes(email.trim().toLowerCase());

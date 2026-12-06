/**
 * Release-build logging hygiene. Imported first in app/_layout.tsx.
 *
 * In production builds:
 *  - console.log / info / debug become no-ops (they often print phone numbers,
 *    coordinates, payloads) — device logs are readable by other tools.
 *  - console.warn / error still work but JWTs, "Bearer …" headers, OTP-like
 *    codes and long digit runs (phones, account numbers) are masked.
 * Development builds are untouched.
 */
const redact = (v: unknown): unknown => {
  if (typeof v === "string") {
    return v
      .replace(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, "[jwt]")
      .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
      .replace(/((?:otp|code|pin)[^0-9\n]{0,20})(\d{4,8})\b/gi, (_m, pre, d) => `${pre}${"•".repeat(d.length)}`)
      .replace(/\+?\d{10,15}/g, (d) => `${d.slice(0, 3)}•••${d.slice(-2)}`);
  }
  if (v instanceof Error) return `${v.name}: ${redact(v.message)}`;
  if (v && typeof v === "object") {
    try {
      return redact(JSON.stringify(v).slice(0, 2000));
    } catch {
      return "[object]";
    }
  }
  return v;
};

let installed = false;
export function installSecureLogging() {
  if (installed || __DEV__) return;
  installed = true;
  const noop = () => undefined;
  console.log = noop;
  console.info = noop;
  console.debug = noop;
  const warn = console.warn.bind(console);
  const error = console.error.bind(console);
  console.warn = (...a: unknown[]) => warn(...a.map(redact));
  console.error = (...a: unknown[]) => error(...a.map(redact));
}

installSecureLogging();

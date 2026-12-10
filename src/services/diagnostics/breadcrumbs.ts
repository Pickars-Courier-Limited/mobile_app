/**
 * Lightweight in-memory ring buffer of the last 25 events, attached to
 * shake-to-report bug reports:
 *   { type: "nav", route }                       screen changes
 *   { type: "api", method, path, status }        failed API calls
 * Never stores tokens, bodies, headers, query strings or personal data —
 * ids, long numbers and token-like path segments are masked here too.
 */
export type Breadcrumb =
  | { at: number; type: "nav"; route: string }
  | { at: number; type: "api"; method: string; path: string; status: number };

const MAX = 25;
const buf: Breadcrumb[] = [];

export const maskPath = (p: string | undefined | null): string => {
  const path = String(p || "").split(/[?#]/)[0].slice(0, 160);
  return (
    path
      .split("/")
      .map((seg) => {
        if (!seg) return seg;
        if (/^[a-f0-9]{24}$/i.test(seg)) return ":id";
        if (/\d{5,}/.test(seg)) return ":n";
        if (/^[A-Za-z0-9_-]{20,}$/.test(seg)) return ":token";
        if (seg.includes("@")) return ":email";
        return seg;
      })
      .join("/") || "/"
  );
};

const push = (b: Breadcrumb) => {
  const last = buf[buf.length - 1];
  if (last && last.type === "nav" && b.type === "nav" && last.route === b.route) return; // no duplicates
  buf.push(b);
  if (buf.length > MAX) buf.splice(0, buf.length - MAX);
};

export const addNavBreadcrumb = (route: string) => push({ at: Date.now(), type: "nav", route: maskPath(route) });

/** `url` may be absolute or relative; only the path is kept. */
export const addApiFailure = (method: string | undefined, url: string | undefined, status: number | undefined) => {
  const path = String(url || "").replace(/^https?:\/\/[^/]+/i, "");
  push({ at: Date.now(), type: "api", method: String(method || "GET").toUpperCase(), path: maskPath(path), status: Number(status) || 0 });
};

export const getBreadcrumbs = (): Breadcrumb[] => buf.slice();
export const clearBreadcrumbs = () => void buf.splice(0, buf.length);

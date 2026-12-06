/** Reads the `exp` claim of a JWT without verifying it (the server verifies). */
export const getTokenExpiry = (token: string | null | undefined): number | null => {
  if (!token) return null;
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const json = globalThis.atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    const exp = JSON.parse(json)?.exp;
    return typeof exp === "number" ? exp * 1000 : null;
  } catch {
    return null;
  }
};

/** True when the token is missing, malformed or past its expiry. */
export const isTokenUsable = (token: string | null | undefined): boolean => {
  if (!token || token.split(".").length !== 3) return false;
  const expiry = getTokenExpiry(token);
  return expiry === null || expiry > Date.now();
};

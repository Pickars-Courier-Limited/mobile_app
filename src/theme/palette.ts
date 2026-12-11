/**
 * Pickars colour system: the single source of truth for Light and Dark.
 *
 *            Light       Dark
 * page bg    #FFFFFF     #000000
 * card/surf  #F4F4F4     #121212
 * accent     #FF0000     #FC0404
 * text       #111111     #FFFFFF
 * muted      #666666     #A3A3A3   (tertiary #737373 / #8E8E93)
 * border     #E5E5E5     #262626   (hairline rgba(0,0,0,0.07) / rgba(255,255,255,0.08))
 *
 * Screens keep writing ordinary colours in their StyleSheets; `normalize()`
 * snaps every colour onto these tokens for the active mode (see themedSheet.ts),
 * so nothing off-palette survives in either theme.
 */
export const lightTheme = {
  mode: "light" as "light" | "dark",
  /** Page background. */
  background: "#f4f4f4",
  /** Cards, grouped rows, sheets, neutral buttons. */
  surface: "#ffffff",
  /** Things nested inside a card (inputs, segmented track) — the page colour again. */
  surfaceAlt: "#f4f4f4",
  elevated: "#ffffff",
  border: "#E5E5E5",
  hairline: "rgba(0,0,0,0.07)",
  text: "#111111",
  textStrong: "#000000",
  textSecondary: "#666666",
  muted: "#737373",
  primary: "#FF0000",
  onPrimary: "#FFFFFF",
  primarySoft: "rgba(255,0,0,0.08)",
  success: "#16A34A",
  successSoft: "rgba(22,163,74,0.10)",
  danger: "#FF0000",
  overlay: "rgba(0,0,0,0.5)",
  /** Secondary / neutral buttons. */
  neutral: "#F4F4F4",
  onNeutral: "#111111",
  /** Strong neutral blocks (ink headers). */
  inverse: "#111111",
  onInverse: "#FFFFFF",
  switchTrackOff: "#E5E5E5",
  // legacy keys used across the app
  gray: "#666666",
  lightGray: "#E5E5E5",
  inputBackground: "#F4F4F4",
  inputPlaceholder: "#737373",
  /** Text-field outline. */
  inputBorder: "#66666645",
  newBg: "#FFFFFF",
};

export type AppTheme = typeof lightTheme;

export const darkTheme: AppTheme = {
  mode: "dark",
  background: "#000000",
  surface: "#121212",
  surfaceAlt: "#000000",
  elevated: "#121212",
  border: "#262626",
  hairline: "rgba(255,255,255,0.08)",
  text: "#FFFFFF",
  textStrong: "#FFFFFF",
  textSecondary: "#A3A3A3",
  muted: "#8E8E93",
  primary: "#FC0404",
  onPrimary: "#FFFFFF",
  primarySoft: "rgba(252,4,4,0.14)",
  success: "#22C55E",
  successSoft: "rgba(34,197,94,0.14)",
  danger: "#FC0404",
  overlay: "rgba(0,0,0,0.7)",
  neutral: "#121212",
  onNeutral: "#FFFFFF",
  inverse: "#121212",
  onInverse: "#FFFFFF",
  switchTrackOff: "#262626",
  gray: "#A3A3A3",
  lightGray: "#262626",
  inputBackground: "#121212",
  inputPlaceholder: "#8E8E93",
  inputBorder: "#FFFFFF45",
  newBg: "#000000",
};

// ───────── colour maths ─────────
type RGBA = { r: number; g: number; b: number; a: number };

export const parseColor = (v: unknown): RGBA | null => {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  if (s === "white") return { r: 255, g: 255, b: 255, a: 1 };
  if (s === "black") return { r: 0, g: 0, b: 0, a: 1 };
  let m = s.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = h.split("").map((c) => c + c).join("");
    if (h.length !== 6 && h.length !== 8) return null;
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
    };
  }
  m = s.match(/^rgba?\(([^)]+)\)$/);
  if (m) {
    const p = m[1].split(",").map((x) => parseFloat(x));
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  return null;
};

const lum = ({ r, g, b }: RGBA) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
const sat = ({ r, g, b }: RGBA) => (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
/** Brand-red family (#FF0000, #ff3b30, #FC0404, #e53935 …) — not dark status reds. */
const isRed = (c: RGBA) => c.r >= 200 && c.g < 90 && c.b < 90;
const a3 = (n: number) => Number(n.toFixed(3));
const rgba = (hex: string, a: number) => {
  const c = parseColor(hex)!;
  return `rgba(${c.r},${c.g},${c.b},${a3(a)})`;
};

/** Style keys / variable names that paint the whole page, not a card. */
const PAGE_KEY =
  /^(container|screen|safe|safearea|safeareaview|root|page|wrapper|scroll|scrollview|scrollcontent|main|body|flex|fullscreen|drawer)$|(screen|page|root)$|(^|\.)(bg|newbg|background|pagebg|drawerbg|screenbg)$|^page_bg$/i;

const REDLIKE = (c: RGBA) => c.r > 225 && c.g < 80 && c.b < 80;
const alpha = (rgb: string, a: number) => `rgba(${rgb},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
const PRIMARY_RGB = { light: "255,0,0", dark: "252,4,4" } as const;

/**
 * Maps a colour written anywhere in the app (light or dark design) to the
 * Pickars palette for the given mode. `key` is the style name / expression,
 * used to tell page backgrounds from cards.
 */
export function mapColor(mode: "light" | "dark", prop: string, value: unknown, key = ""): unknown {
  const c = parseColor(value);
  if (!c) return value;
  const T = mode === "dark" ? darkTheme : lightTheme;
  const dark = mode === "dark";
  const L = lum(c);
  const S = sat(c);
  const p = prop.toLowerCase();
  const page = PAGE_KEY.test(key);

  // brand red (any shade of pure red, incl. #FF3B30-ish) → exact primary
  if (REDLIKE(c)) return c.a >= 0.99 ? T.primary : alpha(PRIMARY_RGB[mode], c.a);

  if (p === "backgroundcolor") {
    if (c.a < 0.35) {
      if (S < 0.12) return dark ? alpha("255,255,255", Math.min(0.1, Math.max(0.05, c.a))) : alpha("0,0,0", Math.min(0.07, Math.max(0.03, c.a)));
      return value; // coloured tints (green/orange)
    }
    if (c.a < 1 && L < 0.3) return value; // scrims
    if (S > 0.3) return value; // status colours
    if (L >= 0.8) return page ? T.background : T.surface;
    if (L < 0.05) return dark ? (page ? T.background : T.surface) : page ? T.background : T.inverse;
    if (L < 0.25) return dark ? T.surface : T.inverse;
    if (L < 0.35) return dark ? T.border : value;
    return value;
  }

  if (p === "color" || p === "tintcolor" || p === "placeholdertextcolor") {
    if (S > 0.3) return value;
    if (c.a < 1) {
      // translucent text → solid token of matching emphasis
      const onDarkInk = L > 0.5; // white-ish alpha text
      if (!dark && onDarkInk) return value; // sits on an ink block in light mode
      if (c.a >= 0.6) return T.text;
      if (c.a >= 0.4) return T.textSecondary;
      return T.muted;
    }
    if (L <= 0.25) return T.text;
    if (L <= 0.42) return T.textSecondary;
    if (L <= 0.6) return T.muted;
    if (L >= 0.9) return dark ? T.text : value; // white text stays white
    return dark ? T.textSecondary : value; // light greys

  }

  if (p.startsWith("border") && p.endsWith("color")) {
    if (S > 0.3) return value;
    if (c.a < 0.35) return T.hairline;
    if (L >= 0.6) return T.border;
    if (L < 0.3) return dark ? T.border : value;
    return value;
  }
  return value;
}

/** Back-compat helpers. */
export const toDark = (prop: string, value: unknown, key = "") => mapColor("dark", prop, value, key);
export const toLight = (prop: string, value: unknown, key = "") => mapColor("light", prop, value, key);
export const darkText = (v: string) => toDark("color", v) as string;
export const darkFill = (v: string, key = "") => toDark("backgroundColor", v, key) as string;

/** (prop, value, key, isDark) form used by AppText and older call sites. */
export const normalize = (prop: string, value: unknown, key = "", isDark = false) => mapColor(isDark ? "dark" : "light", prop, value, key);

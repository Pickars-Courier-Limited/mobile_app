import { StyleSheet } from "react-native";
import { mapColor } from "./palette";

/**
 * Drop-in for StyleSheet.create. Colours written in a sheet are mapped to the
 * Pickars palette for both modes (light: white page / #F4F4F4 cards / #FF0000;
 * dark: black page / #121212 cards / #FC0404). `styles.foo` returns the
 * variant for the active scheme, which the ThemeProvider sets before render.
 */
let activeDark = false;
export const setActiveDark = (d: boolean) => {
  activeDark = d;
};
export const isActiveDark = () => activeDark;
const mode = () => (activeDark ? "dark" : "light");

const mapStyle = (m: "light" | "dark", style: any, key: string): any => {
  if (!style || typeof style !== "object") return style;
  if (Array.isArray(style)) return style.map((s) => mapStyle(m, s, key));
  const out: any = {};
  for (const k of Object.keys(style)) {
    const v = style[k];
    if (k === "shadowColor" || k === "textShadowColor") out[k] = v;
    else if (v && typeof v === "object") out[k] = v; // transforms, offsets
    else out[k] = mapColor(m, k, v, key);
  }
  // Typed text everywhere uses normal spacing.
  return out;
};

type SheetInput = Parameters<typeof StyleSheet.create>[0];

export function themedSheet<S extends SheetInput>(styles: S & SheetInput): Readonly<S> {
  const lightSrc: any = {};
  const darkSrc: any = {};
  for (const key of Object.keys(styles)) {
    lightSrc[key] = mapStyle("light", (styles as any)[key], key);
    darkSrc[key] = mapStyle("dark", (styles as any)[key], key);
  }
  const light = StyleSheet.create(lightSrc);
  const dark = StyleSheet.create(darkSrc);
  const pick = () => (activeDark ? dark : light) as any;
  return new Proxy(light as any, {
    get: (_t, prop) => pick()[prop],
    ownKeys: () => Reflect.ownKeys(light as any),
    getOwnPropertyDescriptor: (_t, prop) => {
      const d = Reflect.getOwnPropertyDescriptor(light as any, prop);
      if (d) d.value = pick()[prop];
      return d;
    },
  }) as Readonly<S>;
}

/** Inline colour helpers for JSX: map any literal to the active palette. */
export const tc = <T,>(c: T, key = ""): T => (typeof c === "string" ? (mapColor(mode(), "color", c, key) as any) : c);
export const tbg = <T,>(c: T, key = ""): T => (typeof c === "string" ? (mapColor(mode(), "backgroundColor", c, key) as any) : c);
export const tbd = <T,>(c: T, key = ""): T => (typeof c === "string" ? (mapColor(mode(), "borderColor", c, key) as any) : c);

/**
 * Pickars modal & bottom-sheet guide — every sheet/modal uses these.
 *
 *  - Surface: #F4F4F4 (light) / #121212 (dark), top corners 28.
 *  - Drag handle: 40×5, centred, 10 px from the top.
 *  - Padding: 20 px sides, 24 px + safe-area at the bottom.
 *  - Backdrop: blurred app behind (expo-blur) + a light dim, so the sheet
 *    reads as a layer above the screen, never a flat black wall.
 *  - Motion: sheet springs in, slides out faster; backdrop fades.
 */
export const MODAL = {
  radius: 28,
  handle: { width: 40, height: 5, top: 10 },
  padding: { x: 20, top: 26, bottom: 24 },
  maxHeightRatio: 0.85,
  surface: { light: "#F4F4F4", dark: "#121212" },
  /** Elevated controls inside a sheet (inputs, secondary buttons). */
  inner: { light: "#FFFFFF", dark: "#000000" },
  border: { light: "#E5E5E5", dark: "#262626" },
  handleColor: { light: "rgba(0,0,0,0.16)", dark: "rgba(255,255,255,0.22)" },
  backdrop: {
    blur: { light: 18, dark: 24 },
    tint: { light: "light", dark: "dark" } as const,
    dim: { light: "rgba(0,0,0,0.28)", dark: "rgba(0,0,0,0.5)" },
  },
  tone: {
    info: { light: "#111111", dark: "#FFFFFF" },
    success: { light: "#16A34A", dark: "#22C55E" },
    warning: { light: "#D97706", dark: "#F59E0B" },
    danger: { light: "#FF0000", dark: "#FC0404" },
  },
} as const;

export type ModalTone = keyof typeof MODAL.tone;

export const modalColors = (isDark: boolean) => {
  const m = isDark ? "dark" : "light";
  return {
    surface: MODAL.surface[m],
    inner: MODAL.inner[m],
    border: MODAL.border[m],
    handle: MODAL.handleColor[m],
    dim: MODAL.backdrop.dim[m],
    blur: MODAL.backdrop.blur[m],
    blurTint: MODAL.backdrop.tint[m],
    tone: (t: ModalTone) => MODAL.tone[t][m],
  };
};

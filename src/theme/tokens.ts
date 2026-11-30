import { Platform } from "react-native";

/**
 * Tokens visuais oficiais — Variante B: Obsidian Emerald (docs/style-guide.md).
 */
export const colors = {
  bg: "#09090B",
  surface: "#18181B",
  inputBg: "#09090B",
  border: "#27272A",
  text: "#FAFAFA",
  muted: "#A1A1AA",
  primary: "#10B981",
  primaryText: "#052E16",
  chipActiveBg: "#064E3B",
  chipActiveText: "#D1FAE5",
  danger: "#EF4444",
  dangerBg: "#450A0A",
  dangerText: "#FECACA",
  warning: "#F59E0B",
  warningBg: "#451A03",
  warningText: "#FDE68A",
  success: "#10B981",
  successBg: "#052E16",
  successText: "#D1FAE5",
} as const;

export const fonts = {
  display: "SpaceGrotesk_700Bold",
  body: "PlusJakartaSans_400Regular",
  bodySemiBold: "PlusJakartaSans_600SemiBold",
  bodyBold: "PlusJakartaSans_700Bold",
  mono: Platform.select({
    ios: "Menlo",
    android: "monospace",
    default: "monospace",
  }),
} as const;

export const radii = {
  sm: 8,
  md: 10,
  lg: 14,
  full: 9999,
} as const;

export const theme = {
  colors,
  fonts,
  radii,
} as const;

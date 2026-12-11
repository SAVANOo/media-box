import { Platform } from "react-native";

/**
 * Tokens visuais oficiais — Obsidian Emerald (docs/style-guide.md).
 */
export const colors = {
  bg: "#09090B",
  surface: "#18181B",
  surfaceElevated: "#1F1F24",
  inputBg: "#09090B",
  border: "#27272A",
  borderInput: "#3F3F46",
  borderFocus: "#10B981",
  text: "#FAFAFA",
  muted: "#A1A1AA",
  primary: "#10B981",
  primaryText: "#052E16",
  primaryOnTint: "#6EE7B7",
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

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
} as const;

export const radii = {
  sm: 8,
  md: 10,
  lg: 14,
  card: 20,
  cardPadding: 12,
  inner: 8,
  modal: 24,
  preview: 12,
  thumb: 6,
  full: 9999,
} as const;

export const tabularNums = {
  fontVariant: ["tabular-nums"] as const,
};

export const theme = {
  colors,
  fonts,
  spacing,
  radii,
  tabularNums,
} as const;

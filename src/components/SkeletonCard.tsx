import { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { colors, radii } from "../theme/tokens.ts";

interface SkeletonCardProps {
  variant?: "preview" | "list";
}

/**
 * Esqueleto animado para estados de carregamento entre abas e buscas de mídia.
 */
export function SkeletonCard({ variant = "preview" }: SkeletonCardProps) {
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 0.9,
          duration: 650,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.45,
          duration: 650,
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [pulse]);

  if (variant === "list") {
    return (
      <View style={styles.card}>
        <Animated.View style={[styles.lineShort, { opacity: pulse }]} />
        <Animated.View style={[styles.listRow, { opacity: pulse }]} />
        <Animated.View style={[styles.listRow, { opacity: pulse }]} />
        <Animated.View style={[styles.listRow, { opacity: pulse }]} />
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.previewRow}>
        <Animated.View style={[styles.thumb, { opacity: pulse }]} />
        <View style={styles.linesCol}>
          <Animated.View style={[styles.lineShort, { opacity: pulse }]} />
          <Animated.View style={[styles.lineLong, { opacity: pulse }]} />
          <Animated.View style={[styles.lineMedium, { opacity: pulse }]} />
        </View>
      </View>
      <View style={styles.chipsRow}>
        <Animated.View style={[styles.chip, { opacity: pulse }]} />
        <Animated.View style={[styles.chip, { opacity: pulse }]} />
        <Animated.View style={[styles.chip, { opacity: pulse }]} />
      </View>
      <Animated.View style={[styles.button, { opacity: pulse }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  previewRow: {
    flexDirection: "row",
    gap: 12,
    alignItems: "center",
  },
  thumb: {
    width: 96,
    height: 64,
    borderRadius: radii.sm,
    backgroundColor: colors.border,
  },
  linesCol: {
    flex: 1,
    gap: 8,
  },
  lineShort: {
    height: 12,
    width: "45%",
    borderRadius: 6,
    backgroundColor: colors.border,
  },
  lineMedium: {
    height: 12,
    width: "65%",
    borderRadius: 6,
    backgroundColor: colors.border,
  },
  lineLong: {
    height: 14,
    width: "92%",
    borderRadius: 6,
    backgroundColor: colors.border,
  },
  chipsRow: {
    flexDirection: "row",
    gap: 8,
  },
  chip: {
    flex: 1,
    height: 30,
    borderRadius: radii.sm,
    backgroundColor: colors.border,
  },
  button: {
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.border,
  },
  listRow: {
    height: 54,
    borderRadius: radii.md,
    backgroundColor: colors.border,
  },
});

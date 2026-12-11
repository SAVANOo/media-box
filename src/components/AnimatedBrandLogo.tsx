import { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  View,
} from "react-native";
import { colors } from "../theme/tokens.ts";
import { getActiveSeason, type SeasonId } from "../utils/seasonal.ts";
import { SeasonalLogoOrnament } from "./SeasonalAccent.tsx";

interface AnimatedBrandLogoProps {
  active?: boolean;
  size?: number;
  variant?: "splash" | "inline" | "header";
  loop?: boolean;
  showSeasonal?: boolean;
  season?: SeasonId | null;
}

/**
 * Marca geométrica vetorial pura em React Native (moldura + seta de captura + bandeja).
 * Respeita AccessibilityInfo.isReduceMotionEnabled().
 */
export function AnimatedBrandLogo({
  active = false,
  size = 48,
  variant = "header",
  loop = false,
  showSeasonal = false,
  season,
}: AnimatedBrandLogoProps) {
  const [reduceMotion, setReduceMotion] = useState(false);

  const frameOpacity = useRef(new Animated.Value(variant === "splash" ? 0 : 1)).current;
  const frameScale = useRef(new Animated.Value(variant === "splash" ? 0.88 : 1)).current;
  const arrowOpacity = useRef(new Animated.Value(variant === "splash" ? 0 : 1)).current;
  const arrowTranslateY = useRef(new Animated.Value(variant === "splash" ? -6 : 0)).current;
  const trayOpacity = useRef(new Animated.Value(variant === "splash" ? 0 : 1)).current;

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) {
          setReduceMotion(enabled);
        }
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (enabled) => {
        setReduceMotion(enabled);
      }
    );
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      frameOpacity.setValue(1);
      frameScale.setValue(1);
      arrowOpacity.setValue(1);
      arrowTranslateY.setValue(0);
      trayOpacity.setValue(1);
      return;
    }

    if (variant === "splash") {
      frameOpacity.setValue(0);
      frameScale.setValue(0.88);
      arrowOpacity.setValue(0);
      arrowTranslateY.setValue(-6);
      trayOpacity.setValue(0);

      const sequence = Animated.sequence([
        Animated.parallel([
          Animated.timing(frameOpacity, {
            toValue: 1,
            duration: 240,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(frameScale, {
            toValue: 1,
            duration: 280,
            easing: Easing.out(Easing.back(1.15)),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(arrowOpacity, {
            toValue: 1,
            duration: 200,
            useNativeDriver: true,
          }),
          Animated.timing(arrowTranslateY, {
            toValue: 0,
            duration: 240,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
        Animated.timing(trayOpacity, {
          toValue: 1,
          duration: 180,
          useNativeDriver: true,
        }),
      ]);
      sequence.start();
      return () => {
        sequence.stop();
      };
    }

    frameOpacity.setValue(1);
    frameScale.setValue(1);
    trayOpacity.setValue(1);
    return undefined;
  }, [
    arrowOpacity,
    arrowTranslateY,
    frameOpacity,
    frameScale,
    reduceMotion,
    trayOpacity,
    variant,
  ]);

  useEffect(() => {
    const shouldFlow = (active || loop) && !reduceMotion && variant !== "splash";
    if (!shouldFlow) {
      if (variant !== "splash") {
        arrowTranslateY.setValue(0);
        arrowOpacity.setValue(1);
      }
      return;
    }

    const travel = Math.max(2, Math.round(size * 0.08));
    const flow = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(arrowTranslateY, {
            toValue: travel,
            duration: 620,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(arrowOpacity, {
            toValue: 0.65,
            duration: 620,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(arrowTranslateY, {
            toValue: 0,
            duration: 620,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(arrowOpacity, {
            toValue: 1,
            duration: 620,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ])
    );

    flow.start();
    return () => {
      flow.stop();
    };
  }, [active, arrowOpacity, arrowTranslateY, loop, reduceMotion, size, variant]);

  const isInline = variant === "inline";
  const resolvedSeason =
    season !== undefined ? season : getActiveSeason();
  const activeOrnamentSeason =
    !isInline && (variant === "splash" || showSeasonal)
      ? resolvedSeason
      : null;
  const borderRadius = Math.max(4, Math.round(size * 0.24));
  const stroke = Math.max(1.5, Math.round(size * 0.065));
  const frameSize = isInline ? Math.round(size * 0.86) : Math.round(size * 0.62);
  const frameRadius = Math.max(3, Math.round(frameSize * 0.2));
  const stemWidth = stroke;
  const stemHeight = Math.max(4, Math.round(frameSize * 0.34));
  const headSize = Math.max(4, Math.round(frameSize * 0.28));
  const trayWidth = Math.max(7, Math.round(frameSize * 0.54));
  const trayHeight = stroke;

  const boxColor = isInline ? colors.primaryText : colors.primary;
  const arrowColor = isInline ? colors.primaryText : colors.primaryOnTint;

  return (
    <View
      accessibilityLabel="Logo Media Box"
      style={[
        styles.wrapper,
        isInline ? styles.wrapperInline : styles.wrapperFramed,
        {
          width: size,
          height: size,
          borderRadius,
        },
        !isInline && (active || loop) && styles.wrapperActive,
      ]}
    >
      <Animated.View
        style={[
          styles.frame,
          {
            width: frameSize,
            height: frameSize,
            borderRadius: frameRadius,
            borderWidth: stroke,
            borderColor: boxColor,
            opacity: frameOpacity,
            transform: [{ scale: frameScale }],
          },
        ]}
      >
        <Animated.View
          style={[
            styles.arrowGroup,
            {
              opacity: arrowOpacity,
              transform: [{ translateY: arrowTranslateY }],
            },
          ]}
        >
          <View
            style={{
              width: stemWidth,
              height: stemHeight,
              borderRadius: stemWidth / 2,
              backgroundColor: arrowColor,
            }}
          />
          <View
            style={{
              width: headSize,
              height: headSize,
              marginTop: -Math.max(2, Math.round(headSize * 0.55)),
              borderRightWidth: stroke,
              borderBottomWidth: stroke,
              borderColor: arrowColor,
              transform: [{ rotate: "45deg" }],
            }}
          />
        </Animated.View>

        <Animated.View
          style={{
            width: trayWidth,
            height: trayHeight,
            borderRadius: trayHeight / 2,
            backgroundColor: boxColor,
            marginTop: Math.max(1, Math.round(frameSize * 0.1)),
            opacity: trayOpacity,
          }}
        />
      </Animated.View>
      {activeOrnamentSeason ? (
        <SeasonalLogoOrnament season={activeOrnamentSeason} logoSize={size} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: "center",
    justifyContent: "center",
  },
  wrapperFramed: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: "rgba(16, 185, 129, 0.45)",
  },
  wrapperInline: {
    backgroundColor: "transparent",
  },
  wrapperActive: {
    borderColor: colors.primary,
  },
  frame: {
    alignItems: "center",
    justifyContent: "center",
  },
  arrowGroup: {
    alignItems: "center",
    justifyContent: "center",
  },
});

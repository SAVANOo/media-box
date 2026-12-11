import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native";

interface SeasonalSantaHatProps {
  logoSize: number;
}

/**
 * Gorro natalino em geometria pura React Native (cone crimson, barra ivory e pompom).
 */
export function SeasonalSantaHat({ logoSize }: SeasonalSantaHatProps) {
  const scale = logoSize / 46;
  const coneHalf = Math.round(9 * scale);
  const coneHeight = Math.round(14 * scale);
  const brimWidth = Math.round(20 * scale);
  const brimHeight = Math.max(3, Math.round(4.5 * scale));
  const pomSize = Math.max(4, Math.round(5.5 * scale));

  return (
    <View
      pointerEvents="none"
      style={[
        styles.hatContainer,
        {
          top: -Math.round(8 * scale),
          left: -Math.round(4 * scale),
          transform: [{ rotate: "-16deg" }],
        },
      ]}
    >
      <View
        style={[
          styles.pompom,
          {
            width: pomSize,
            height: pomSize,
            borderRadius: pomSize / 2,
            marginBottom: -Math.max(1, Math.round(1.5 * scale)),
          },
        ]}
      />
      <View
        style={{
          width: 0,
          height: 0,
          borderLeftWidth: coneHalf,
          borderRightWidth: coneHalf,
          borderBottomWidth: coneHeight,
          borderLeftColor: "transparent",
          borderRightColor: "transparent",
          borderBottomColor: "#DC2626",
        }}
      />
      <View
        style={[
          styles.brim,
          {
            width: brimWidth,
            height: brimHeight,
            borderRadius: brimHeight / 2,
            marginTop: -Math.max(1, Math.round(1 * scale)),
          },
        ]}
      />
    </View>
  );
}

interface FourPointStarProps {
  size: number;
  color: string;
}

function FourPointStar({ size, color }: FourPointStarProps) {
  const thickness = Math.max(1.5, Math.round(size * 0.2));
  return (
    <View
      style={{
        width: size,
        height: size,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          position: "absolute",
          width: thickness,
          height: size,
          borderRadius: thickness / 2,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          position: "absolute",
          width: size,
          height: thickness,
          borderRadius: thickness / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

/**
 * Estrelas geométricas de 4 pontas (#F59E0B / #FDE68A) com respeito a Reduce Motion.
 */
export function SeasonalStars() {
  const [reduceMotion, setReduceMotion] = useState(false);
  const twinkle = useRef(new Animated.Value(0.85)).current;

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
      (enabled) => setReduceMotion(enabled)
    );
    return () => {
      mounted = false;
      sub.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      twinkle.setValue(0.95);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(twinkle, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(twinkle, {
          toValue: 0.5,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => {
      loop.stop();
    };
  }, [reduceMotion, twinkle]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.starsWrap, { opacity: twinkle }]}
    >
      <FourPointStar size={14} color="#F59E0B" />
      <View style={styles.secondaryStar}>
        <FourPointStar size={9} color="#FDE68A" />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hatContainer: {
    position: "absolute",
    alignItems: "center",
    zIndex: 10,
  },
  pompom: {
    backgroundColor: "#F8FAFC",
  },
  brim: {
    backgroundColor: "#F8FAFC",
  },
  starsWrap: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 4,
    paddingHorizontal: 4,
  },
  secondaryStar: {
    marginTop: 6,
  },
});

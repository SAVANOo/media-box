import { useEffect, useRef } from "react";
import { Animated, Easing, Image, StyleSheet } from "react-native";
import { colors } from "../theme/tokens.ts";

interface AnimatedBrandLogoProps {
  active?: boolean;
  size?: number;
}

/**
 * Logo animado do Media Box com entrada suave e pulso discreto durante operações ativas.
 */
export function AnimatedBrandLogo({
  active = false,
  size = 48,
}: AnimatedBrandLogoProps) {
  const entranceOpacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.9)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(entranceOpacity, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(scale, {
        toValue: 1,
        duration: 420,
        easing: Easing.out(Easing.back(1.2)),
        useNativeDriver: true,
      }),
    ]).start();
  }, [entranceOpacity, scale]);

  useEffect(() => {
    if (!active) {
      scale.stopAnimation();
      Animated.timing(scale, {
        toValue: 1,
        duration: 200,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
      return;
    }

    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, {
          toValue: 1.07,
          duration: 750,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: 750,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );

    pulse.start();
    return () => {
      pulse.stop();
    };
  }, [active, scale]);

  const borderRadius = Math.round(size * 0.25);

  return (
    <Animated.View
      style={[
        styles.wrapper,
        {
          width: size,
          height: size,
          borderRadius,
          opacity: entranceOpacity,
          transform: [{ scale }],
        },
        active && styles.wrapperActive,
      ]}
    >
      <Image
        source={require("../../assets/icon.png")}
        style={{
          width: size - 4,
          height: size - 4,
          borderRadius: Math.max(4, borderRadius - 2),
        }}
        resizeMode="cover"
        accessibilityLabel="Logo Media Box"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  wrapperActive: {
    borderColor: colors.primary,
  },
});

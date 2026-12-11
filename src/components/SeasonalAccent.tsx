import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native";
import type { SeasonId } from "../utils/seasonal.ts";

interface SeasonalLogoOrnamentProps {
  season: SeasonId;
  logoSize: number;
}

function FourPointStar({ size, color }: { size: number; color: string }) {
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
 * Ornamento geométrico puro React Native encaixado no topo do AnimatedBrandLogo.
 */
export function SeasonalLogoOrnament({
  season,
  logoSize,
}: SeasonalLogoOrnamentProps) {
  const scale = logoSize / 46;

  if (season === "christmas") {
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
            styles.ivoryFill,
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
            styles.ivoryFill,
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

  if (season === "new-year") {
    const starSize = Math.round(13 * scale);
    return (
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: -Math.round(6 * scale),
          right: -Math.round(5 * scale),
          alignItems: "center",
          justifyContent: "center",
          zIndex: 10,
        }}
      >
        <FourPointStar size={starSize} color="#FDE68A" />
        <View
          style={{
            width: Math.round(10 * scale),
            height: Math.max(1.5, Math.round(2 * scale)),
            backgroundColor: "#F8FAFC",
            borderRadius: 2,
            transform: [{ rotate: "-32deg" }],
            marginTop: -Math.round(3 * scale),
            marginRight: Math.round(6 * scale),
          }}
        />
      </View>
    );
  }

  if (season === "carnival") {
    const colors = ["#10B981", "#F59E0B", "#EC4899"];
    return (
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: -Math.round(6 * scale),
          left: Math.round(4 * scale),
          flexDirection: "row",
          gap: Math.max(2, Math.round(3 * scale)),
          zIndex: 10,
        }}
      >
        {colors.map((c, idx) => (
          <View
            key={c}
            style={{
              width: Math.max(2.5, Math.round(3 * scale)),
              height: Math.round((10 + idx * 2) * scale),
              borderRadius: 2,
              borderWidth: 1,
              borderColor: c,
              transform: [{ rotate: `${-18 + idx * 16}deg` }],
            }}
          />
        ))}
      </View>
    );
  }

  if (season === "easter") {
    const earW = Math.max(5, Math.round(6.5 * scale));
    const earH = Math.round(14 * scale);
    return (
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: -Math.round(10 * scale),
          left: Math.round(10 * scale),
          flexDirection: "row",
          gap: Math.max(4, Math.round(6 * scale)),
          zIndex: 10,
        }}
      >
        {[-10, 10].map((deg) => (
          <View
            key={deg}
            style={{
              width: earW,
              height: earH,
              borderRadius: earW / 2,
              backgroundColor: "#F8FAFC",
              alignItems: "center",
              justifyContent: "center",
              transform: [{ rotate: `${deg}deg` }],
            }}
          >
            <View
              style={{
                width: Math.max(2, Math.round(earW * 0.45)),
                height: Math.round(earH * 0.6),
                borderRadius: 2,
                backgroundColor: "#F9A8D4",
              }}
            />
          </View>
        ))}
      </View>
    );
  }

  if (season === "junina") {
    const flags = ["#F59E0B", "#10B981", "#EF4444", "#FDE68A"];
    const half = Math.max(3, Math.round(3.5 * scale));
    const height = Math.max(5, Math.round(6.5 * scale));
    return (
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          top: -Math.round(4 * scale),
          left: Math.round(4 * scale),
          right: Math.round(4 * scale),
          flexDirection: "row",
          justifyContent: "space-between",
          borderTopWidth: 1,
          borderTopColor: "#A1A1AA",
          zIndex: 10,
        }}
      >
        {flags.map((c) => (
          <View
            key={c}
            style={{
              width: 0,
              height: 0,
              borderLeftWidth: half,
              borderRightWidth: half,
              borderTopWidth: height,
              borderLeftColor: "transparent",
              borderRightColor: "transparent",
              borderTopColor: c,
            }}
          />
        ))}
      </View>
    );
  }

  // halloween: chapéu pontudo grafite com fivela âmbar #F59E0B
  const coneHalf = Math.round(9 * scale);
  const coneHeight = Math.round(14 * scale);
  const brimWidth = Math.round(24 * scale);
  const brimHeight = Math.max(3, Math.round(3.5 * scale));
  return (
    <View
      pointerEvents="none"
      style={[
        styles.hatContainer,
        {
          top: -Math.round(10 * scale),
          left: -Math.round(2 * scale),
          transform: [{ rotate: "-12deg" }],
        },
      ]}
    >
      <View
        style={{
          width: 0,
          height: 0,
          borderLeftWidth: coneHalf,
          borderRightWidth: coneHalf,
          borderBottomWidth: coneHeight,
          borderLeftColor: "transparent",
          borderRightColor: "transparent",
          borderBottomColor: "#27272A",
        }}
      />
      <View
        style={{
          width: Math.round(14 * scale),
          height: Math.max(2.5, Math.round(3 * scale)),
          backgroundColor: "#F59E0B",
          marginTop: -Math.max(2, Math.round(3 * scale)),
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <View
          style={{
            width: Math.max(3, Math.round(4 * scale)),
            height: Math.max(2, Math.round(2.5 * scale)),
            borderWidth: 1,
            borderColor: "#FDE68A",
          }}
        />
      </View>
      <View
        style={{
          width: brimWidth,
          height: brimHeight,
          borderRadius: brimHeight / 2,
          backgroundColor: "#27272A",
          borderWidth: 1,
          borderColor: "#3F3F46",
        }}
      />
    </View>
  );
}

/**
 * Acento geométrico sutil no cabeçalho da HomeScreen, respeitando Reduce Motion.
 */
export function SeasonalHeaderAccent({ season }: { season: SeasonId }) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const pulse = useRef(new Animated.Value(0.85)).current;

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
      pulse.setValue(0.95);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0.55,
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
  }, [pulse, reduceMotion]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.accentWrap, { opacity: pulse }]}
    >
      {season === "christmas" ? (
        <>
          <FourPointStar size={14} color="#F59E0B" />
          <View style={styles.secondaryOffset}>
            <FourPointStar size={9} color="#FDE68A" />
          </View>
        </>
      ) : null}

      {season === "new-year" ? (
        <>
          <FourPointStar size={15} color="#FDE68A" />
          <View style={styles.secondaryOffset}>
            <FourPointStar size={10} color="#F8FAFC" />
          </View>
        </>
      ) : null}

      {season === "carnival" ? (
        <View style={styles.maskWrap}>
          <View style={styles.maskEye} />
          <View style={styles.maskBridge} />
          <View style={styles.maskEye} />
        </View>
      ) : null}

      {season === "easter" ? (
        <View style={styles.easterDiamondWrap}>
          <View style={styles.easterDiamond} />
        </View>
      ) : null}

      {season === "junina" ? (
        <View style={styles.juninaHeaderRow}>
          {["#F59E0B", "#10B981", "#EF4444"].map((c) => (
            <View
              key={c}
              style={{
                width: 0,
                height: 0,
                borderLeftWidth: 4,
                borderRightWidth: 4,
                borderTopWidth: 7,
                borderLeftColor: "transparent",
                borderRightColor: "transparent",
                borderTopColor: c,
              }}
            />
          ))}
        </View>
      ) : null}

      {season === "halloween" ? (
        <View style={styles.crescentOuter}>
          <View style={styles.crescentCutout} />
        </View>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  hatContainer: {
    position: "absolute",
    alignItems: "center",
    zIndex: 10,
  },
  ivoryFill: {
    backgroundColor: "#F8FAFC",
  },
  accentWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 4,
  },
  secondaryOffset: {
    marginTop: 6,
  },
  maskWrap: {
    flexDirection: "row",
    alignItems: "center",
  },
  maskEye: {
    width: 9,
    height: 7,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: "#F59E0B",
  },
  maskBridge: {
    width: 4,
    height: 1.5,
    backgroundColor: "#EC4899",
  },
  easterDiamondWrap: {
    width: 14,
    height: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  easterDiamond: {
    width: 9,
    height: 9,
    borderRadius: 2,
    borderWidth: 1.5,
    borderColor: "#F9A8D4",
    transform: [{ rotate: "45deg" }],
  },
  juninaHeaderRow: {
    flexDirection: "row",
    gap: 3,
    borderTopWidth: 1,
    borderTopColor: "#A1A1AA",
  },
  crescentOuter: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#F59E0B",
    overflow: "hidden",
  },
  crescentCutout: {
    position: "absolute",
    top: -2,
    right: -3,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#09090B",
  },
});

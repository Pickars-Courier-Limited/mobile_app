/**
 * Full-screen call UI, "photo stage" layout with a blurred dark scrim
 * in both light and dark mode.
 */
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  Modal,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { BlurView } from "expo-blur";
import { Ionicons } from "@expo/vector-icons";
import type { CallState } from "@/services/call/callTypes";
import { useTheme } from "@/contexts/ThemeContext";

type Palette = {
  dark: boolean;
  bg: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
  accentSoft: string;
  success: string;
  danger: string;
};

function usePalette(): Palette {
  const { theme, isDark } = useTheme();
  return {
    dark: isDark,
    bg: theme.background,
    surface: theme.surface,
    border: theme.border,
    text: theme.text,
    muted: theme.textSecondary,
    accent: theme.primary,
    accentSoft: theme.primarySoft,
    success: isDark ? "#22C55E" : "#16A34A",
    danger: theme.primary,
  };
}

/** Always high-contrast dark-scrimmed tokens when a photo backdrop is present. */
type Tone = {
  fg: string;
  sub: string;
  glass: string;
  glassFg: string;
  selBg: string;
  selFg: string;
  ring: string;
  arc: string;
};

function makeTone(onPhoto: boolean, P: Palette): Tone {
  return onPhoto
    ? {
        fg: "#FFFFFF",
        sub: "rgba(255,255,255,0.76)",
        glass: "rgba(255,255,255,0.18)",
        glassFg: "#FFFFFF",
        selBg: "#FFFFFF",
        selFg: "#111111",
        ring: "rgba(255,255,255,0.34)",
        arc: "#FFFFFF",
      }
    : {
        fg: P.text,
        sub: P.muted,
        glass: P.surface,
        glassFg: P.text,
        selBg: P.text,
        selFg: P.bg,
        ring: P.border,
        arc: P.text,
      };
}

interface Props {
  call: CallState;
  onAccept: () => void;
  onReject: () => void;
  onHangup: (source?: string) => void;
  onToggleMute: () => void;
  onToggleSpeaker: () => void;
  /** Collapse to the floating call pill without hanging up. */
  onMinimize?: () => void;
  /** True while the call is shown as the floating pill. */
  minimized?: boolean;
}

const F = {
  regular: "Lufga-Regular",
  medium: "Lufga-Medium",
  semibold: "Lufga-SemiBold",
  bold: "Lufga-Bold",
};

const SIDE = 22;
const GLASS = 58;
const TOP_GLASS = 42;
const BIG = 82;
const INNER = 46;
const BIG_ACTION = 72;
const WAVE_BARS = 32;

const initials = (name?: string | null) =>
  (name || "?")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";

const formatDuration = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

function useTicker(active: boolean) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [active]);
}

function useLoop(
  on: boolean,
  duration: number,
  easing: (t: number) => number = Easing.linear,
) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) {
      v.stopAnimation();
      v.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(v, {
        toValue: 1,
        duration,
        easing,
        useNativeDriver: true,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [v, on, duration, easing]);
  return v;
}

function Reveal({
  children,
  delay = 0,
  from = 16,
  scaleFrom = 1,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  from?: number;
  scaleFrom?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.delay(delay),
      Animated.spring(v, {
        toValue: 1,
        tension: 70,
        friction: 9,
        useNativeDriver: true,
      }),
    ]).start();
  }, [v, delay]);
  return (
    <Animated.View
      style={[
        style,
        {
          opacity: v.interpolate({
            inputRange: [0, 0.6, 1],
            outputRange: [0, 1, 1],
            extrapolate: "clamp",
          }),
          transform: [
            {
              translateY: v.interpolate({
                inputRange: [0, 1],
                outputRange: [from, 0],
              }),
            },
            {
              scale: v.interpolate({
                inputRange: [0, 1],
                outputRange: [scaleFrom, 1],
              }),
            },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

function Press({
  onPress,
  label,
  selected,
  wrapStyle,
  style,
  children,
}: {
  onPress: () => void;
  label: string;
  selected?: boolean;
  wrapStyle?: StyleProp<ViewStyle>;
  style?: StyleProp<ViewStyle>;
  children: React.ReactNode;
}) {
  const sc = useRef(new Animated.Value(1)).current;
  const to = (value: number) =>
    Animated.spring(sc, {
      toValue: value,
      speed: 40,
      bounciness: 8,
      useNativeDriver: true,
    }).start();
  return (
    <Animated.View style={[wrapStyle, { transform: [{ scale: sc }] }]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => to(0.92)}
        onPressOut={() => to(1)}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={selected === undefined ? undefined : { selected }}
        style={style}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

function Fade({
  position,
  height,
  max,
  steps = 36,
}: {
  position: "top" | "bottom";
  height: number;
  max: number;
  steps?: number;
}) {
  const bands = Array.from({ length: steps }, (_, i) => {
    const t = (i + 1) / steps;
    return Math.pow(t, 1.7) * max;
  });
  const ordered = position === "bottom" ? bands : [...bands].reverse();
  return (
    <View
      pointerEvents="none"
      style={
        {
          position: "absolute",
          left: 0,
          right: 0,
          [position]: 0,
          height,
        } as ViewStyle
      }
    >
      {ordered.map((o, i) => (
        <View
          key={i}
          style={{ flex: 1, backgroundColor: `rgba(0,0,0,${o.toFixed(3)})` }}
        />
      ))}
    </View>
  );
}

function Ring({
  on,
  delay,
  color,
  size,
}: {
  on: boolean;
  delay: number;
  color: string;
  size: number;
}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) {
      v.stopAnimation();
      v.setValue(0);
      return;
    }
    const anim = Animated.sequence([
      Animated.delay(delay),
      Animated.loop(
        Animated.timing(v, {
          toValue: 1,
          duration: 2000,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ),
    ]);
    anim.start();
    return () => anim.stop();
  }, [on, delay, v]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: "absolute",
        width: size,
        height: size,
        borderRadius: size / 2,
        borderWidth: 1.5,
        borderColor: color,
        opacity: v.interpolate({
          inputRange: [0, 0.02, 1],
          outputRange: [0, 0.65, 0],
        }),
        transform: [
          {
            scale: v.interpolate({
              inputRange: [0, 1],
              outputRange: [1, 1.65],
            }),
          },
        ],
      }}
    />
  );
}

function Dots({ color }: { color: string }) {
  const t = useLoop(true, 1200);
  return (
    <View style={{ flexDirection: "row", gap: 4, marginLeft: 6, marginTop: 2 }}>
      {[0, 1, 2].map((i) => (
        <Animated.View
          key={i}
          style={[
            s.dot,
            {
              backgroundColor: color,
              opacity: t.interpolate({
                inputRange: [0, (i + 0.5) / 4, (i + 1.5) / 4, 1],
                outputRange: [0.25, 1, 0.25, 0.25],
                extrapolate: "clamp",
              }),
              transform: [
                {
                  translateY: t.interpolate({
                    inputRange: [0, (i + 0.5) / 4, (i + 1.5) / 4, 1],
                    outputRange: [0, -2.5, 0, 0],
                    extrapolate: "clamp",
                  }),
                },
              ],
            },
          ]}
        />
      ))}
    </View>
  );
}

function Bar({ i, on, color }: { i: number; on: boolean; color: string }) {
  const v = useRef(new Animated.Value(0.14)).current;
  const height = 8 + ((i * 37) % 8) * 3;
  useEffect(() => {
    if (!on) {
      Animated.timing(v, {
        toValue: 0.14,
        duration: 260,
        useNativeDriver: true,
      }).start();
      return;
    }
    let stop = false;
    const run = () => {
      if (stop) return;
      Animated.timing(v, {
        toValue: 0.2 + Math.random() * 0.8,
        duration: 170 + Math.random() * 280,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }).start(({ finished }) => finished && run());
    };
    run();
    return () => {
      stop = true;
      v.stopAnimation();
    };
  }, [on, v]);
  return (
    <Animated.View
      style={{
        width: 2.5,
        height,
        borderRadius: 2,
        backgroundColor: color,
        transform: [{ scaleY: v }],
      }}
    />
  );
}

function Waveform({ live, color }: { live: boolean; color: string }) {
  return (
    <View style={s.wave}>
      {Array.from({ length: WAVE_BARS }, (_, i) => (
        <Bar key={i} i={i} on={live} color={color} />
      ))}
    </View>
  );
}

function GlassDot({
  icon,
  K,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  K: Tone;
}) {
  return (
    <View style={[s.topGlass, { backgroundColor: K.glass }]}>
      <Ionicons name={icon} size={16} color={K.glassFg} />
    </View>
  );
}

function GlassBtn({
  icon,
  label,
  onPress,
  selected,
  K,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  selected?: boolean;
  K: Tone;
}) {
  return (
    <Press
      onPress={onPress}
      label={label}
      selected={selected}
      style={[s.glassBtn, { backgroundColor: selected ? K.selBg : K.glass }]}
    >
      <Ionicons name={icon} size={21} color={selected ? K.selFg : K.glassFg} />
    </Press>
  );
}

function EndButton({
  label,
  onPress,
  spinning,
  K,
  color,
}: {
  label: string;
  onPress: () => void;
  spinning: boolean;
  K: Tone;
  color: string;
}) {
  const spin = useLoop(spinning, 3200);
  return (
    <Press onPress={onPress} label={label} style={s.endWrap}>
      <View style={[s.endRing, { borderColor: K.ring }]} />
      <Animated.View
        pointerEvents="none"
        style={[
          s.endArc,
          {
            borderTopColor: K.arc,
            transform: [
              {
                rotate: spin.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["0deg", "360deg"],
                }),
              },
            ],
          },
        ]}
      />
      <View style={[s.endInner, { backgroundColor: color }]}>
        <Ionicons
          name="call"
          size={20}
          color="#FFFFFF"
          style={{ transform: [{ rotate: "135deg" }] }}
        />
      </View>
    </Press>
  );
}

function ActionBtn({
  label,
  color,
  onPress,
  rotate,
  pulse,
  K,
}: {
  label: string;
  color: string;
  onPress: () => void;
  rotate?: boolean;
  pulse?: boolean;
  K: Tone;
}) {
  return (
    <View style={{ alignItems: "center", gap: 9 }}>
      <View style={s.actionHolder}>
        <Ring on={!!pulse} delay={0} color={color} size={BIG_ACTION} />
        <Ring on={!!pulse} delay={700} color={color} size={BIG_ACTION} />
        <Press
          onPress={onPress}
          label={label}
          style={[s.action, { backgroundColor: color }]}
        >
          <Ionicons
            name="call"
            size={26}
            color="#FFFFFF"
            style={rotate ? { transform: [{ rotate: "135deg" }] } : undefined}
          />
        </Press>
      </View>
      <Text style={[s.actionLabel, { color: K.sub }]}>{label}</Text>
    </View>
  );
}

export function CallScreen({
  call,
  onAccept,
  onReject,
  onHangup,
  onToggleMute,
  onToggleSpeaker,
  onMinimize,
  minimized,
}: Props) {
  const P = usePalette();
  const { height } = useWindowDimensions();
  const { phase, peer, muted, speakerOn, connectedAt, endMessage, isCaller } =
    call;
  useTicker(phase === "active");

  const visible = phase !== "idle" && !minimized;
  const onPhoto = !!peer?.avatar;
  const K = makeTone(onPhoto, P);

  const name =
    peer?.name || (peer?.role === "rider" ? "Your rider" : "Your customer");
  const roleLabel = call.kind === "support" ? "Support" : peer?.role === "rider" ? "Rider" : "Customer";
  const ringing = phase === "incoming" || phase === "outgoing";
  const inCall =
    phase === "outgoing" || phase === "connecting" || phase === "active";

  const endV = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(endV, {
      toValue: phase === "ended" ? 1 : 0,
      duration: 320,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [phase, endV]);

  const zoom = useLoop(visible, 16000, Easing.inOut(Easing.sin));
  const drift = useLoop(visible && !onPhoto, 9000, Easing.inOut(Easing.sin));

  const status = (() => {
    switch (phase) {
      case "incoming":
        return "Incoming call";
      case "outgoing":
        return call.callId ? "Ringing" : "Calling";
      case "connecting":
        return "Connecting";
      case "ended":
        return endMessage || "Call ended";
      default:
        return "";
    }
  })();

  const fadeBottom = Math.round(height * 0.65);
  const fadeTop = Math.round(height * 0.25);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      statusBarTranslucent
      onRequestClose={() =>
        phase === "incoming"
          ? undefined // Android back never declines a ringing call: use Accept / Decline
          : onMinimize && inCall
            ? onMinimize() // Android back: keep talking, show the pill
            : onHangup("back button")
      }
    >
      <StatusBar
        barStyle={onPhoto || P.dark ? "light-content" : "dark-content"}
      />
      <View style={[s.screen, { backgroundColor: onPhoto ? "#000000" : P.bg }]}>
        {/* backdrop: rider/peer profile picture with dark blur + scrim */}
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              opacity: endV.interpolate({
                inputRange: [0, 1],
                outputRange: [1, 0.55],
              }),
              transform: [
                {
                  scale: endV.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 0.97],
                  }),
                },
              ],
            },
          ]}
        >
          {onPhoto ? (
            <>
              <Animated.View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    transform: [
                      {
                        scale: zoom.interpolate({
                          inputRange: [0, 0.5, 1],
                          outputRange: [1.05, 1.12, 1.05],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <Image
                  source={{ uri: peer?.avatar as string }}
                  style={StyleSheet.absoluteFill}
                  resizeMode="cover"
                />
              </Animated.View>
              {/* Same dark treatment in light and dark mode so white text
                  always reads: heavy blur + a deeper scrim + edge fades. */}
              <BlurView
                intensity={80}
                tint="dark"
                style={StyleSheet.absoluteFill}
              />
              <View
                style={[
                  StyleSheet.absoluteFill,
                  { backgroundColor: "rgba(0, 0, 0, 0.68)" },
                ]}
              />
              <Fade position="top" height={fadeTop} max={0.55} />
              <Fade position="bottom" height={fadeBottom} max={0.85} />
            </>
          ) : (
            <View
              style={[
                StyleSheet.absoluteFill,
                { backgroundColor: P.accentSoft },
              ]}
            >
              <Animated.View
                style={[
                  s.giant,
                  {
                    transform: [
                      {
                        translateX: drift.interpolate({
                          inputRange: [0, 0.5, 1],
                          outputRange: [0, -24, 0],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <Text
                  style={[s.giantText, { color: P.text }]}
                  numberOfLines={1}
                >
                  {initials(name)}
                </Text>
              </Animated.View>
            </View>
          )}
        </Animated.View>

        <View style={s.content}>
          {/* top bar */}
          <Reveal from={-14}>
            <View style={s.top}>
              {onMinimize && inCall ? (
                <Press onPress={onMinimize} label="Minimize call" style={[s.topGlass, { backgroundColor: K.glass }]}>
                  <Ionicons name="chevron-down" size={18} color={K.glassFg} />
                </Press>
              ) : (
                <GlassDot icon="lock-closed" K={K} />
              )}
              <Text style={[s.title, { color: K.fg }]}>Pickars call</Text>
              <GlassDot icon="wifi" K={K} />
            </View>
          </Reveal>

          {/* bottom stack */}
          <View style={s.bottom}>
            <Reveal from={12} delay={120}>
              <View style={s.metaRow}>
                <Text style={[s.metaBig, { color: K.fg }]}>{roleLabel}</Text>
                <View style={[s.metaDivider, { backgroundColor: K.sub }]} />
                <View>
                  <Text style={[s.metaSmall, { color: K.sub }]}>
                    Free in-app call
                  </Text>
                  <Text style={[s.metaSmall, { color: K.sub }]}>
                    {isCaller ? "No airtime used" : "Over the internet"}
                  </Text>
                </View>
              </View>
            </Reveal>

            <Reveal from={20} delay={220} style={s.fullWidth}>
              <Text
                style={[s.name, { color: K.fg }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.65}
              >
                {name}
              </Text>
            </Reveal>

            <Reveal
              key={phase === "active" ? "timer" : status}
              from={8}
              delay={phase === "active" ? 0 : 320}
            >
              {phase === "active" ? (
                <View style={s.timerRow}>
                  <View style={[s.liveDot, { backgroundColor: P.success }]} />
                  <Text style={[s.timer, { color: K.fg }]}>
                    {connectedAt
                      ? formatDuration(Date.now() - connectedAt)
                      : "00:00"}
                  </Text>
                </View>
              ) : (
                <View style={s.statusRow}>
                  <Text style={[s.status, { color: K.sub }]}>{status}</Text>
                  {(ringing || phase === "connecting") && (
                    <Dots color={K.sub} />
                  )}
                </View>
              )}
            </Reveal>

            {phase === "active" && (
              <Reveal from={10} delay={100}>
                <Waveform live={!muted} color={muted ? K.sub : K.fg} />
              </Reveal>
            )}

            {phase === "active" && muted && (
              <Reveal from={8} scaleFrom={0.85}>
                <View style={[s.mutedPill, { backgroundColor: K.glass }]}>
                  <Ionicons name="mic-off" size={11} color={K.fg} />
                  <Text style={[s.mutedText, { color: K.fg }]}>
                    You’re muted
                  </Text>
                </View>
              </Reveal>
            )}

            {phase === "incoming" && (
              <Reveal
                key="c-incoming"
                from={60}
                delay={160}
                style={s.controlsWrap}
              >
                <View style={s.incomingRow}>
                  <ActionBtn
                    label="Decline"
                    color={P.danger}
                    rotate
                    onPress={onReject}
                    K={K}
                  />
                  <ActionBtn
                    label="Accept"
                    color={P.success}
                    pulse
                    onPress={onAccept}
                    K={K}
                  />
                </View>
              </Reveal>
            )}

            {inCall && (
              <Reveal key="c-call" from={60} delay={160} style={s.controlsWrap}>
                <View style={s.callRow}>
                  <GlassBtn
                    icon={muted ? "mic-off" : "mic-outline"}
                    label={muted ? "Unmute" : "Mute"}
                    onPress={onToggleMute}
                    selected={muted}
                    K={K}
                  />
                  <EndButton
                    label={phase === "outgoing" ? "Cancel call" : "End call"}
                    onPress={() => onHangup("end button")}
                    spinning
                    K={K}
                    color={P.danger}
                  />
                  <GlassBtn
                    icon={speakerOn ? "volume-high" : "volume-medium-outline"}
                    label={speakerOn ? "Speaker on" : "Speaker"}
                    onPress={onToggleSpeaker}
                    selected={speakerOn}
                    K={K}
                  />
                </View>
              </Reveal>
            )}

            {phase === "ended" && (
              <Reveal key="c-ended" from={32} style={s.controlsWrap}>
                <View style={s.endedRow}>
                  <Ionicons
                    name="call"
                    size={16}
                    color={K.sub}
                    style={{ transform: [{ rotate: "135deg" }] }}
                  />
                  <Text style={[s.endedText, { color: K.sub }]}>Closing…</Text>
                </View>
              </Reveal>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    flex: 1,
    justifyContent: "space-between",
    paddingTop: Platform.OS === "ios" ? 58 : (StatusBar.currentHeight ?? 24) + 16,
    paddingBottom: Platform.OS === "ios" ? 36 : 24,
  },

  /* backdrop fallback */
  giant: { position: "absolute", right: -10, top: "24%" },
  giantText: {
    fontSize: 180,
    lineHeight: 196,
    fontFamily: F.bold,
    opacity: 0.08,
  },

  /* top bar */
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  topGlass: {
    width: TOP_GLASS,
    height: TOP_GLASS,
    borderRadius: TOP_GLASS / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  title: { fontSize: 16, fontFamily: F.semibold },

  /* bottom stack */
  bottom: { paddingHorizontal: SIDE, alignItems: "center" },
  fullWidth: { maxWidth: "100%", alignSelf: "stretch" },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 4,
  },
  metaBig: { fontSize: 18, fontFamily: F.medium },
  metaDivider: { width: 1, height: 18, opacity: 0.45 },
  metaSmall: { fontSize: 11, fontFamily: F.regular, lineHeight: 14 },
  name: {
    fontSize: 32,
    lineHeight: 38,
    fontFamily: F.bold,
    textAlign: "center",
    letterSpacing: -0.5,
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 4,
    minHeight: 20,
  },
  status: { fontSize: 13, fontFamily: F.medium },
  dot: { width: 5, height: 5, borderRadius: 2.5 },
  timerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: 4,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  timer: {
    fontSize: 16,
    fontFamily: F.semibold,
    fontVariant: ["tabular-nums"],
  },
  wave: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    height: 34,
    marginTop: 14,
  },
  mutedPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  mutedText: { fontSize: 11, fontFamily: F.medium },

  /* controls */
  controlsWrap: { alignSelf: "stretch", marginTop: 24 },
  callRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
  },
  glassBtn: {
    width: GLASS,
    height: GLASS,
    borderRadius: GLASS / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  endWrap: {
    width: BIG,
    height: BIG,
    alignItems: "center",
    justifyContent: "center",
  },
  endRing: {
    position: "absolute",
    width: BIG,
    height: BIG,
    borderRadius: BIG / 2,
    borderWidth: 1.5,
  },
  endArc: {
    position: "absolute",
    width: BIG,
    height: BIG,
    borderRadius: BIG / 2,
    borderWidth: 2.5,
    borderColor: "transparent",
  },
  endInner: {
    width: INNER,
    height: INNER,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
  },
  incomingRow: {
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "flex-start",
  },
  actionHolder: {
    width: BIG_ACTION,
    height: BIG_ACTION,
    alignItems: "center",
    justifyContent: "center",
  },
  action: {
    width: BIG_ACTION,
    height: BIG_ACTION,
    borderRadius: BIG_ACTION / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  actionLabel: { fontSize: 12, fontFamily: F.medium },
  endedRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: BIG,
  },
  endedText: { fontSize: 12, fontFamily: F.medium },
});

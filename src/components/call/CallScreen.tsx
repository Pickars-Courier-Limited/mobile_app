/**
 * Full-screen call UI, same look in Pickars and Pickars Driver (this file is
 * kept identical in both apps): dark illustrated backdrop, a status pill with
 * a live dot along the top, the other person's photo and name in the middle,
 * and a floating glass control bar of round buttons that turn white when on.
 *
 * Only the layout lives here. Ringing, answering, audio and the native call
 * screens (CallKit / Android full-screen) are all in CallContext.
 */
import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  Modal,
  Pressable,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import type { CallState } from "@/services/call/callTypes";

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

const BACKDROP = require("../../../assets/images/rider.png");

const C = {
  black: "#000000",
  white: "#FFFFFF",
  gray: "#8C8C8C",
  glass: "#000000CC",
  card: "#FFFFFF12",
  cardStrong: "#FFFFFF1F",
  surface: "#141414",
  live: "#FF0000", // Pickars red for the live dot
};

const F = {
  regular: "Lufga-Regular",
  medium: "Lufga-Medium",
  bold: "Lufga-SemiBold",
};

const pad = (n: number) => String(n).padStart(2, "0");
const formatDuration = (ms: number) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
};

/** Re-renders every second while the call is connected. */
function useElapsed(connectedAt: number | null, running: boolean) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!running) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [running]);
  return connectedAt ? Math.max(0, now - connectedAt) : 0;
}

function RoundButton({
  label,
  onPress,
  children,
  active = false,
  large = false,
  style,
}: {
  label: string;
  onPress: () => void;
  children: React.ReactNode;
  active?: boolean;
  large?: boolean;
  style?: object;
}) {
  const size = large ? 68 : 54;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        s.round,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: active ? C.white : C.cardStrong,
          opacity: pressed ? 0.75 : 1,
        },
        style,
      ]}
    >
      {children}
    </Pressable>
  );
}

function Avatar({ uri, name, size }: { uri: string | null | undefined; name: string; size: number }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  const box = { width: size, height: size, borderRadius: size / 2 };
  return uri ? (
    <Image source={{ uri }} style={[box, s.avatarRing]} />
  ) : (
    <View style={[box, s.avatarRing, s.avatarEmpty]}>
      <Text style={[s.initials, { fontSize: size * 0.34 }]}>{initials || "?"}</Text>
    </View>
  );
}

/** Soft breathing ring around the photo while it rings. */
function Pulse({ on, size }: { on: boolean; size: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) {
      v.setValue(0);
      return undefined;
    }
    const loop = Animated.loop(
      Animated.timing(v, { toValue: 1, duration: 1800, easing: Easing.out(Easing.quad), useNativeDriver: true })
    );
    loop.start();
    return () => loop.stop();
  }, [on, v]);
  if (!on) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        s.pulse,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] }) }],
        },
      ]}
    />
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
  const { phase, peer, muted, speakerOn, connectedAt, endMessage } = call;
  const elapsed = useElapsed(connectedAt, phase === "active");

  const visible = phase !== "idle" && !minimized;
  const name = peer?.name || (peer?.role === "rider" ? "Your rider" : "Your customer");
  const roleLabel = call.kind === "support" ? "Pickars Support" : peer?.role === "rider" ? "Pickars rider" : "Pickars customer";
  const ringing = phase === "incoming" || phase === "outgoing";
  const inCall = phase === "outgoing" || phase === "connecting" || phase === "active";

  const status = (() => {
    switch (phase) {
      case "incoming":
        return "Incoming voice call";
      case "outgoing":
        return call.callId ? "Ringing…" : "Calling…";
      case "connecting":
        return "Connecting…";
      case "active":
        return "Ongoing voice call";
      case "ended":
        return endMessage || "Call ended";
      default:
        return "";
    }
  })();
  const subline = phase === "active" ? formatDuration(elapsed) : phase === "ended" ? status : roleLabel;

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
            ? onMinimize() // keep talking, show the floating pill
            : onHangup("back button")
      }
    >
      <StatusBar barStyle="light-content" />
      <View style={s.root}>
        <Image source={BACKDROP} resizeMode="cover" style={s.backdrop} />

        <SafeAreaView style={s.safe} edges={["top", "bottom"]}>
          {/* top: minimise · status pill · end */}
          <View style={s.top}>
            {onMinimize && inCall ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Minimise call" onPress={onMinimize} style={s.topBtn}>
                <Ionicons name="chevron-down" size={18} color={C.white} />
              </Pressable>
            ) : null}
            <View style={s.pill}>
              <View style={[s.liveDot, { backgroundColor: phase === "ended" ? C.gray : C.live }]} />
              <Text numberOfLines={1} style={s.pillText}>
                {status}
              </Text>
            </View>
            {inCall ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={phase === "outgoing" ? "Cancel call" : "End call"}
                onPress={() => onHangup("top end button")}
                style={[s.topBtn, { backgroundColor: C.white }]}
              >
                <Ionicons name="call" size={18} color={C.black} style={s.hangIcon} />
              </Pressable>
            ) : (
              <View style={s.topBtn}>
                <Ionicons name="lock-closed" size={16} color={C.white} />
              </View>
            )}
          </View>

          {/* middle: who */}
          <View style={s.center}>
            <View style={s.avatarWrap}>
              <Pulse on={ringing} size={132} />
              <Avatar uri={peer?.avatar} name={name} size={132} />
            </View>
            <Text numberOfLines={1} style={s.name}>
              {name}
            </Text>
            <Text style={s.subline}>{subline}</Text>
            {phase === "active" && muted ? (
              <View style={s.notice}>
                <Ionicons name="mic-off" size={14} color={C.white} />
                <Text style={s.noticeText}>You’re muted</Text>
              </View>
            ) : null}
          </View>

          {/* bottom: controls */}
          <View style={s.bottom}>
            {phase === "incoming" ? (
              <View style={s.incoming}>
                <View style={s.choice}>
                  <RoundButton label="Decline" onPress={onReject} large style={{ backgroundColor: C.cardStrong }}>
                    <Ionicons name="call" size={26} color={C.white} style={s.hangIcon} />
                  </RoundButton>
                  <Text style={s.choiceText}>Decline</Text>
                </View>
                <View style={s.choice}>
                  <RoundButton label="Accept" onPress={onAccept} large style={{ backgroundColor: C.white }}>
                    <Ionicons name="call" size={26} color={C.black} />
                  </RoundButton>
                  <Text style={s.choiceText}>Accept</Text>
                </View>
              </View>
            ) : inCall ? (
              <View style={s.controls}>
                <RoundButton label={speakerOn ? "Speaker on" : "Speaker"} onPress={onToggleSpeaker} active={speakerOn}>
                  <Ionicons name={speakerOn ? "volume-high" : "volume-mute"} size={22} color={speakerOn ? C.black : C.white} />
                </RoundButton>
                <RoundButton label={muted ? "Unmute" : "Mute"} onPress={onToggleMute} active={muted}>
                  <Ionicons name={muted ? "mic-off" : "mic"} size={22} color={muted ? C.black : C.white} />
                </RoundButton>
                {onMinimize ? (
                  <RoundButton label="Minimise call" onPress={onMinimize}>
                    <Ionicons name="contract" size={22} color={C.white} />
                  </RoundButton>
                ) : null}
                <RoundButton
                  label={phase === "outgoing" ? "Cancel call" : "End call"}
                  onPress={() => onHangup("end button")}
                  active
                >
                  <Ionicons name="call" size={22} color={C.black} style={s.hangIcon} />
                </RoundButton>
              </View>
            ) : null}
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.black },
  backdrop: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, width: "100%", height: "100%" },
  safe: { flex: 1, paddingHorizontal: 16 },
  top: { flexDirection: "row", alignItems: "center", gap: 10, paddingTop: 8 },
  pill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 46,
    paddingHorizontal: 16,
    borderRadius: 999,
    backgroundColor: C.glass,
  },
  pillText: { flexShrink: 1, color: C.white, fontFamily: F.medium, fontSize: 14 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  topBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: C.glass,
    alignItems: "center",
    justifyContent: "center",
  },
  hangIcon: { transform: [{ rotate: "135deg" }] },
  center: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  avatarWrap: { alignItems: "center", justifyContent: "center" },
  avatarRing: { borderWidth: 2, borderColor: "#FFFFFF33" },
  avatarEmpty: { backgroundColor: C.surface, alignItems: "center", justifyContent: "center" },
  initials: { color: C.white, fontFamily: F.bold },
  pulse: { position: "absolute", borderWidth: 2, borderColor: C.white },
  name: { color: C.white, fontFamily: F.bold, fontSize: 28, textAlign: "center", maxWidth: "90%" },
  subline: { color: C.gray, fontFamily: F.regular, fontSize: 15, textAlign: "center" },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: C.card,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginTop: 6,
  },
  noticeText: { color: C.white, fontFamily: F.medium, fontSize: 13 },
  bottom: { gap: 14, paddingBottom: 12 },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: C.glass,
    borderRadius: 999,
    padding: 10,
  },
  round: { alignItems: "center", justifyContent: "center" },
  incoming: { flexDirection: "row", justifyContent: "space-around", paddingBottom: 12 },
  choice: { alignItems: "center", gap: 8 },
  choiceText: { color: C.white, fontFamily: F.medium, fontSize: 13 },
});

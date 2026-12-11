/**
 * Ringtone, ringback, vibration and audio routing for calls.
 * Wraps react-native-incall-manager; every call is guarded so a missing
 * native module (e.g. an old dev build) degrades to vibration only.
 */
import { Platform, Vibration } from "react-native";

let InCall: any = null;
try {
  InCall = require("react-native-incall-manager").default;
} catch {
  InCall = null;
}

const safe = (fn: () => void) => {
  try {
    fn();
  } catch (err) {
    console.warn("[callAudio]", (err as Error)?.message ?? err);
  }
};

const RING_VIBRATION = Platform.OS === "android" ? [0, 1000, 1000] : [1000, 1000];

export const callAudio = {
  /** Incoming call: system ringtone + vibration (loops until stopped). */
  startRinging() {
    Vibration.vibrate(RING_VIBRATION, true);
    safe(() => InCall?.startRingtone("_DEFAULT_", RING_VIBRATION, "playback", 45));
  },
  stopRinging() {
    Vibration.cancel();
    safe(() => InCall?.stopRingtone());
  },

  /**
   * Outgoing call: audio session + the Pickars ringback tone
   * (assets/sounds/incallmanager_ringback.mp3, packed by plugins/withCallRingback),
   * looping until the other person answers (startActive), declines or the call
   * ends (stopAll).
   */
  startOutgoing() {
    safe(() => InCall?.start({ media: "audio", auto: true, ringback: "_BUNDLE_" }));
    safe(() => InCall?.setKeepScreenOn(true));
  },

  /** Call connected: stop tones, keep an audio session, start on earpiece. */
  startActive(speakerOn: boolean) {
    safe(() => InCall?.stopRingback());
    safe(() => InCall?.start({ media: "audio", auto: true }));
    safe(() => InCall?.setKeepScreenOn(true));
    safe(() => InCall?.setForceSpeakerphoneOn(speakerOn));
  },

  setSpeaker(on: boolean) {
    safe(() => InCall?.setForceSpeakerphoneOn(on));
  },

  /** Tear everything down. */
  stopAll() {
    Vibration.cancel();
    safe(() => InCall?.stopRingtone());
    safe(() => InCall?.stopRingback());
    safe(() => InCall?.setForceSpeakerphoneOn(false));
    safe(() => InCall?.setKeepScreenOn(false));
    safe(() => InCall?.stop());
  },
};

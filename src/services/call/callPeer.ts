/**
 * WebRTC audio peer for one call (react-native-webrtc).
 *  - Caller creates the offer once the callee accepts.
 *  - Callee answers the offer.
 *  - ICE candidates that arrive before the remote description are queued.
 *  - Every incoming signal is processed in order on one promise chain.
 */
import { PermissionsAndroid, Platform } from "react-native";
import {
  mediaDevices,
  MediaStream,
  RTCIceCandidate,
  RTCPeerConnection,
  RTCSessionDescription,
} from "react-native-webrtc";

export type Signal =
  | { type: "offer"; sdp: string }
  | { type: "answer"; sdp: string }
  | { type: "candidate"; candidate: any };

const iceServers = (): any[] => {
  const servers: any[] = [
    { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
  ];
  // A TURN server is needed for calls between some mobile networks (symmetric NAT).
  const turnUrl = process.env.EXPO_PUBLIC_TURN_URL;
  if (turnUrl) {
    servers.push({
      urls: turnUrl.split(",").map((u) => u.trim()),
      username: process.env.EXPO_PUBLIC_TURN_USERNAME,
      credential: process.env.EXPO_PUBLIC_TURN_CREDENTIAL,
    });
  }
  return servers;
};

/** Asks for microphone access (Android needs a runtime prompt). */
export const ensureMicPermission = async (): Promise<boolean> => {
  if (Platform.OS !== "android") return true; // iOS prompts on getUserMedia
  const res = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
  return res === PermissionsAndroid.RESULTS.GRANTED;
};

export interface PeerCallbacks {
  onSignal: (signal: Signal) => void;
  onConnected: () => void;
  onFailed: () => void;
}

export class CallPeer {
  private pc: RTCPeerConnection;
  private localStream: MediaStream | null = null;
  private pendingCandidates: any[] = [];
  private queue: Promise<void> = Promise.resolve();
  private closed = false;
  private connected = false;

  constructor(private cb: PeerCallbacks) {
    this.pc = new RTCPeerConnection({ iceServers: iceServers() });

    (this.pc as any).addEventListener("icecandidate", (e: any) => {
      if (e.candidate && !this.closed) this.cb.onSignal({ type: "candidate", candidate: e.candidate });
    });
    (this.pc as any).addEventListener("connectionstatechange", () => {
      const state = (this.pc as any).connectionState;
      if (state === "connected" && !this.connected) {
        this.connected = true;
        this.cb.onConnected();
      } else if (state === "failed" && !this.closed) {
        this.cb.onFailed();
      }
    });
    // Older stacks only report ICE state.
    (this.pc as any).addEventListener("iceconnectionstatechange", () => {
      const state = (this.pc as any).iceConnectionState;
      if ((state === "connected" || state === "completed") && !this.connected) {
        this.connected = true;
        this.cb.onConnected();
      } else if (state === "failed" && !this.closed) {
        this.cb.onFailed();
      }
    });
  }

  /** Captures the microphone and attaches it to the connection. */
  async startLocalAudio(): Promise<void> {
    const stream = (await mediaDevices.getUserMedia({ audio: true, video: false })) as MediaStream;
    if (this.closed) {
      stream.getTracks().forEach((t) => t.stop());
      return;
    }
    this.localStream = stream;
    stream.getTracks().forEach((track) => this.pc.addTrack(track, stream));
  }

  /** Caller side: create and send the offer. */
  async createOffer(): Promise<void> {
    const offer = await this.pc.createOffer({ offerToReceiveAudio: true, offerToReceiveVideo: false } as any);
    await this.pc.setLocalDescription(offer);
    this.cb.onSignal({ type: "offer", sdp: (offer as any).sdp });
  }

  /** Feeds a signal from the other side, strictly in arrival order. */
  handleSignal(signal: Signal): Promise<void> {
    this.queue = this.queue.then(() => this.process(signal)).catch((err) => {
      console.warn("[callPeer] signal failed:", err?.message ?? err);
    });
    return this.queue;
  }

  private async process(signal: Signal) {
    if (this.closed) return;
    if (signal.type === "offer") {
      await this.pc.setRemoteDescription(new RTCSessionDescription({ type: "offer", sdp: signal.sdp }));
      await this.flushCandidates();
      const answer = await this.pc.createAnswer();
      await this.pc.setLocalDescription(answer);
      this.cb.onSignal({ type: "answer", sdp: (answer as any).sdp });
    } else if (signal.type === "answer") {
      await this.pc.setRemoteDescription(new RTCSessionDescription({ type: "answer", sdp: signal.sdp }));
      await this.flushCandidates();
    } else if (signal.type === "candidate" && signal.candidate) {
      if (!this.pc.remoteDescription) {
        this.pendingCandidates.push(signal.candidate);
      } else {
        await this.pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
      }
    }
  }

  private async flushCandidates() {
    const pending = this.pendingCandidates;
    this.pendingCandidates = [];
    for (const c of pending) {
      await this.pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => undefined);
    }
  }

  setMuted(muted: boolean) {
    this.localStream?.getAudioTracks().forEach((t) => {
      t.enabled = !muted;
    });
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try {
      this.localStream?.getTracks().forEach((t) => t.stop());
    } catch {}
    try {
      this.pc.close();
    } catch {}
    this.localStream = null;
  }
}

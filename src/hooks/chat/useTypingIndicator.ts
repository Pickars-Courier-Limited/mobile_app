/**
 * Live "Typing..." for the ride chat (Socket.IO events `typing` / `stop_typing`,
 * relayed by the server to the other participant in the ride room).
 *
 * Sending side: call onTextChange(text) from the input. `typing` goes out
 * when typing starts and is refreshed every few seconds while it continues;
 * `stop_typing` goes out after 2.5 s without keystrokes, when the input is
 * cleared, when a message is sent (onSent) and when leaving the chat.
 * Receiving side: peerTyping turns on with the other person's `typing` and
 * clears on `stop_typing` — or by itself after 5 s if a stop never arrives.
 */
import { useCallback, useEffect, useRef, useState } from "react";

type SocketLike = {
  emit: (event: string, data?: any) => void;
  on: (event: string, cb: (data: any) => void) => void;
  off: (event: string, cb: (data: any) => void) => void;
};

const IDLE_MS = 2500; // stop after this long without keystrokes
const REFRESH_MS = 2000; // re-announce while still typing
const PEER_TIMEOUT_MS = 5000; // receiver safety net

export function useTypingIndicator(
  socket: SocketLike | null | undefined,
  groupId: string | null | undefined,
  me: "customer" | "driver"
) {
  const [peerTyping, setPeerTyping] = useState(false);
  const typing = useRef(false);
  const lastSent = useRef(0);
  const idleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const peerTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stop = useCallback(() => {
    if (idleTimer.current) clearTimeout(idleTimer.current);
    idleTimer.current = null;
    if (!typing.current) return;
    typing.current = false;
    if (socket && groupId) socket.emit("stop_typing", { groupId: String(groupId), sender: me });
  }, [socket, groupId, me]);

  const onTextChange = useCallback(
    (text: string) => {
      if (!socket || !groupId) return;
      if (!text.trim()) return stop();
      const now = Date.now();
      if (!typing.current || now - lastSent.current > REFRESH_MS) {
        typing.current = true;
        lastSent.current = now;
        socket.emit("typing", { groupId: String(groupId), sender: me });
      }
      if (idleTimer.current) clearTimeout(idleTimer.current);
      idleTimer.current = setTimeout(stop, IDLE_MS);
    },
    [socket, groupId, me, stop]
  );

  // Listen for the other participant.
  useEffect(() => {
    if (!socket || !groupId) return;
    const mine = (d: any) => String(d?.groupId) === String(groupId) && d?.sender !== me;
    const onTyping = (d: any) => {
      if (!mine(d)) return;
      setPeerTyping(true);
      if (peerTimer.current) clearTimeout(peerTimer.current);
      peerTimer.current = setTimeout(() => setPeerTyping(false), PEER_TIMEOUT_MS);
    };
    const onStop = (d: any) => {
      if (String(d?.groupId) !== String(groupId) || d?.sender === me) return;
      if (peerTimer.current) clearTimeout(peerTimer.current);
      setPeerTyping(false);
    };
    // Their message arrived → they're done typing.
    const onMessage = (m: any) => {
      if (String(m?.groupId) === String(groupId) && m?.sender !== me) onStop({ groupId, sender: m?.sender });
    };
    socket.on("typing", onTyping);
    socket.on("stop_typing", onStop);
    socket.on("receive_message_ride_message", onMessage);
    return () => {
      socket.off("typing", onTyping);
      socket.off("stop_typing", onStop);
      socket.off("receive_message_ride_message", onMessage);
      if (peerTimer.current) clearTimeout(peerTimer.current);
    };
  }, [socket, groupId, me]);

  // Leaving the chat clears our indicator on the other side.
  useEffect(() => () => stop(), [stop]);

  return { peerTyping, onTextChange, onSent: stop };
}

import React, { ReactNode, useCallback } from "react";
import { CallProvider } from "@/contexts/CallContext";
import { useSocket } from "@/contexts/SocketContext";
import { ensureSocketConnected } from "@/services/socket/socketClient";
import { useAuth } from "@/contexts/AuthContext";
import { getAuthToken } from "@/services/storage/authStorage";

/** Wires in-app calling to the customer's socket and session. */
export function CustomerCallProvider({ children }: { children: ReactNode }) {
  const { socket } = useSocket();
  const { token } = useAuth();
  const getToken = useCallback(() => getAuthToken(), []);

  return (
    <CallProvider socket={socket} role="customer" getToken={getToken} sessionKey={token} ensureConnected={ensureSocketConnected}>
      {children}
    </CallProvider>
  );
}

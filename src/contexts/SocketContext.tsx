import { BaseUrl } from "@/api/baseurl";
import React, { createContext, useContext } from "react";
import { io, Socket } from "socket.io-client";

const socket = io(BaseUrl);

interface SocketContextType {
  socket: Socket;
}

const SocketContext = createContext<SocketContextType>({ socket });

export const useSocket = () => {
  return useContext(SocketContext);
};

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  return (
    <SocketContext.Provider value={{ socket }}>
      {children}
    </SocketContext.Provider>
  );
};

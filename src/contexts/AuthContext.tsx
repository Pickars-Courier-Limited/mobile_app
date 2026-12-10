import { syncVoipToken } from "@/services/calls/nativeCallUI";
import React, { createContext, ReactNode, useCallback, useContext, useEffect, useState } from "react";
import {
  getAuthToken,
  getUser,
  removeAuthToken,
  saveAuthToken,
  saveUser,
} from "@/services/storage/authStorage";
import { sessionEvents } from "@/services/session/sessionEvents";
import {
  linkDeviceToUser,
  onPushTokenRefresh,
  registerDeviceAnonymously,
  unlinkDevice,
} from "@/services/push/pushNotifications";
import { isTokenUsable } from "@/utils/jwt";
import { useAppDispatch } from "@/store/hooks";
import { resetSession } from "@/store";

type User = any;

type AuthContextType = {
  token: string | null;
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (token: string, userData?: User) => Promise<void>;
  logout: () => Promise<void>;
  updateUser: (userData: User) => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const dispatch = useAppDispatch();
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Whoever ends the session (401 interceptor, expired token, logout button),
  // reset in-memory auth + Redux state.
  useEffect(
    () =>
      sessionEvents.onLogout(() => {
        setToken(null);
        setUser(null);
        dispatch(resetSession());
      }),
    [dispatch]
  );

  // On launch: restore the session only if the token is present and unexpired.
  useEffect(() => {
    (async () => {
      try {
        const storedToken = await getAuthToken();
        const storedUser = await getUser();

        if (storedToken && isTokenUsable(storedToken) && storedUser) {
          setToken(storedToken);
          setUser(storedUser);
          linkDeviceToUser();
          syncVoipToken();
        } else if (storedToken || storedUser) {
          // Stale or partial session → wipe it and go to login.
          await removeAuthToken();
        }
      } catch (err) {
        console.error("Failed to load auth state:", err);
      } finally {
        setIsLoading(false);
      }
    })();
  }, []);

  // Expo push token rotated → register it again (and re-link while signed in).
  useEffect(
    () =>
      onPushTokenRefresh(() => {
        registerDeviceAnonymously();
        if (token) {
          linkDeviceToUser();
          syncVoipToken();
        }
      }),
    [token]
  );

  const login = useCallback(async (newToken: string, userData?: User) => {
    await saveAuthToken(newToken);
    if (userData) await saveUser(userData);
    setToken(newToken);
    setUser(userData || null);
    // Sign-in claims the account for THIS phone: calls and notifications go
    // here only. Launches and token refreshes (above) never move them back.
    linkDeviceToUser({ claim: true });
    syncVoipToken({ claim: true });
  }, []);

  const logout = useCallback(async () => {
    await unlinkDevice();
    await removeAuthToken(); // clears storage, emits logout, navigates to login
  }, []);

  const updateUser = useCallback(async (userData: User) => {
    if (!userData) return;
    await saveUser(userData);
    setUser(userData);
  }, []);

  const value: AuthContextType = {
    token,
    user,
    isLoading,
    isAuthenticated: !!token && !!user,
    login,
    logout,
    updateUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

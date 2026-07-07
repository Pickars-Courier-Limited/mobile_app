import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import {
  getAuthToken,
  getUser,
  saveAuthToken,
  saveUser,
  removeAuthToken,
} from "@/api/authStorage"; // adjust path

type User = any; // Replace with your actual User type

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
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load auth state on mount
  useEffect(() => {
    const loadAuth = async () => {
      try {
        const storedToken = await getAuthToken();
        const storedUser = await getUser();

        setToken(storedToken);
        setUser(storedUser);
      } catch (err) {
        console.error("Failed to load auth state:", err);
      } finally {
        setIsLoading(false);
      }
    };

    loadAuth();
  }, []);

  const login = async (newToken: string, userData?: User) => {
    try {
      await saveAuthToken(newToken);
      if (userData) {
        await saveUser(userData);
      }

      setToken(newToken);
      setUser(userData || null);
    } catch (err) {
      console.error("Login failed:", err);
      throw err;
    }
  };

  const logout = async () => {
    await removeAuthToken(); // This already redirects in your current code
    setToken(null);
    setUser(null);
  };

  const updateUser = async (userData: User) => {
    if (!userData) return;
    await saveUser(userData);
    setUser(userData);
  };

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

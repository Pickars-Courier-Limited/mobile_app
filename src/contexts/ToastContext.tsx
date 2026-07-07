// ToastManager.tsx
import Toast from "@/components/toasts/Toast";
import React, {
  createContext,
  useContext,
  useState,
  ReactNode,
  useCallback,
} from "react";
import { StyleSheet, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
interface ToastData {
  id: number;
  message: string;
  type: "success" | "error";
  title?: string;
}

interface ToastContextProps {
  addToast: (
    message: string,
    type: "success" | "error",
    title?: string
  ) => void;
}

const ToastContext = createContext<ToastContextProps | undefined>(undefined);

export const useToast = () => {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within a ToastProvider");
  }
  return context;
};

export const ToastProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  const [toasts, setToasts] = useState<ToastData[]>([]);

  // Correctly remove toast from state after animation
  const removeToast = useCallback((id: number) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  const addToast = useCallback(
    (message: string, type: "success" | "error", title?: string) => {
      const id = Date.now();
      setToasts((prev) => [...prev, { id, message, type, title }]);

      // Auto-remove after 3 seconds (matches the Toast component animation)
      setTimeout(() => {
        removeToast(id);
      }, 3300);
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      {/* SafeAreaView ensures toasts don't get stuck under notches.
        No position: absolute needed here; it floats above content.
      */}
      <View style={styles.toastContainer} pointerEvents="box-none">
        {toasts.map((toast) => (
          <Toast
            key={toast.id}
            message={toast.message}
            type={toast.type}
            title={toast.title}
          />
        ))}
      </View>
    </ToastContext.Provider>
  );
};

const styles = StyleSheet.create({
  toastContainer: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    // pointerEvents="box-none" ensures the container itself
    // doesn't block touches to the app behind it.
  },
});

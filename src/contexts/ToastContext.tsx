import { themedSheet } from "@/theme/themedSheet";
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
      const id = Date.now() + Math.random();
      // One at a time: a new toast replaces the one showing.
      setToasts([{ id, message, type, title }]);
      setTimeout(() => removeToast(id), 6000); // safety net; the toast removes itself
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
            onHide={() => removeToast(toast.id)}
          />
        ))}
      </View>
    </ToastContext.Provider>
  );
};

const styles = themedSheet({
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

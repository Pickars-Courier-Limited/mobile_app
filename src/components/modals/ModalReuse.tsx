import React, { useEffect, useRef } from "react";
import {
  View,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Pressable,
  Dimensions,
  Animated,
  Platform,
} from "react-native";

import {
  SemiBoldText,
  RegularText,
  BoldText,
} from "../Texts/CustomTexts/BaseTexts";
import { AlertCircle } from "lucide-react-native";
import { useTheme } from "@/contexts/ThemeContext";
const { width, height } = Dimensions.get("window");

interface ModalComponentProps {
  visible: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  message?: string;
  cancelText?: string;
  confirmText?: string;
  confirmButtonColor?: string;
  children?: React.ReactNode;
  icon?: React.ReactNode;
  type?: "bottom" | "center"; // Choose your layout style
}

const ModalComponent: React.FC<ModalComponentProps> = ({
  visible,
  onClose,
  onConfirm,
  title = "Confirm Action",
  message = "Are you sure you want to proceed with this transaction?",
  cancelText = "Go Back",
  confirmText = "Confirm",
  confirmButtonColor = "#111827", // Neo-bank dark primary
  children,
  icon,
  type = "bottom",
}) => {
  const animatedValue = useRef(new Animated.Value(0)).current;
  const { theme, isDark } = useTheme();
  useEffect(() => {
    if (visible) {
      Animated.spring(animatedValue, {
        toValue: 1,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(animatedValue, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }
  }, [visible]);

  const backdropOpacity = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 1],
  });

  const contentTransform = animatedValue.interpolate({
    inputRange: [0, 1],
    outputRange: [type === "bottom" ? 300 : 50, 0],
  });

  return (
    <Modal
      transparent
      visible={visible}
      onRequestClose={onClose}
      animationType="none"
    >
      <View style={styles.mainContainer}>
        {/* Animated Backdrop */}
        <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]}>
          <Pressable style={styles.flexOne} onPress={onClose} />
        </Animated.View>

        <Animated.View
          style={[
            type === "bottom" ? styles.bottomSheet : styles.centerCard,
            {
              opacity: animatedValue,
              transform: [{ translateY: contentTransform }],
            },
          ]}
        >
          {type === "bottom" && <View style={styles.dragHandle} />}

          <View style={styles.content}>
            {/* Icon Badge - Squircles look more "Bank-like" than circles */}
            <View
              style={[
                styles.iconBadge,
                { backgroundColor: `${confirmButtonColor}10` },
              ]}
            >
              {icon || <AlertCircle size={28} color={confirmButtonColor} />}
            </View>

            <BoldText fontSize={22} color="#111827" style={styles.textAlign}>
              {title}
            </BoldText>

            <RegularText style={styles.messageText}>{message}</RegularText>

            {children && <View style={styles.childrenWrapper}>{children}</View>}

            <View style={styles.buttonStack}>
              <TouchableOpacity
                style={[
                  styles.confirmBtn,
                  { backgroundColor: confirmButtonColor },
                ]}
                onPress={onConfirm}
                activeOpacity={0.8}
              >
                <SemiBoldText color="#FFF" fontSize={16}>
                  {confirmText}
                </SemiBoldText>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.cancelBtn}
                onPress={onClose}
                activeOpacity={0.7}
              >
                <SemiBoldText color="#6B7280" fontSize={15}>
                  {cancelText}
                </SemiBoldText>
              </TouchableOpacity>
            </View>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    justifyContent: "flex-end", // Default for bottom sheet
  },
  flexOne: { flex: 1 },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.5)",
  },
  bottomSheet: {
    backgroundColor: "#FFF",
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingHorizontal: 24,
    paddingBottom: Platform.OS === "ios" ? 40 : 24,
    width: "100%",
  },
  centerCard: {
    backgroundColor: "#FFF",
    borderRadius: 32,
    padding: 24,
    width: width * 0.9,
    alignSelf: "center",
    marginBottom: height * 0.35, // Adjust vertical position
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 20 },
    shadowOpacity: 0.1,
    shadowRadius: 30,
    elevation: 10,
  },
  dragHandle: {
    width: 40,
    height: 5,
    backgroundColor: "#E5E7EB",
    borderRadius: 10,
    alignSelf: "center",
    marginTop: 12,
    marginBottom: 20,
  },
  content: {
    alignItems: "center",
    paddingTop: 10,
  },
  iconBadge: {
    width: 60,
    height: 60,
    borderRadius: 18,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
  },
  textAlign: { textAlign: "center" },
  messageText: {
    textAlign: "center",
    color: "#6B7280",
    fontSize: 15,
    lineHeight: 22,
    marginTop: 10,
    paddingHorizontal: 10,
  },
  childrenWrapper: {
    width: "100%",
    marginVertical: 20,
  },
  buttonStack: {
    width: "100%",
    marginTop: 25,
    gap: 8,
  },
  confirmBtn: {
    height: 58,
    borderRadius: 64,
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
  },
  cancelBtn: {
    height: 50,
    justifyContent: "center",
    alignItems: "center",
    width: "100%",
    borderRadius: 64,
  },
});

export default ModalComponent;

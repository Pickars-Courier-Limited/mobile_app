import React, { useState, useEffect, useRef } from "react";
import {
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Image,
  StyleSheet,
  Alert,
  TextInput,
} from "react-native";

import { useDispatch } from "react-redux";
import { useRoute, useRouter } from "expo-router";
import { AppText } from "@/components/texts/AppText";
import { AppTextInput } from "@/components/inputs/AppTextInput";
import { Send, Lock, Check, Clock, AlertTriangle } from "lucide-react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { useSocket } from "@/contexts/SocketContext";
import { AppDispatch } from "@/api/store";
import {
  fetchDriverCustomerMessages,
  getUserProfileIncoming,
} from "@/api/Messages/Messages";

const DEFAULT_RIDER_IMAGE = require("../../../assets/images/rider.png");

// Simple UUID generator (No crypto dependency)
const generateUUID = () => {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
};

interface Message {
  uuid: string;
  user: string;
  message: string;
  timestamp: string;
  status?: "pending" | "delivered";
}

const Messages: React.FC = () => {
  const { theme, isDark } = useTheme();
  const { socket } = useSocket();

  const inputRef = useRef<any>(null);
  const [message, setMessage] = useState<string>("");
  const [messageList, setMessageList] = useState<Message[]>([]);
  const [hasJoined, setHasJoined] = useState<boolean>(false);
  const scrollViewRef = useRef<ScrollView>(null);
  const dispatch = useDispatch<AppDispatch>();
  const [messagesFetched, setMessagesFetched] = useState<Message[]>([]);
  const [myData, setMyData] = useState<any>(null);
  const [rideEnded, setRideEnded] = useState(false);

  const route = useRoute();
  const router = useRouter();

  const {
    rideId,
    riderId,
    plateNumber,
    driverName,
    imageUrl,
    phoneNumber,
    ride, // Full ride object
  } = route.params || {};

  const groupId = rideId || riderId;

  // Check if ride has ended
  useEffect(() => {
    if (ride?.endRide?.isEnded) {
      setRideEnded(true);
    }
  }, [ride]);

  // Fetch user profile
  useEffect(() => {
    dispatch(getUserProfileIncoming())
      .then((res: any) => {
        if (res?.payload) setMyData(res.payload);
      })
      .catch((err) => console.error("Error fetching profile:", err));
  }, [dispatch]);

  // Fetch previous messages
  useEffect(() => {
    if (!groupId) return;
    dispatch(fetchDriverCustomerMessages(groupId))
      .then((response) => {
        if (response.payload === "No messages found for this groupId.") {
          setMessagesFetched([]);
        } else if (response.payload?.status === 200) {
          setMessagesFetched(response.payload?.messages || []);
        } else {
          setMessagesFetched([]);
        }
      })
      .catch((error) => console.log("Error fetching messages:", error));
  }, [dispatch, groupId]);

  // Join socket room
  useEffect(() => {
    if (socket && groupId) {
      socket.emit("join_group_ride_message", groupId);
      setHasJoined(true);
    }
  }, [socket, groupId]);

  // Receive messages
  useEffect(() => {
    if (!socket) return;

    const handleReceiveMessage = (data: Message) => {
      setMessageList((prev) => {
        const filtered = prev.filter(
          (msg) => !(msg.uuid === data.uuid && msg.status === "pending")
        );
        return [...filtered, data];
      });
    };

    socket.on("receive_message_ride_message", handleReceiveMessage);
    return () =>
      socket.off("receive_message_ride_message", handleReceiveMessage);
  }, [socket]);

  // Auto-scroll
  useEffect(() => {
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, [messageList, messagesFetched]);

  const sendMessage = () => {
    if (!socket || !message.trim() || !groupId) return;

    if (rideEnded) {
      Alert.alert("Ride Ended", "You can no longer send messages.");
      return;
    }

    const newMessage: Message = {
      groupId,
      message: message.trim(),
      sender: "customer",
      uuid: generateUUID(), // ← Fixed here
      timestamp: new Date().toISOString(),
      status: "pending",
      user: myData?.user?._id,
    };

    socket.emit("send_message_ride_message", newMessage);
    setMessageList((prev) => [...prev, newMessage]);
    setMessage("");
    inputRef.current?.focus();
  };

  const formatDate = (date: any) => {
    const validDate = new Date(date);
    if (isNaN(validDate.getTime())) return "Invalid date";
    return validDate.toLocaleString("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  };

  const allMessages = [
    ...(Array.isArray(messagesFetched) ? messagesFetched : []),
    ...(Array.isArray(messageList) ? messageList : []),
  ];

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "padding"}
    >
      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.background,
            borderBottomColor: isDark ? "#333" : "#eee",
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <AppText size={24} weight="medium">
            ←
          </AppText>
        </TouchableOpacity>

        <Image
          source={imageUrl ? { uri: imageUrl } : DEFAULT_RIDER_IMAGE}
          style={styles.avatar}
        />

        <View style={styles.headerInfo}>
          <AppText weight="semibold" size={17} color={theme.text}>
            {driverName || "Rider"}
          </AppText>
          {plateNumber && (
            <AppText size={13} color={theme.gray}>
              {plateNumber}
            </AppText>
          )}
        </View>

        {rideEnded && (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <AlertTriangle size={16} color="#FF3B30" />
            <AppText size={13} color="#FF3B30">
              Ended
            </AppText>
          </View>
        )}
      </View>

      {hasJoined && (
        <View
          style={[
            styles.chatContainer,
            { backgroundColor: theme.newBg || "#f4f4f4" },
          ]}
        >
          <ScrollView
            style={styles.chatBox}
            ref={scrollViewRef}
            showsVerticalScrollIndicator={false}
          >
            <View
              style={[styles.lockContainer, { backgroundColor: "#ff000012" }]}
            >
              <Lock size={18} color={theme.primary} />
              <AppText size={12} color={theme.primary} style={styles.lockText}>
                All messages are securely encrypted. Messages are cleared at the
                end of the ride.
              </AppText>
            </View>

            {allMessages.map((item) => {
              const isMyMessage = item.user === myData?.user?._id;
              return (
                <View key={item.uuid} style={styles.messageWrapper}>
                  <View
                    style={[
                      styles.messageBubble,
                      isMyMessage ? styles.myBubble : styles.otherBubble,
                      {
                        backgroundColor: isMyMessage
                          ? theme.background
                          : theme.primary,
                      },
                    ]}
                  >
                    <AppText
                      style={[
                        styles.messageText,
                        { color: isMyMessage ? theme.text : "#fff" },
                      ]}
                    >
                      {item.message}
                    </AppText>
                  </View>

                  <View
                    style={[
                      styles.timestampRow,
                      isMyMessage ? styles.alignRight : styles.alignLeft,
                    ]}
                  >
                    <AppText
                      size={10}
                      color={isMyMessage ? theme.gray : theme.primary}
                    >
                      {formatDate(item.timestamp)}
                    </AppText>

                    {item.status === "pending" ? (
                      <Clock
                        size={14}
                        color={isMyMessage ? theme.gray : theme.primary}
                      />
                    ) : (
                      <Check
                        size={14}
                        color={isMyMessage ? theme.gray : theme.primary}
                      />
                    )}
                  </View>
                </View>
              );
            })}
          </ScrollView>

          {/* Input Area */}
          <View
            style={[
              styles.inputArea,
              {
                backgroundColor: theme.background,
                borderTopColor: isDark ? "#333" : "#eee",
                width: "100%",
              },
            ]}
          >
            <TextInput
              ref={inputRef}
              value={message}
              onChangeText={setMessage}
              placeholder="Type a message..."
              style={styles.input}
              onSubmitEditing={sendMessage}
              fontFamily="Lufga-Regular"
            />

            <TouchableOpacity
              style={[styles.sendButton, { backgroundColor: theme.primary }]}
              onPress={sendMessage}
              disabled={!message.trim()}
            >
              <Send size={22} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    paddingTop: Platform.OS === "ios" ? 50 : 16,
    borderBottomWidth: 1,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  backButton: { marginRight: 12, padding: 4 },
  avatar: { width: 45, height: 45, borderRadius: 14, marginRight: 12 }, // Squared-circle look
  headerInfo: { flex: 1 },
  chatContainer: { flex: 1 },
  chatBox: { flex: 1, paddingHorizontal: 16 },
  lockContainer: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    borderRadius: 16,
    marginVertical: 16,
    alignItems: "center",
  },
  lockText: { flex: 1, lineHeight: 18, opacity: 0.7 },
  messageWrapper: { marginBottom: 20 },
  messageBubble: {
    maxWidth: "80%",
    padding: 14,
  },
  // Unique shape: Sharp corners on outer edges, rounded on inner
  myBubble: {
    alignSelf: "flex-end",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 4,
  },
  otherBubble: {
    alignSelf: "flex-start",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    borderBottomLeftRadius: 4,
  },
  messageText: { fontSize: 15, lineHeight: 22 },
  timestampRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 6,
  },
  alignRight: { alignSelf: "flex-end" },
  alignLeft: { alignSelf: "flex-start" },
  inputArea: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    paddingBottom: Platform.OS === "ios" ? 30 : 16,
    backgroundColor: "transparent", // Looks better with floating input
    width: "100%",
  },
  input: {
    flex: 1,
    marginRight: 12,
    borderRadius: 25,
    padding: 20,
    backgroundColor: "#f8f8f8", // Constant light grey for input contrast
  },
  sendButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 5,
  },
  endedContainer: {
    flex: 1,
    padding: 20,
    borderRadius: 12,
    backgroundColor: "rgba(255, 59, 48, 0.1)",
    alignItems: "center",
  },
});

export default Messages;

import { getRideById } from "@/store/slices/rides/rides.thunks";
import { PostRideActions } from "@/components/rides/PostRideActions";
import {
  openExternal,
  safeId,
  safeText,
  safeHttpsUrl,
  safePhone,
} from "@/services/security/safeParams";
import {
  GlassBackButton,
  GlassIconButton,
} from "@/components/ui/GlassBackButton";
import { useCall } from "@/contexts/CallContext";
import { useInAppCallsEnabled } from "@/services/calls/inAppCallSettings";
import { showAlert } from "@/components/modals/AppAlert";
import React, { useState, useEffect, useRef } from "react";
import {
  View,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  TouchableOpacity,
  Image,
  StyleSheet,
  TextInput,
  StatusBar,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { pickImage, type PickedImage } from "@/services/media/pickImage";
import { uploadChatImage } from "@/services/api/chatUpload.api";
import { ChatImageBubble } from "@/components/chat/ChatImageBubble";
import { ImageViewer } from "@/components/chat/ImageViewer";

import { useAppDispatch } from "@/store/hooks";
import { useFocusEffect, useLocalSearchParams, useRoute } from "expo-router";
import { notificationState } from "@/services/notifications/notificationState";
import { dismissChatNotifications } from "@/services/notifications/dismiss";
import { AppText } from "@/components/texts/AppText";
import { Send, Lock, Check, Clock, AlertTriangle } from "lucide-react-native";
import { useTheme } from "@/contexts/ThemeContext";
import { useSocket } from "@/contexts/SocketContext";
import { useTypingIndicator } from "@/hooks/chat/useTypingIndicator";
import {
  fetchDriverCustomerMessages,
  getUserProfileIncoming,
} from "@/store/slices/messages";

const DEFAULT_RIDER_IMAGE = require("../../../assets/images/rider.png");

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
  status?: "pending" | "delivered" | "failed";
  sender?: string;
  groupId?: string;
  type?: "text" | "image";
  imageUrl?: string;
  localUri?: string;
}

const Messages: React.FC = () => {
  const { theme, isDark } = useTheme();
  const { socket } = useSocket();

  const mutedColor =
    theme.muted ?? theme.gray ?? (isDark ? "#8E8E93" : "#666666");
  const borderColor = theme.border ?? (isDark ? "#262626" : "#E5E5E5");
  const surfaceColor = theme.surface ?? (isDark ? "#1C1C1E" : "#F4F4F4");
  const onPrimaryColor = theme.onPrimary ?? "#FFFFFF";
  const dangerColor = "#FF3B30";

  const inputRef = useRef<any>(null);
  const [message, setMessage] = useState<string>("");
  const [messageList, setMessageList] = useState<Message[]>([]);
  const [hasJoined, setHasJoined] = useState<boolean>(false);
  const scrollViewRef = useRef<ScrollView>(null);
  const dispatch = useAppDispatch();
  const [messagesFetched, setMessagesFetched] = useState<Message[]>([]);
  const [viewerUri, setViewerUri] = useState<string | null>(null);
  const { highlight } = useLocalSearchParams<{ highlight?: string }>();
  const messageY = useRef<Record<string, number>>({});
  const [flashUuid, setFlashUuid] = useState<string | null>(null);
  const pendingHighlight = useRef<string | null>(null);
  const failedImages = useRef<Record<string, PickedImage>>({});
  const [myData, setMyData] = useState<any>(null);
  const [rideEnded, setRideEnded] = useState(false);
  const [rideCancelled, setRideCancelled] = useState(false);

  const route = useRoute();

  const rawParams: any = route.params || {};
  const rideId = safeId(rawParams.rideId) ?? undefined;
  const riderId = safeId(rawParams.riderId) ?? undefined;
  const plateNumber = safeText(rawParams.plateNumber, 20) ?? undefined;
  const driverName = safeText(rawParams.driverName, 60) ?? undefined;
  const imageUrl = safeHttpsUrl(rawParams.imageUrl) ?? undefined;
  const phoneNumber = safePhone(rawParams.phoneNumber) ?? undefined;
  const ride =
    rawParams.ride && typeof rawParams.ride === "object"
      ? rawParams.ride
      : undefined;

  const groupId = rideId || riderId;

  const { startCall, canStartCall } = useCall();
  const inAppCallsEnabled = useInAppCallsEnabled();
  const callFromChat = () => {
    if (rideId && inAppCallsEnabled && canStartCall) {
      startCall({
        rideId: String(rideId),
        peerName: driverName ? String(driverName) : "Your rider",
        peerAvatar: imageUrl ? String(imageUrl) : null,
        peerPhone: phoneNumber ?? null,
      });
      return;
    }
    if (phoneNumber) {
      openExternal(`tel:${phoneNumber}`)
        .then((ok) => {
          if (!ok) throw new Error("invalid phone");
        })
        .catch(() => showAlert("Couldn't start the call", "Please try again."));
      return;
    }
    showAlert(
      "Calling unavailable",
      "In-app calling isn't available right now and we don't have the rider's phone number.",
    );
  };

  const { peerTyping, onTextChange, onSent } = useTypingIndicator(
    socket,
    groupId ? String(groupId) : null,
    "customer",
  );

  useEffect(() => {
    if (ride?.endRide?.isEnded) setRideEnded(true);
    if (ride?.cancelRide?.isCancelled) {
      setRideEnded(true);
      setRideCancelled(true);
    }
  }, [ride]);

  useEffect(() => {
    if (!rideId) return;
    dispatch(getRideById(String(rideId)) as any)
      .unwrap()
      .then((r: any) => {
        const doc = r?.ride ?? r;
        if (doc?.cancelRide?.isCancelled) {
          setRideCancelled(true);
          setRideEnded(true);
        } else if (doc?.endRide?.isEnded) {
          setRideEnded(true);
        }
      })
      .catch(() => undefined);
  }, [dispatch, rideId]);

  useEffect(() => {
    if (!socket) return;
    const onDenied = (e: { event?: string; code?: string }) => {
      if (e?.code === "RIDE_INACTIVE") setRideEnded(true);
    };
    socket.on("security_error", onDenied);
    return () => {
      socket.off("security_error", onDenied);
    };
  }, [socket]);

  useEffect(() => {
    dispatch(getUserProfileIncoming())
      .then((res: any) => {
        if (res?.payload) setMyData(res.payload);
      })
      .catch((err) => console.error("Error fetching profile:", err));
  }, [dispatch]);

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

  useEffect(() => {
    if (socket && groupId) {
      socket.emit("join_group_ride_message", groupId);
      setHasJoined(true);
    }
  }, [socket, groupId]);

  useEffect(() => {
    if (!socket) return;

    const handleReceiveMessage = (data: Message) => {
      setMessageList((prev) => {
        const filtered = prev.filter(
          (msg) => !(msg.uuid === data.uuid && msg.status === "pending"),
        );
        return [...filtered, data];
      });
    };

    socket.on("receive_message_ride_message", handleReceiveMessage);
    return () => {
      socket.off("receive_message_ride_message", handleReceiveMessage);
    };
  }, [socket]);

  useFocusEffect(
    React.useCallback(() => {
      if (!groupId) return;
      notificationState.setActiveChat(String(groupId));
      dismissChatNotifications(String(groupId));
      return () => notificationState.setActiveChat(null);
    }, [groupId]),
  );

  useEffect(() => {
    if (highlight) pendingHighlight.current = String(highlight);
  }, [highlight]);

  const tryHighlight = () => {
    const uuid = pendingHighlight.current;
    if (!uuid) return false;
    const y = messageY.current[uuid];
    if (y === undefined) return false;
    pendingHighlight.current = null;
    (scrollViewRef.current as any)?.scrollTo({
      y: Math.max(0, y - 120),
      animated: true,
    });
    setFlashUuid(uuid);
    setTimeout(() => setFlashUuid((cur) => (cur === uuid ? null : cur)), 2600);
    return true;
  };

  useEffect(() => {
    if (pendingHighlight.current) {
      if (!tryHighlight()) return;
      return;
    }
    scrollViewRef.current?.scrollToEnd({ animated: true });
  }, [messageList, messagesFetched]);

  const sendMessage = () => {
    if (!socket || !message.trim() || !groupId) return;

    if (rideEnded) {
      showAlert("Ride Ended", "You can no longer send messages.");
      return;
    }

    const newMessage: Message = {
      groupId,
      message: message.trim(),
      sender: "customer",
      uuid: generateUUID(),
      timestamp: new Date().toISOString(),
      status: "pending",
      user: myData?.user?._id,
    };

    socket.emit("send_message_ride_message", newMessage);
    setMessageList((prev) => [...prev, newMessage]);
    setMessage("");
    onSent();
    inputRef.current?.focus();
  };

  const sendImage = async (image: PickedImage, uuid = generateUUID()) => {
    if (!socket || !groupId) return;
    const pending: Message = {
      groupId,
      uuid,
      type: "image",
      message: "",
      sender: "customer",
      user: myData?.user?._id,
      timestamp: new Date().toISOString(),
      status: "pending",
      localUri: image.uri,
    };
    setMessageList((prev) => [...prev.filter((m) => m.uuid !== uuid), pending]);

    try {
      const uploadedUrl = await uploadChatImage(String(groupId), image);
      delete failedImages.current[uuid];
      const { localUri, ...outgoing } = pending;
      socket.emit("send_message_ride_message", {
        ...outgoing,
        imageUrl: uploadedUrl,
      });
      setMessageList((prev) =>
        prev.map((m) =>
          m.uuid === uuid ? { ...m, imageUrl: uploadedUrl } : m,
        ),
      );
    } catch (err: any) {
      failedImages.current[uuid] = image;
      setMessageList((prev) =>
        prev.map((m) => (m.uuid === uuid ? { ...m, status: "failed" } : m)),
      );
      showAlert(
        "Photo not sent",
        err?.message || "Check your connection and tap the photo to retry.",
      );
    }
  };

  const handleAttach = async () => {
    if (rideEnded) {
      showAlert("Ride Ended", "You can no longer send messages.");
      return;
    }
    const image = await pickImage();
    if (image) sendImage(image);
  };

  const retryImage = (uuid: string) => {
    const image = failedImages.current[uuid];
    if (image) sendImage(image, uuid);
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
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <StatusBar barStyle={isDark ? "light-content" : "dark-content"} />

      {/* Header */}
      <View
        style={[
          styles.header,
          {
            backgroundColor: theme.background,
            borderBottomColor: borderColor,
          },
        ]}
      >
        <GlassBackButton style={styles.backButton} size={40} />

        <Image
          source={imageUrl ? { uri: imageUrl } : DEFAULT_RIDER_IMAGE}
          style={[styles.avatar, { backgroundColor: surfaceColor }]}
        />

        <View style={styles.headerInfo}>
          <AppText
            weight="semibold"
            size={17}
            color={theme.text}
            numberOfLines={1}
          >
            {driverName || "Rider"}
          </AppText>
          {peerTyping ? (
            <AppText size={13} weight="medium" color={theme.primary}>
              Typing...
            </AppText>
          ) : (
            plateNumber && (
              <AppText size={13} color={mutedColor}>
                {plateNumber}
              </AppText>
            )
          )}
        </View>

        {!rideEnded && (
          <GlassIconButton
            icon="call"
            label={`Call ${driverName || "rider"}`}
            color={theme.primary}
            size={42}
            onPress={callFromChat}
          />
        )}

        {rideEnded && (
          <View style={styles.endedBadge}>
            <AlertTriangle size={15} color={dangerColor} />
            <AppText size={13} weight="medium" color={dangerColor}>
              Ended
            </AppText>
          </View>
        )}
      </View>

      {hasJoined && (
        <View
          style={[styles.chatContainer, { backgroundColor: theme.background }]}
        >
          <ScrollView
            style={styles.chatBox}
            ref={scrollViewRef}
            showsVerticalScrollIndicator={false}
          >
            <View
              style={[
                styles.lockContainer,
                {
                  backgroundColor: isDark
                    ? "rgba(255, 59, 48, 0.16)"
                    : "rgba(255, 0, 0, 0.08)",
                },
              ]}
            >
              <Lock size={18} color={theme.primary} />
              <AppText size={12} color={theme.primary} style={styles.lockText}>
                All messages are securely encrypted. Messages are cleared at the
                end of the ride.
              </AppText>
            </View>

            {allMessages.map((item) => {
              const isMyMessage = item.user === myData?.user?._id;
              const imageUri =
                item.type === "image"
                  ? item.localUri || item.imageUrl
                  : undefined;

              return (
                <View
                  key={item.uuid}
                  style={[
                    styles.messageWrapper,
                    flashUuid === item.uuid && {
                      backgroundColor: isDark
                        ? "rgba(255, 59, 48, 0.18)"
                        : "rgba(255, 0, 0, 0.08)",
                      borderRadius: 16,
                      marginHorizontal: -8,
                      paddingHorizontal: 8,
                      paddingVertical: 6,
                    },
                  ]}
                  onLayout={(e) => {
                    messageY.current[item.uuid] = e.nativeEvent.layout.y;
                    if (pendingHighlight.current === item.uuid) tryHighlight();
                  }}
                >
                  {imageUri ? (
                    <View
                      style={isMyMessage ? styles.alignRight : styles.alignLeft}
                    >
                      <ChatImageBubble
                        uri={imageUri}
                        uploading={item.status === "pending" && !item.imageUrl}
                        failed={item.status === "failed"}
                        onPress={() =>
                          setViewerUri(item.imageUrl || item.localUri || null)
                        }
                        onRetry={() => retryImage(item.uuid)}
                      />
                    </View>
                  ) : (
                    <View
                      style={[
                        styles.messageBubble,
                        isMyMessage ? styles.myBubble : styles.otherBubble,
                        isMyMessage
                          ? {
                              backgroundColor: surfaceColor,
                              borderColor,
                              borderWidth: StyleSheet.hairlineWidth,
                            }
                          : {
                              backgroundColor: theme.primary,
                            },
                      ]}
                    >
                      <AppText
                        style={[
                          styles.messageText,
                          {
                            color: isMyMessage ? theme.text : onPrimaryColor,
                          },
                        ]}
                      >
                        {item.message}
                      </AppText>
                    </View>
                  )}

                  <View
                    style={[
                      styles.timestampRow,
                      isMyMessage ? styles.alignRight : styles.alignLeft,
                    ]}
                  >
                    <AppText
                      size={10}
                      color={isMyMessage ? mutedColor : theme.primary}
                    >
                      {formatDate(item.timestamp)}
                    </AppText>

                    {item.status === "failed" ? (
                      <AlertTriangle size={14} color={dangerColor} />
                    ) : item.status === "pending" ? (
                      <Clock
                        size={14}
                        color={isMyMessage ? mutedColor : theme.primary}
                      />
                    ) : (
                      <Check
                        size={14}
                        color={isMyMessage ? mutedColor : theme.primary}
                      />
                    )}
                  </View>
                </View>
              );
            })}
          </ScrollView>

          {rideEnded ? (
            <View
              style={[
                styles.postRideFooter,
                {
                  borderTopColor: borderColor,
                  backgroundColor: theme.background,
                },
              ]}
            >
              <PostRideActions
                rideId={String(rideId)}
                completed={!rideCancelled}
                peerName={driverName ?? undefined}
              />
            </View>
          ) : (
            <View
              style={[
                styles.inputArea,
                {
                  backgroundColor: theme.background,
                  borderTopColor: borderColor,
                },
              ]}
            >
              <TouchableOpacity
                onPress={handleAttach}
                style={styles.attachButton}
                accessibilityLabel="Send a photo"
                hitSlop={8}
              >
                <Ionicons name="camera-outline" size={24} color={theme.text} />
              </TouchableOpacity>

              <TextInput
                ref={inputRef}
                value={message}
                onChangeText={(text) => {
                  setMessage(text);
                  onTextChange(text);
                }}
                placeholder="Type a message..."
                placeholderTextColor={theme.inputPlaceholder ?? mutedColor}
                keyboardAppearance={isDark ? "dark" : "light"}
                style={[
                  styles.input,
                  {
                    fontFamily: "Lufga-Regular",
                    letterSpacing: 0,
                    backgroundColor: surfaceColor,
                    color: theme.text,
                    borderColor: isDark ? theme.inputBorder : borderColor,
                  },
                ]}
                onSubmitEditing={sendMessage}
              />

              <TouchableOpacity
                style={[
                  styles.sendButton,
                  {
                    backgroundColor: theme.primary,
                    opacity: message.trim() ? 1 : 0.45,
                  },
                ]}
                onPress={sendMessage}
                disabled={!message.trim()}
              >
                <Send size={20} color={onPrimaryColor} />
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}
      <ImageViewer uri={viewerUri} onClose={() => setViewerUri(null)} />
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    paddingTop: Platform.OS === "ios" ? 54 : (StatusBar.currentHeight ?? 24) + 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  backButton: { marginRight: 12, padding: 4 },
  attachButton: { marginRight: 10, padding: 6 },
  avatar: { width: 44, height: 44, borderRadius: 14, marginRight: 12 },
  headerInfo: { flex: 1 },
  endedBadge: { flexDirection: "row", alignItems: "center", gap: 4 },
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
  lockText: { flex: 1, lineHeight: 18 },
  messageWrapper: { marginBottom: 20 },
  messageBubble: {
    maxWidth: "80%",
    padding: 14,
  },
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
  postRideFooter: {
    padding: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  inputArea: {
    flexDirection: "row",
    alignItems: "center",
    padding: 14,
    paddingBottom: Platform.OS === "ios" ? 30 : 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    width: "100%",
  },
  input: {
    flex: 1,
    marginRight: 12,
    borderRadius: 24,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderWidth: StyleSheet.hairlineWidth,
    fontSize: 15,
  },
  sendButton: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
  },
});

export default Messages;

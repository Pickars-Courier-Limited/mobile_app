import React from "react";
import { View } from "react-native";
import { AppText } from "../texts/AppText";
import { useTheme } from "@/contexts/ThemeContext";

type StatusMessageProps = {
  isPairing: boolean;
  isAcceptRide: boolean;
  isStartRide: boolean;
  isEndRide: boolean;
  status?: boolean;
  isTimeFinished?: boolean;
};

const StatusMessage = ({
  isPairing,
  isAcceptRide,
  isStartRide,
  isEndRide,
  status,
  isTimeFinished,
}: StatusMessageProps) => {
  const getTitle = () => {
    if (isTimeFinished) {
      return "No Rider Available Right Now";
    }
    if (status && !isAcceptRide) {
      return "Loading";
    }
    if (!isAcceptRide) {
      return "Pairing with a Rider";
    }
    if (isAcceptRide && !isStartRide && !isEndRide) {
      return "Rider Found, Arriving shortly";
    }
    if (isAcceptRide && isStartRide && !isEndRide) {
      return "Ride in Progress";
    }
    if (isAcceptRide && isStartRide && isEndRide) {
      return "Ride Completed";
    }
    return "";
  };

  const getDescription = () => {
    if (isTimeFinished) {
      return "We couldn’t find a Rider in your area. You can book manually via WhatsApp below.";
    }
    if (status && !isAcceptRide) {
      return "Fetching your ride details...";
    }
    if (!isAcceptRide) {
      return "Waiting for a nearby Rider to accept your request.";
    }
    if (isAcceptRide && !isStartRide && !isEndRide) {
      return "Your Rider is on the way to the pickup location.";
    }
    if (isAcceptRide && isStartRide && !isEndRide) {
      return "Your package is currently in transit.";
    }
    if (isAcceptRide && isStartRide && isEndRide) {
      return "Your delivery has been successfully completed.";
    }
    return "";
  };
  const { theme } = useTheme();
  return (
    <View style={{ alignItems: "center", paddingHorizontal: 24 }}>
      <AppText
        weight="medium"
        style={{
          marginTop: 12,
          fontSize: 18,
          textAlign: "center",
          color: isTimeFinished ? theme.primaryColor : theme.headerColor,
        }}
      >
        {getTitle()}
      </AppText>
      <AppText
        style={{
          textAlign: "center",
          marginTop: 4,
          lineHeight: 18,
        }}
        fontSize={14}
        color={"#666"}
      >
        {getDescription()}
      </AppText>
    </View>
  );
};

export default StatusMessage;

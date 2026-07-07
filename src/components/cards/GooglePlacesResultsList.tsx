import React from "react";
import { Pressable, View, Platform } from "react-native";
import { MapPin, X } from "lucide-react-native";
import { AppText } from "@/components/texts/AppText";
import { useTheme } from "@/contexts/ThemeContext"; // ← Adjust path if needed

const GooglePlaceResultItem = ({
  title,
  subtitle = "Suggested location",
  onPress,
  onRemove,
}) => {
  const { theme } = useTheme();

  return (
    <Pressable
      style={({ pressed }) => ({
        // backgroundColor: theme.background,

        marginVertical: 16,
        borderRadius: 16,
      })}
      onPress={onPress}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          // padding: 16,
        }}
      >
        {/* Left Icon */}
        {/* <View
          style={{
            width: 32,
            height: 32,
            backgroundColor: theme.primary,
            borderRadius: 12,
            justifyContent: "center",
            alignItems: "center",
            marginRight: 14,
          }}
        >
          <MapPin size={14} color={"#fff"} strokeWidth={2.5} />
        </View> */}

        {/* Text Content */}
        <View style={{ flex: 1 }}>
          <AppText
            style={{
              fontSize: 14, // Reduced
              fontWeight: "600",
              color: theme.text,
              fontFamily:
                Platform.OS === "android" ? "LufgaRegular" : "Lufga-Regular",
            }}
            numberOfLines={2}
          >
            {title}
          </AppText>
          <AppText
            style={{
              fontSize: 13, // Reduced
              color: theme.gray,
              marginTop: 3,
              fontFamily:
                Platform.OS === "android" ? "LufgaRegular" : "Lufga-Regular",
            }}
            numberOfLines={1}
          >
            {subtitle}
          </AppText>
        </View>
      </View>
    </Pressable>
  );
};

export default GooglePlaceResultItem;

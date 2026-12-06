// PushKit (VoIP) is iOS-only. react-native-callkeep is linked on both
// platforms (iOS CallKit, Android self-managed ConnectionService).
module.exports = {
  dependencies: {
    "react-native-voip-push-notification": { platforms: { android: null } },
  },
};

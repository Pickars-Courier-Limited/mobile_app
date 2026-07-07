if (typeof window !== "undefined") {
  const ReactNative = require("react-native");
  if (!ReactNative.codegenNativeComponent) {
    ReactNative.codegenNativeComponent = (name, config) => {
      const { View } = require("react-native");
      return View;
    };
  }
}

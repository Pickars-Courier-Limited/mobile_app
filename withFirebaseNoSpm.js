const { withPodfile } = require("@expo/config-plugins");

module.exports = function withFirebaseNoSpm(config) {
  return withPodfile(config, (config) => {
    let podfileContent = config.modResults.contents;

    // Inject $RNFirebaseDisableSPM = true right at the top of the Podfile
    if (!podfileContent.includes("$RNFirebaseDisableSPM = true")) {
      config.modResults.contents = `$RNFirebaseDisableSPM = true\n${podfileContent}`;
    }

    return config;
  });
};

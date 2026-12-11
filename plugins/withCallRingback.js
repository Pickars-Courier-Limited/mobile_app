/**
 * Packs the outgoing-call ringback tone into the native apps, where
 * react-native-incall-manager looks for it when started with
 * `ringback: "_BUNDLE_"`:
 *   iOS      main bundle      incallmanager_ringback.mp3
 *   Android  res/raw          incallmanager_ringback.mp3
 * Source: assets/sounds/incallmanager_ringback.mp3
 */
const fs = require("fs");
const path = require("path");
const { withDangerousMod, withXcodeProject, IOSConfig } = require("@expo/config-plugins");

const FILE = "incallmanager_ringback.mp3";
const SOURCE = path.join("assets", "sounds", FILE);

const withAndroidRingback = (config) =>
  withDangerousMod(config, [
    "android",
    (c) => {
      const from = path.join(c.modRequest.projectRoot, SOURCE);
      if (!fs.existsSync(from)) return c;
      const rawDir = path.join(c.modRequest.platformProjectRoot, "app", "src", "main", "res", "raw");
      fs.mkdirSync(rawDir, { recursive: true });
      fs.copyFileSync(from, path.join(rawDir, FILE));
      return c;
    },
  ]);

const withIosRingback = (config) =>
  withXcodeProject(config, (c) => {
    const from = path.join(c.modRequest.projectRoot, SOURCE);
    if (!fs.existsSync(from)) return c;
    const projectName = IOSConfig.XcodeUtils.getProjectName(c.modRequest.projectRoot);
    const destDir = path.join(c.modRequest.platformProjectRoot, projectName);
    fs.copyFileSync(from, path.join(destDir, FILE));
    const project = c.modResults;
    if (!project.hasFile(`${projectName}/${FILE}`)) {
      IOSConfig.XcodeUtils.addResourceFileToGroup({
        filepath: `${projectName}/${FILE}`,
        groupName: projectName,
        project,
        isBuildFile: true,
      });
    }
    return c;
  });

module.exports = (config) => withIosRingback(withAndroidRingback(config));

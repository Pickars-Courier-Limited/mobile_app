/**
 * Expo config plugin: iOS Live Activities (Lock Screen + Dynamic Island) for
 * the package-delivery flow.
 *
 * The app uses CNG (there is no checked-in ios/ folder), so the widget
 * extension cannot live in a .xcodeproj in the repo — it has to be created on
 * every prebuild. This plugin does exactly that:
 *
 *   1. Info.plist (app)      NSSupportsLiveActivities + frequent updates
 *   2. targets/PickarsLiveActivity/*.swift  →  ios/PickarsLiveActivity/
 *      plus the shared attributes file from the native module, so the app and
 *      the widget compile the SAME ActivityAttributes
 *   3. a new "PickarsLiveActivity" app-extension target, embedded in the app
 *      with "Embed Foundation Extensions" (copy-files, destination plugins)
 *   4. an App Group on both targets, so a future widget read of app data works
 *
 * Re-running prebuild is safe: every step checks whether it already happened.
 *
 * Ordering note: this plugin must run AFTER withPickarsCallKit in app.json's
 * plugin list only if both touch the Xcode project — they add different
 * things (source file vs. target), so either order works, but keeping Live
 * Activities last means its target lookups see a fully built app target.
 */
const fs = require("fs");
const path = require("path");
const {
  withInfoPlist,
  withDangerousMod,
  withXcodeProject,
  withEntitlementsPlist,
  IOSConfig,
} = require("expo/config-plugins");

const TARGET_NAME = "PickarsLiveActivity";
/** Deployment target of the extension. Live Activities need 16.1; the app is already 16.4. */
const DEPLOYMENT_TARGET = "16.4";
/** Where the hand-written widget sources live in the repo. */
const SOURCE_DIR = path.join("targets", TARGET_NAME);
const ASSET_CATALOG = "Assets.xcassets";
/** Lufga, bundled into the widget (a widget can't read the app's fonts). */
const WIDGET_FONTS = ["LufgaRegular.ttf", "LufgaMedium.ttf", "LufgaSemiBold.ttf", "LufgaBold.ttf"];
/** The attributes file shared with the app target (single source of truth). */
const SHARED_ATTRIBUTES = path.join(
  "modules",
  "pickars-live-activity",
  "ios",
  "PickarsDeliveryAttributes.swift"
);

const appGroupFor = (bundleId) => `group.${bundleId}.activities`;

// ---------------------------------------------------------------------------
// 1. App Info.plist
// ---------------------------------------------------------------------------
const withLiveActivityInfoPlist = (config) =>
  withInfoPlist(config, (c) => {
    c.modResults.NSSupportsLiveActivities = true;
    // Lets the app/server push more than the default number of updates a day.
    // Deliveries are short and users expect the ETA to move, so this is on.
    c.modResults.NSSupportsLiveActivitiesFrequentUpdates = true;
    return c;
  });

// ---------------------------------------------------------------------------
// 2. App Group on the app target (the extension gets it in step 4)
// ---------------------------------------------------------------------------
const withAppGroup = (config) =>
  withEntitlementsPlist(config, (c) => {
    const group = appGroupFor(config.ios?.bundleIdentifier || "com.pickars.app");
    const groups = new Set(c.modResults["com.apple.security.application-groups"] || []);
    groups.add(group);
    c.modResults["com.apple.security.application-groups"] = [...groups];
    return c;
  });

// ---------------------------------------------------------------------------
// 3. Copy the widget sources into the generated ios/ folder
// ---------------------------------------------------------------------------
const EXTENSION_INFO_PLIST = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleDisplayName</key>
  <string>Pickars Delivery</string>
  <key>CFBundleName</key>
  <string>$(PRODUCT_NAME)</string>
  <key>CFBundleDevelopmentRegion</key>
  <string>$(DEVELOPMENT_LANGUAGE)</string>
  <key>CFBundleExecutable</key>
  <string>$(EXECUTABLE_NAME)</string>
  <key>CFBundleInfoDictionaryVersion</key>
  <string>6.0</string>
  <key>CFBundleIdentifier</key>
  <string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
  <key>CFBundlePackageType</key>
  <string>$(PRODUCT_BUNDLE_PACKAGE_TYPE)</string>
  <key>CFBundleShortVersionString</key>
  <string>$(MARKETING_VERSION)</string>
  <key>CFBundleVersion</key>
  <string>$(CURRENT_PROJECT_VERSION)</string>
  <key>UIAppFonts</key>
  <array>
    <string>LufgaRegular.ttf</string>
    <string>LufgaMedium.ttf</string>
    <string>LufgaSemiBold.ttf</string>
    <string>LufgaBold.ttf</string>
  </array>
  <key>NSExtension</key>
  <dict>
    <key>NSExtensionPointIdentifier</key>
    <string>com.apple.widgetkit-extension</string>
  </dict>
</dict>
</plist>
`;

// No App Group: nothing reads shared data yet, and a group needs an extra
// Apple capability on both App IDs (it broke the store builds).
const entitlementsFor = () => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict/>
</plist>
`;

/**
 * Xcode runs pod script phases through `bash -l`, a login shell that never
 * reads .zshrc — so on a machine whose node comes from fnm or nvm there is no
 * `node` on PATH and expo-constants' build phase fails with "Could not find
 * node". `.xcode.env.local` is the documented escape hatch, and the node
 * running prebuild is by definition the right one, here and on EAS. The file
 * is local to the generated ios/ directory and never committed.
 */
const withNodeBinary = (config) =>
  withDangerousMod(config, [
    "ios",
    async (c) => {
      const file = path.join(c.modRequest.platformProjectRoot, ".xcode.env.local");
      fs.writeFileSync(file, `export NODE_BINARY=${process.execPath}\n`, "utf8");
      return c;
    },
  ]);

const withWidgetSources = (config) =>
  withDangerousMod(config, [
    "ios",
    async (c) => {
      const projectRoot = c.modRequest.projectRoot;
      const iosRoot = c.modRequest.platformProjectRoot;
      const destDir = path.join(iosRoot, TARGET_NAME);
      fs.mkdirSync(destDir, { recursive: true });

      const sourceDir = path.join(projectRoot, SOURCE_DIR);
      if (!fs.existsSync(sourceDir)) {
        throw new Error(
          `[withPickarsLiveActivity] ${SOURCE_DIR} is missing — the widget sources must be in the repo.`
        );
      }
      for (const file of fs.readdirSync(sourceDir).filter((f) => f.endsWith(".swift"))) {
        fs.copyFileSync(path.join(sourceDir, file), path.join(destDir, file));
      }

      // The extension's own images (the Pickars logo). A widget extension
      // cannot read the app's assets, so it carries its own catalog.
      const catalog = path.join(sourceDir, ASSET_CATALOG);
      if (fs.existsSync(catalog)) {
        fs.rmSync(path.join(destDir, ASSET_CATALOG), { recursive: true, force: true });
        fs.cpSync(catalog, path.join(destDir, ASSET_CATALOG), { recursive: true });
      }

      for (const font of WIDGET_FONTS) {
        const from = path.join(projectRoot, "assets/fonts", font);
        if (fs.existsSync(from)) fs.copyFileSync(from, path.join(destDir, font));
      }

      // The ActivityAttributes the app target also compiles. Copied (not
      // referenced across folders) so the extension never depends on the
      // Pods source tree.
      const shared = path.join(projectRoot, SHARED_ATTRIBUTES);
      if (!fs.existsSync(shared)) {
        throw new Error(`[withPickarsLiveActivity] ${SHARED_ATTRIBUTES} is missing.`);
      }
      fs.copyFileSync(shared, path.join(destDir, path.basename(shared)));

      fs.writeFileSync(path.join(destDir, "Info.plist"), EXTENSION_INFO_PLIST);
      fs.writeFileSync(
        path.join(destDir, `${TARGET_NAME}.entitlements`),
        entitlementsFor(appGroupFor(c.ios?.bundleIdentifier || "com.pickars.app"))
      );
      return c;
    },
  ]);

// ---------------------------------------------------------------------------
// 4. Create + embed the extension target
// ---------------------------------------------------------------------------
const withWidgetTarget = (config) =>
  withXcodeProject(config, (c) => {
    const project = c.modResults;
    const appName = c.modRequest.projectName;
    const bundleId = c.ios?.bundleIdentifier || "com.pickars.app";
    const extensionBundleId = `${bundleId}.${TARGET_NAME}`;

    // Already added by an earlier prebuild in this ios/ folder?
    const existing = Object.values(project.pbxNativeTargetSection()).some(
      (t) => typeof t === "object" && String(t?.name || "").replace(/"/g, "") === TARGET_NAME
    );
    if (existing) {
      console.log(`[withPickarsLiveActivity] target ${TARGET_NAME} already present`);
      return c;
    }

    const swiftFiles = fs
      .readdirSync(path.join(c.modRequest.platformProjectRoot, TARGET_NAME))
      .filter((f) => f.endsWith(".swift"));

    // --- group holding the extension's files in the project navigator ---
    // The group carries `path = PickarsLiveActivity`, so everything inside it
    // is resolved RELATIVE to that folder. The Swift files are therefore added
    // below by bare filename — putting the folder in their path too yields
    // ios/PickarsLiveActivity/PickarsLiveActivity/File.swift and the build
    // fails with "Build input files cannot be found".
    const group = project.addPbxGroup(
      ["Info.plist", `${TARGET_NAME}.entitlements`],
      TARGET_NAME,
      TARGET_NAME
    );
    // Hang it off the project root group.
    const groups = project.hash.project.objects.PBXGroup;
    Object.keys(groups).forEach((key) => {
      if (groups[key].name === undefined && groups[key].path === undefined && groups[key].children) {
        project.addToPbxGroup(group.uuid, key);
      }
    });

    // --- the target itself ---
    const target = project.addTarget(TARGET_NAME, "app_extension", TARGET_NAME, extensionBundleId);

    project.addBuildPhase([], "PBXSourcesBuildPhase", "Sources", target.uuid);
    project.addBuildPhase([], "PBXResourcesBuildPhase", "Resources", target.uuid);
    project.addBuildPhase([], "PBXFrameworksBuildPhase", "Frameworks", target.uuid);

    swiftFiles.forEach((file) => {
      project.addSourceFile(file, { target: target.uuid }, group.uuid);
    });

    // Compile the logo catalog into the extension (Resources phase). Without
    // this, Image("PickarsMark") renders as nothing on the Lock Screen.
    if (fs.existsSync(path.join(c.modRequest.platformProjectRoot, TARGET_NAME, ASSET_CATALOG))) {
      project.addResourceFile(ASSET_CATALOG, { target: target.uuid }, group.uuid);
    }
    WIDGET_FONTS.forEach((font) => {
      if (fs.existsSync(path.join(c.modRequest.platformProjectRoot, TARGET_NAME, font))) {
        project.addResourceFile(font, { target: target.uuid }, group.uuid);
      }
    });
    ["WidgetKit.framework", "SwiftUI.framework", "ActivityKit.framework"].forEach((fw) =>
      project.addFramework(fw, { target: target.uuid, weak: fw === "ActivityKit.framework" })
    );

    // --- build settings for both of the extension's configurations ---
    // Look the target up by its uuid, never by name: pbxTargetByName matches
    // the quoted name xcode writes and returns null right after addTarget.
    const nativeTargets = project.pbxNativeTargetSection();
    const configurations = project.pbxXCBuildConfigurationSection();
    const lists = project.pbxXCConfigurationList();
    const targetConfigListId = nativeTargets[target.uuid].buildConfigurationList;
    const targetConfigIds = (lists[targetConfigListId]?.buildConfigurations || []).map((b) => b.value);

    targetConfigIds.forEach((id) => {
      const settings = configurations[id]?.buildSettings;
      if (!settings) return;
      const isDebug = String(configurations[id]?.name || "").toLowerCase() === "debug";
      Object.assign(settings, {
        PRODUCT_NAME: `"${TARGET_NAME}"`,
        PRODUCT_BUNDLE_IDENTIFIER: `"${extensionBundleId}"`,
        INFOPLIST_FILE: `"${TARGET_NAME}/Info.plist"`,
        CODE_SIGN_ENTITLEMENTS: `"${TARGET_NAME}/${TARGET_NAME}.entitlements"`,
        IPHONEOS_DEPLOYMENT_TARGET: DEPLOYMENT_TARGET,
        SWIFT_VERSION: "5.0",
        TARGETED_DEVICE_FAMILY: `"1,2"`,
        SKIP_INSTALL: "YES",
        CLANG_ENABLE_MODULES: "YES",
        GENERATE_INFOPLIST_FILE: "NO",
        CURRENT_PROJECT_VERSION: `"${c.ios?.buildNumber || "1"}"`,
        MARKETING_VERSION: `"${c.version || "1.0.0"}"`,
        // `addTarget` writes only a handful of settings, and an extension that
        // inherits nothing else fails to build or to be signed. These are the
        // ones a target created in Xcode would carry.
        // The pod built from modules/pickars-live-activity is also called
        // PickarsLiveActivity. Two Swift modules of one name in a single build
        // make the extension appear to depend on itself ("missing a dependency
        // on 'PickarsLiveActivity'"), so the widget's module gets its own name.
        PRODUCT_MODULE_NAME: "PickarsLiveActivityWidget",
        ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME: '""',
        ASSETCATALOG_COMPILER_WIDGET_BACKGROUND_COLOR_NAME: '""',
        SDKROOT: "iphoneos",
        CODE_SIGN_STYLE: "Automatic",
        ENABLE_BITCODE: "NO",
        ALWAYS_EMBED_SWIFT_STANDARD_LIBRARIES: "NO",
        SWIFT_EMIT_LOC_STRINGS: "YES",
        ASSETCATALOG_COMPILER_GENERATE_ASSET_SYMBOL_EXTENSIONS: "NO",
        // Live Activities need no asset catalog; without this the build warns
        // about a missing accent colour on every compile.
        CLANG_ENABLE_OBJC_ARC: "YES",
        COPY_PHASE_STRIP: "NO",
        ...(isDebug
          ? {
              SWIFT_ACTIVE_COMPILATION_CONDITIONS: "DEBUG",
              SWIFT_OPTIMIZATION_LEVEL: "-Onone",
              DEBUG_INFORMATION_FORMAT: "dwarf",
              ONLY_ACTIVE_ARCH: "YES",
            }
          : {
              SWIFT_OPTIMIZATION_LEVEL: "-O",
              DEBUG_INFORMATION_FORMAT: '"dwarf-with-dsym"',
              VALIDATE_PRODUCT: "YES",
            }),
        // The extension is signed with the app's team; EAS fills the profile in.
        ...(c.ios?.appleTeamId ? { DEVELOPMENT_TEAM: c.ios.appleTeamId } : {}),
      });
    });

    // { uuid, target } — the same helper withPickarsCallKit uses.
    const appTarget = IOSConfig.XcodeUtils.getApplicationNativeTarget({
      project,
      projectName: appName,
    });

    // --- embed into the app ---
    // `addTarget` already gave the APP a copy-files phase (destination
    // "PlugIns", subfolder spec 13) holding the .appex — that IS the embed
    // phase Xcode shows. Adding a second one would copy the extension twice,
    // so this only renames the existing phase to the name Xcode uses.
    const copyPhases = project.hash.project.objects.PBXCopyFilesBuildPhase || {};
    Object.entries(copyPhases).forEach(([uuid, phase]) => {
      if (typeof phase !== "object" || !Array.isArray(phase.files)) return;
      const holdsAppex = phase.files.some((f) => String(f.comment || "").includes(`${TARGET_NAME}.appex`));
      if (!holdsAppex) return;
      phase.name = '"Embed Foundation Extensions"';
      // dstSubfolderSpec 13 already means "the app's PlugIns folder". dstPath
      // is a sub-path *inside* it, so it must be empty: a value here is applied
      // a second time and the extension lands in
      // Pickars.app/PlugIns/Pickars.app/PlugIns/, where iOS never looks — the
      // build succeeds and the Live Activity silently never appears.
      phase.dstPath = '""';
      phase.dstSubfolderSpec = 13;
      if (copyPhases[`${uuid}_comment`]) copyPhases[`${uuid}_comment`] = "Embed Foundation Extensions";
    });

    // --- the app must build the extension first ---
    // Written by hand: xcode's addTargetDependency silently does nothing for a
    // target it can't find by name, and this one's name is stored quoted.
    const proxyUuid = project.generateUuid();
    const dependencyUuid = project.generateUuid();
    const objects = project.hash.project.objects;
    objects.PBXContainerItemProxy = objects.PBXContainerItemProxy || {};
    objects.PBXContainerItemProxy[proxyUuid] = {
      isa: "PBXContainerItemProxy",
      containerPortal: project.hash.project.rootObject,
      // Comments in a pbxproj are written from `<key>_comment` keys. A plain
      // `containerPortalComment` is emitted as a real key and makes the file
      // unparseable ("Dictionary missing ';'"), which breaks `pod install`
      // and Xcode while `expo prebuild` still reports success.
      containerPortal_comment: "Project object",
      proxyType: 1,
      remoteGlobalIDString: target.uuid,
      remoteInfo: TARGET_NAME,
    };
    objects.PBXTargetDependency = objects.PBXTargetDependency || {};
    objects.PBXTargetDependency[dependencyUuid] = {
      isa: "PBXTargetDependency",
      target: target.uuid,
      targetProxy: proxyUuid,
    };
    objects.PBXTargetDependency[`${dependencyUuid}_comment`] = "PBXTargetDependency";
    const appNative = objects.PBXNativeTarget[appTarget.uuid];
    appNative.dependencies = appNative.dependencies || [];
    appNative.dependencies.push({ value: dependencyUuid, comment: "PBXTargetDependency" });

    console.log(`[withPickarsLiveActivity] added ${TARGET_NAME} (${extensionBundleId}) and embedded it in ${appName}`);
    return c;
  });

module.exports = (config) =>
  withWidgetTarget(
    withWidgetSources(withNodeBinary(withLiveActivityInfoPlist(config)))
  );

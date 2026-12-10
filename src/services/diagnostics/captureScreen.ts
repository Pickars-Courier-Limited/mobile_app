/**
 * Screenshot of the current screen for bug reports. react-native-view-shot is
 * loaded lazily so a build without it can't crash; one quick retry covers a
 * capture that runs mid-frame.
 */
export async function captureCurrentScreen(): Promise<string | null> {
  let captureScreen: ((o: any) => Promise<string>) | null = null;
  try {
    captureScreen = require("react-native-view-shot").captureScreen ?? null;
  } catch {
    return null;
  }
  if (!captureScreen) return null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const uri = await captureScreen({ format: "jpg", quality: 0.7, result: "tmpfile" });
      if (uri) return uri.startsWith("file://") || uri.startsWith("content://") ? uri : `file://${uri}`;
    } catch {
      await new Promise((r) => setTimeout(r, 150));
    }
  }
  return null;
}

import { appAlert, showAlert } from "@/components/modals/AppAlert";
/**
 * Lets the user take a photo or choose one from the library.
 * Returns a compressed JPEG-ish asset ready for upload, or null if cancelled.
 */
import { Linking } from "react-native";
import * as ImagePicker from "expo-image-picker";

export interface PickedImage {
  uri: string;
  mimeType: string;
  fileName: string;
  width?: number;
  height?: number;
}

const OPTIONS: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  quality: 0.6, // keeps uploads small on mobile data
  allowsEditing: false,
  exif: false,
};

const toPicked = (asset: ImagePicker.ImagePickerAsset): PickedImage => {
  const mimeType = asset.mimeType || "image/jpeg";
  const ext = mimeType.split("/")[1]?.replace("jpeg", "jpg") || "jpg";
  return {
    uri: asset.uri,
    mimeType,
    fileName: asset.fileName || `photo_${Date.now()}.${ext}`,
    width: asset.width,
    height: asset.height,
  };
};

const explainDenied = (what: string) =>
  showAlert(
    `${what} access needed`,
    `Allow Pickars to use your ${what.toLowerCase()} in Settings to send photos.`,
    [
      { text: "Not now", style: "cancel" },
      { text: "Open Settings", onPress: () => Linking.openSettings() },
    ]
  );

type PickOpts = { title?: string; message?: string; square?: boolean };
const optsFor = (o?: PickOpts): ImagePicker.ImagePickerOptions =>
  o?.square ? { ...OPTIONS, allowsEditing: true, aspect: [1, 1], quality: 0.7 } : OPTIONS;

const fromCamera = async (o?: PickOpts): Promise<PickedImage | null> => {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    explainDenied("Camera");
    return null;
  }
  const res = await ImagePicker.launchCameraAsync(optsFor(o));
  return res.canceled || !res.assets?.length ? null : toPicked(res.assets[0]);
};

const fromLibrary = async (o?: PickOpts): Promise<PickedImage | null> => {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    explainDenied("Photo library");
    return null;
  }
  const res = await ImagePicker.launchImageLibraryAsync({ ...optsFor(o), selectionLimit: 1 });
  return res.canceled || !res.assets?.length ? null : toPicked(res.assets[0]);
};

/** Shows a Camera / Photo library choice and resolves with the picked image. */
export const pickImage = (o?: PickOpts): Promise<PickedImage | null> =>
  new Promise((resolve) => {
    appAlert({
      title: o?.title ?? "Send a photo",
      message: o?.message ?? "Share a photo of the package or item.",
      icon: "camera",
      tone: "info",
      buttons: [
        { text: "Take photo", onPress: () => fromCamera(o).then(resolve, () => resolve(null)) },
        { text: "Choose from library", onPress: () => fromLibrary(o).then(resolve, () => resolve(null)) },
        { text: "Cancel", style: "cancel", onPress: () => resolve(null) },
      ],
    });
  });

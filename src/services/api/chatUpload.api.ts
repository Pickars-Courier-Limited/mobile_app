import { BaseUrl } from "@/config/env";
import { getAuthToken } from "@/services/storage/authStorage";
import type { PickedImage } from "@/services/media/pickImage";

/**
 * Uploads a chat photo for a ride and returns its public URL.
 *
 * Uses XMLHttpRequest, not fetch: in Expo SDK 52+ the global fetch is Expo's
 * implementation, which rejects React Native file parts ({ uri, name, type })
 * with "Unsupported FormData part implementation". RN's XHR streams the file
 * from its uri natively and sets the multipart boundary itself — never set a
 * Content-Type header here.
 */
export const uploadChatImage = async (
  rideId: string,
  image: PickedImage,
  onProgress?: (fraction: number) => void
): Promise<string> => {
  const token = await getAuthToken();
  const type = image.mimeType === "image/jpg" ? "image/jpeg" : image.mimeType || "image/jpeg";
  const name = image.fileName || `photo_${Date.now()}.${type.split("/")[1]?.replace("jpeg", "jpg") || "jpg"}`;

  const form = new FormData();
  form.append("rideId", rideId); // before the file, so the server has it when the file arrives
  form.append("image", { uri: image.uri, name, type } as any);

  console.log(`[ChatUpload] uploading ${name} (${type}) for ride ${rideId}`);
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${BaseUrl}/api/chat/upload-image`);
    xhr.setRequestHeader("Authorization", `Bearer ${token ?? ""}`);
    xhr.setRequestHeader("Accept", "application/json");
    xhr.timeout = 60000;
    if (onProgress && xhr.upload) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) onProgress(e.loaded / e.total);
      };
    }
    xhr.onload = () => {
      let body: any = {};
      try {
        body = JSON.parse(xhr.responseText || "{}");
      } catch {
        /* non-JSON error page */
      }
      if (xhr.status >= 200 && xhr.status < 300 && body?.url) {
        console.log("[ChatUpload] done ✅");
        resolve(body.url as string);
      } else {
        console.warn(`[ChatUpload] failed ${xhr.status}: ${body?.message || xhr.responseText?.slice(0, 120)}`);
        reject(new Error(body?.message || "Couldn't upload the photo."));
      }
    };
    xhr.onerror = () => reject(new Error("Network error while uploading the photo."));
    xhr.ontimeout = () => reject(new Error("Uploading the photo took too long. Try again."));
    xhr.send(form);
  });
};

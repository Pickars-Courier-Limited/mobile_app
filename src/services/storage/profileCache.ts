import AsyncStorage from "@react-native-async-storage/async-storage";

/** Keys the profile screen and the sidebar use for instant (cached) display. */
const KEYS = ["@pickars_profile_cache", "@pickars_user_profile"];

/** Merge fresh fields into every cached copy of the profile. */
export async function mergeCachedProfile(patch: Record<string, unknown>) {
  await Promise.all(
    KEYS.map(async (k) => {
      try {
        const raw = await AsyncStorage.getItem(k);
        if (!raw) return;
        await AsyncStorage.setItem(k, JSON.stringify({ ...JSON.parse(raw), ...patch }));
      } catch {
        /* cache only */
      }
    })
  );
}

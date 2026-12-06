import { useCallback } from "react";
import { useAppDispatch } from "@/store/hooks";
import { getUserProfile, patchUserProfile } from "@/store/slices/user";
import type { UserProfile } from "@/store/slices/user";
import { useAuth } from "@/contexts/AuthContext";
import { mergeCachedProfile } from "@/services/storage/profileCache";

/**
 * Applies a profile change everywhere at once (Redux → Settings/Profile/
 * sidebar, AuthContext + its stored user, AsyncStorage caches), then refetches
 * the server copy so every screen shows the confirmed value — no restart.
 */
export function useApplyProfile() {
  const dispatch = useAppDispatch();
  const { user, updateUser } = useAuth();

  return useCallback(
    async (patch: Partial<UserProfile>) => {
      const clean = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)) as Partial<UserProfile>;
      dispatch(patchUserProfile(clean));
      await mergeCachedProfile(clean);
      if (user) await updateUser({ ...user, ...clean }).catch(() => undefined);
      try {
        const fresh = await dispatch(getUserProfile()).unwrap();
        await mergeCachedProfile(fresh as any);
        if (user) await updateUser({ ...user, ...clean, ...(fresh as any) }).catch(() => undefined);
      } catch {
        /* the optimistic values above are already showing */
      }
    },
    [dispatch, user, updateUser]
  );
}

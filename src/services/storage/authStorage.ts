import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { router } from "expo-router";
import { sessionEvents } from "@/services/session/sessionEvents";

const TOKEN_KEY = "pr_authToken";
const USER_KEY = "pr_userData";

const isWeb = Platform.OS === "web";

/**
 * iOS Keychain accessibility. The default (WHEN_UNLOCKED) can't be read while
 * the phone is locked, so an incoming call that wakes the app on the lock
 * screen couldn't read the login token ("User interaction is not allowed").
 * AFTER_FIRST_UNLOCK stays readable while locked once the phone has been
 * unlocked after boot — the standard choice for calling apps.
 */
const SECURE_OPTS: SecureStore.SecureStoreOptions = {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK,
};

const isKeychainLocked = (err: unknown) => {
    const msg = String((err as Error)?.message ?? err);
    return msg.includes("User interaction is not allowed") || msg.includes("-25308");
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const migrated = new Set<string>(); // keys re-saved with SECURE_OPTS this launch
const cache = new Map<string, string | null>(); // last good value per key

const setItem = async (key: string, value: string): Promise<void> => {
    try {
        if (isWeb) {
            await AsyncStorage.setItem(key, value);
        } else {
            await SecureStore.setItemAsync(key, value, SECURE_OPTS);
            migrated.add(key);
        }
        cache.set(key, value);
    } catch (err) {
        console.error(`STORAGE_SET_ERROR (${key}):`, err);
    }
};

/**
 * Reads a value. If the Keychain is locked (item saved before the
 * AFTER_FIRST_UNLOCK fix, read on the lock screen), this does NOT return null
 * — null would look like "logged out" and could wipe the session. It returns
 * the last value read this launch, or waits until the phone is unlocked.
 */
const getItem = async (key: string): Promise<string | null> => {
    if (isWeb) {
        try {
            return await AsyncStorage.getItem(key);
        } catch (err) {
            console.error(`STORAGE_GET_ERROR (${key}):`, err);
            return null;
        }
    }
    let warned = false;
    const deadline = Date.now() + 10 * 60 * 1000;
    while (true) {
        try {
            const value = await SecureStore.getItemAsync(key, SECURE_OPTS);
            cache.set(key, value);
            // One-time upgrade of items saved with the old (WHEN_UNLOCKED) setting.
            if (value != null && !migrated.has(key)) {
                migrated.add(key);
                SecureStore.setItemAsync(key, value, SECURE_OPTS).catch(() => migrated.delete(key));
            }
            return value;
        } catch (err) {
            if (!isKeychainLocked(err)) {
                console.error(`STORAGE_GET_ERROR (${key}):`, err);
                return null;
            }
            if (cache.has(key)) return cache.get(key) ?? null;
            if (!warned) {
                warned = true;
                console.log(`[Storage] keychain locked, waiting for unlock to read ${key}…`);
            }
            if (Date.now() > deadline) return null;
            await sleep(1000);
        }
    }
};

// Clear auth data safely (without multiRemove)
const clearAllAuthData = async (): Promise<void> => {
    try {
        if (isWeb) {
            await Promise.all([
                AsyncStorage.removeItem(TOKEN_KEY),
                AsyncStorage.removeItem(USER_KEY),
            ]);
            // Optional: Don't clear everything on web unless necessary
            // await AsyncStorage.clear();
        } else {
            // Mobile - SecureStore
            await Promise.allSettled([
                SecureStore.deleteItemAsync(TOKEN_KEY, SECURE_OPTS),
                SecureStore.deleteItemAsync(USER_KEY, SECURE_OPTS),
            ]);
            cache.delete(TOKEN_KEY);
            cache.delete(USER_KEY);
        }
        console.log("✅ Auth data cleared");
    } catch (err) {
        console.error("CLEAR_AUTH_DATA_ERROR:", err);
    }
};

export const hasToken = (token: string | null | undefined): boolean => {
    return !!token && typeof token === "string" && token.trim() !== "";
};

export const saveAuthToken = async (token: string | null | undefined): Promise<void> => {
    try {
        if (!hasToken(token)) {
            await removeAuthToken();
            return;
        }
        await setItem(TOKEN_KEY, token as string);
        console.log(`🔐 Auth token saved (${isWeb ? "Web" : "SecureStore"})`);
        // The socket authenticates with this token — reconnect as the new user.
        try {
            require("@/services/socket/socketClient").reconnectSocket();
        } catch {
            /* socket module not loaded yet */
        }
    } catch (err) {
        console.error("STORAGE_SAVE_TOKEN_ERROR:", err);
    }
};

export const getAuthToken = async (): Promise<string | null> => {
    return await getItem(TOKEN_KEY);
};

export const saveUser = async (user: any): Promise<void> => {
    try {
        if (!user || !user._id) return;
        await setItem(USER_KEY, JSON.stringify(user));
        console.log("👤 User data saved successfully");
    } catch (err) {
        console.error("STORAGE_SAVE_USER_ERROR:", err);
    }
};

export const getUser = async (): Promise<any | null> => {
    try {
        const userString = await getItem(USER_KEY);
        return userString ? JSON.parse(userString) : null;
    } catch (err) {
        console.error("STORAGE_GET_USER_ERROR:", err);
        return null;
    }
};

let loggingOut = false;

/** Leaves the authenticated area and lands on the login screen. */
const goToLogin = () => {
    try {
        if (router.canDismiss()) router.dismissAll();
        router.replace("/(auth)/login");
    } catch (err) {
        // Navigation may not be mounted yet (e.g. during launch); the
        // index route will redirect to auth once the session is cleared.
        console.warn("Logout navigation skipped:", err);
    }
};

/**
 * Ends the session: clears the token, cached user and all AsyncStorage caches,
 * notifies listeners (AuthContext / Redux) and navigates to login.
 * Safe to call repeatedly (e.g. several requests failing with 401 at once).
 */
export const removeAuthToken = async (): Promise<void> => {
    if (loggingOut) return;
    loggingOut = true;
    try {
        await clearAllAuthData();
        await AsyncStorage.clear();
        console.log("✅ Session cleared");
    } catch (err) {
        console.error("SESSION_WIPE_ERROR:", err);
    } finally {
        sessionEvents.emitLogout();
        try {
            require("@/services/socket/socketClient").socket.disconnect();
        } catch {
            /* ignore */
        }
        goToLogin();
        loggingOut = false;
    }
};

export const clearAuthData = async (): Promise<void> => {
    await clearAllAuthData();
};
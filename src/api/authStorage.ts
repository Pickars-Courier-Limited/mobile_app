import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { router } from "expo-router";

const TOKEN_KEY = "pr_authToken";
const USER_KEY = "pr_userData";

const isWeb = Platform.OS === "web";

const setItem = async (key: string, value: string): Promise<void> => {
    try {
        if (isWeb) {
            await AsyncStorage.setItem(key, value);
        } else {
            await SecureStore.setItemAsync(key, value);
        }
    } catch (err) {
        console.error(`STORAGE_SET_ERROR (${key}):`, err);
    }
};

const getItem = async (key: string): Promise<string | null> => {
    try {
        if (isWeb) {
            return await AsyncStorage.getItem(key);
        }
        return await SecureStore.getItemAsync(key);
    } catch (err) {
        console.error(`STORAGE_GET_ERROR (${key}):`, err);
        return null;
    }
};

const deleteItem = async (key: string): Promise<void> => {
    try {
        if (isWeb) {
            await AsyncStorage.removeItem(key);
        } else {
            await SecureStore.deleteItemAsync(key);
        }
    } catch (err) {
        console.error(`STORAGE_DELETE_ERROR (${key}):`, err);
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
                SecureStore.deleteItemAsync(TOKEN_KEY),
                SecureStore.deleteItemAsync(USER_KEY),
            ]);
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

export const removeAuthToken = async (): Promise<void> => {
    try {
        await clearAllAuthData();
        console.log("✅ Auth data removed");
    } catch (err) {
        console.error("SESSION_WIPE_ERROR:", err);
    } finally {
        router.replace("/(auth)/onboarding");
    }
};

export const clearAuthData = async (): Promise<void> => {
    await clearAllAuthData();
};
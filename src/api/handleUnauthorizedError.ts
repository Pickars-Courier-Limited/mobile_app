import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';

export const handleUnauthorizedError = async (error: any) => {
    if (error.response) {
        if (error.response.status === 401) {
            // 1. Remove the token
            await AsyncStorage.removeItem('accessToken');

            // 2. Redirect to the sign-in screen
            // Using replace ensures the user cannot go back to the protected screen
            router.replace('/(auth)/login');

            return 'Unauthorized. Please log in again.';
        }
        return error.response.data.message || 'An error occurred';
    }
    return error.message || 'Network error';
};
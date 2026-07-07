import AsyncStorage from "@react-native-async-storage/async-storage";

//export const BaseUrl = `http://localhost:4000`

//export const BaseUrl = `https://pickurps-server.onrender.com`


//export const BaseUrl = `http://192.168.1.3:5200`
export const WEB_BASE_URL = 'https://www.pickars.com';
export const BaseUrl = 'https://www.pickars-api.org';

// `https://www.pickars-api.org`

//export const BaseUrl = `http://172.20.10.5:5200`

//https://server-9mir.onrender.com 

export const getAuthHeaders = async () => {
    const token = await AsyncStorage.getItem('accessToken'); // Get token from SecureStorage
    console.log(token, 'tokentoken')
    if (!token) {
        throw new Error('No access token found');
    }
    return {
        Authorization: `Bearer ${token}`, // Return the token as a header
    };
};

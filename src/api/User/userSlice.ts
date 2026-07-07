import { createSlice, createAsyncThunk, PayloadAction, UnknownAction } from '@reduxjs/toolkit';
import axiosInstance from '../axiosInstance';
import { RootState } from '../store';
import { AuthResponse, ErrorResponse } from '../auth/auth.slice';

/* ================= TYPES & INTERFACES ================= */

export interface UserProfile {
  _id?: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  countryCode: string;
  email?: string;
  referralCode?: string;
  imageUrl?: string;
  verified?: boolean;
  promoCode?: string;
  pickupCode?: any;
  oldPhoneNumber?: any;
  newPhoneNumber?: any;
  newsletterSubscription?: any;
  emailNotifications?: any;
}

interface PhoneCheckResult {
  isSame: boolean;
  exists: boolean;
  user?: { firstName: string; lastName: string; phoneNumber: string };
}

interface UserState {
  profile: UserProfile | null;
  phoneCheckResult: PhoneCheckResult | null;
  loading: boolean;
  error: string | null;
  success: string | null;
}

const initialState: UserState = {
  profile: null,
  phoneCheckResult: null,
  loading: false,
  error: null,
  success: null,
};

interface ThunkConfig {
  rejectValue: string;
}

/* ================= ASYNC THUNKS ================= */

export const getUserProfile = createAsyncThunk<UserProfile, void, ThunkConfig>(
  'user/getUserProfile',
  async (_, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get('/api/user/profile');
      return response.data as UserProfile;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch profile');
    }
  }
);

export const checkPhoneNumberAgainstUser = createAsyncThunk<PhoneCheckResult, { phoneNumber: string }, ThunkConfig>(
  'user/checkPhoneNumberAgainstUser',
  async ({ phoneNumber }, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post('/api/user/check-phone-number-against-user', { phoneNumber });
      return response.data as PhoneCheckResult;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Phone check failed');
    }
  }
);

export const updateUserProfile = createAsyncThunk<UserProfile, Partial<UserProfile>, ThunkConfig>(
  'user/updateUserProfile',
  async (userData, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.put('/api/user/profile-update', userData);
      return response.data as UserProfile;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Profile update failed');
    }
  }
);

export const verifyAccount = createAsyncThunk<AuthResponse, { phoneNumber: string; otp: string }, { rejectValue: ErrorResponse }>(
  'user/verifyAccount',
  async ({ phoneNumber, otp }, { rejectWithValue }) => {
    try {
      const { data } = await axiosInstance.post('/api/auth/verify', { phoneNumber, otp });
      return data as AuthResponse;
    } catch (error: any) {
      return rejectWithValue({
        message: error.response?.data?.message || 'Verification failed',
      } as ErrorResponse);
    }
  }
);

export const updateNotificationPreferences = createAsyncThunk<UserProfile, any, ThunkConfig>(
  'user/updateNotificationPreferences',
  async (preferences, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.put<{ user: UserProfile }>(
        '/api/user/preferences',
        preferences
      );
      return response.data.user;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update preferences');
    }
  }
);

export const updatePhoneNumberRequest = createAsyncThunk<any, Partial<UserProfile>, ThunkConfig>(
  'user/updatePhoneNumberRequest',
  async (phoneNumberData, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post('/api/user/phone-update-request', phoneNumberData);
      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to request phone update');
    }
  }
);

export const verifyPhoneNumberChange = createAsyncThunk<any, Partial<UserProfile>, ThunkConfig>(
  'user/verifyPhoneNumberChange',
  async (otpData, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.post('/api/user/phone-update-verify', otpData);
      return response.data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to verify phone number');
    }
  }
);

export const requestOtpForPhoneNumber = createAsyncThunk<void, { phoneNumber: string }, ThunkConfig>(
  'user/requestOtpForPhoneNumber',
  async ({ phoneNumber }, { rejectWithValue }) => {
    try {
      await axiosInstance.post('/api/user/send-otp', { phoneNumber });
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to send OTP');
    }
  }
);

export const verifyUser = createAsyncThunk<void, { phoneNumber: string, otp: string }, ThunkConfig>(
  'user/verifyUser',
  async (payload, { rejectWithValue }) => {
    try {
      await axiosInstance.post('/api/user/verify-otp', payload);
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Verification failed');
    }
  }
);

/* ================= USER SLICE ================= */

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    clearStatus(state: UserState) {
      state.success = null;
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      /* --- SUCCESS CASES --- */
      .addCase(getUserProfile.fulfilled, (state, action: PayloadAction<UserProfile>) => {
        state.profile = action.payload;
        state.success = 'Profile fetched successfully';
      })
      .addCase(checkPhoneNumberAgainstUser.fulfilled, (state, action) => {
        state.phoneCheckResult = action.payload;
        state.success = 'Phone number checked successfully';
      })
      .addCase(updateUserProfile.fulfilled, (state, action: PayloadAction<UserProfile>) => {
        state.profile = action.payload;
        state.success = 'Profile updated successfully';
      })
      .addCase(verifyAccount.fulfilled, (state: UserState, action: PayloadAction<AuthResponse>) => {
        if (action.payload.user) {
          state.profile = {
            ...action.payload.user,
            countryCode: (action.payload.user as any).countryCode || "",
          };
        }
        state.success = 'Account verified successfully';
      })
      .addCase(updateNotificationPreferences.fulfilled, (state, action: PayloadAction<UserProfile>) => {
        state.profile = action.payload;
        state.success = 'Preferences updated successfully';
      })
      .addCase(updatePhoneNumberRequest.fulfilled, (state) => {
        state.success = 'OTP sent successfully';
      })
      .addCase(verifyPhoneNumberChange.fulfilled, (state) => {
        state.success = 'Phone number verified successfully';
      })

      /* --- MATCHERS --- */
      .addMatcher(
        (action: UnknownAction) => action.type.endsWith('/pending'),
        (state: UserState) => {
          state.loading = true;
          state.error = null;
        }
      )
      .addMatcher(
        (action: UnknownAction): action is UnknownAction & { payload: any } => action.type.endsWith('/rejected'),
        (state: UserState, action) => {
          state.loading = false;
          const payload = action.payload;
          state.error = typeof payload === 'string' ? payload : payload?.message || 'An error occurred';
        }
      )
      .addMatcher(
        (action: UnknownAction) => action.type.endsWith('/fulfilled'),
        (state: UserState) => {
          state.loading = false;
        }
      );
  },
});

/* ================= SELECTORS ================= */

export const { clearStatus } = userSlice.actions;

export const selectUserProfile = (state: RootState) => state.userReducer.profile;
export const selectUserLoading = (state: RootState) => state.userReducer.loading;
export const selectUserError = (state: RootState) => state.userReducer.error;
export const selectUserSuccess = (state: RootState) => state.userReducer.success;

export default userSlice.reducer;
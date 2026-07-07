import {createSlice, createAsyncThunk} from '@reduxjs/toolkit';
import axios from 'axios';
import { BaseUrl } from '../baseurl';

const BASE_URL = `${BaseUrl}/api/v1/user/riders`;

export const fetchRiderProfile = createAsyncThunk(
  'riders/fetchRiderProfile',
  async (_, {rejectWithValue}) => {
    try {
      const response = await axios.get(`${BASE_URL}/profile`, {
        headers: {Authorization: `Bearer ${localStorage.getItem('token')}`},
      });
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || 'Error fetching profile');
    }
  },
);

// **2. Fetch Ride Socket Logs**
export const fetchRideSocketLogs = createAsyncThunk(
  'riders/fetchRideSocketLogs',
  async (_, {rejectWithValue}) => {
    try {
      const response = await axios.get(`${BASE_URL}/ride-socket-logs`, {
        headers: {Authorization: `Bearer ${localStorage.getItem('token')}`},
      });
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || 'Error fetching logs');
    }
  },
);

// **3. Fetch Ride by ID**
export const fetchRideById = createAsyncThunk(
  'riders/fetchRideById',
  async (rideId, {rejectWithValue}) => {
    try {
      const response = await axios.get(`${BASE_URL}/get-a-ride/${rideId}`, {
        headers: {Authorization: `Bearer ${localStorage.getItem('token')}`},
      });
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || 'Ride not found');
    }
  },
);

// **4. Update Rider Profile**
export const updateRiderProfile = createAsyncThunk(
  'riders/updateRiderProfile',
  async (riderData, {rejectWithValue}) => {
    try {
      const response = await axios.put(
        `${BASE_URL}/profile`,
        riderData,
        {
          headers: {Authorization: `Bearer ${localStorage.getItem('token')}`},
        },
      );
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || 'Profile update failed');
    }
  },
);

// **5. Update Phone Number (Send OTP)**
export const updatePhoneNumber = createAsyncThunk(
  'riders/updatePhoneNumber',
  async ({newPhoneNumber, oldPhoneNumber}, {rejectWithValue}) => {
    try {
      const response = await axios.post(`${BASE_URL}/update-phone`, {
        newPhoneNumber,
        oldPhoneNumber,
      });
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || 'Error updating phone');
    }
  },
);

// **6. Verify OTP & Update Phone Number**
export const verifyOtpAndUpdatePhoneNumber = createAsyncThunk(
  'riders/verifyOtpAndUpdatePhoneNumber',
  async (
    {oldOtp, newOtp, newPhoneNumber, oldPhoneNumber},
    {rejectWithValue},
  ) => {
    try {
      const response = await axios.post(`${BASE_URL}/verify-otp`, {
        oldOtp,
        newOtp,
        newPhoneNumber,
        oldPhoneNumber,
      });
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || 'OTP verification failed');
    }
  },
);

// **7. Resend OTP**
export const resendOtp = createAsyncThunk(
  'riders/resendOtp',
  async (phoneNumber, {rejectWithValue}) => {
    try {
      const response = await axios.post(`${BASE_URL}/resend-otp`, {
        phoneNumber,
      });
      return response.data;
    } catch (error) {
      return rejectWithValue(error.response?.data || 'Error resending OTP');
    }
  },
);

// **Redux Slice**
const ridersSlice = createSlice({
  name: 'riders',
  initialState: {
    rider: null,
    rideSockets: [],
    ride: null,
    loading: false,
    error: null,
    otpMessage: null,
  },
  reducers: {
    clearError: state => {
      state.error = null;
    },
    clearOtpMessage: state => {
      state.otpMessage = null;
    },
  },
  extraReducers: builder => {
    builder
      .addCase(fetchRiderProfile.pending, state => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchRiderProfile.fulfilled, (state, action) => {
        state.loading = false;
        state.rider = action.payload.rider;
      })
      .addCase(fetchRiderProfile.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })

      .addCase(fetchRideSocketLogs.pending, state => {
        state.loading = true;
      })
      .addCase(fetchRideSocketLogs.fulfilled, (state, action) => {
        state.loading = false;
        state.rideSockets = action.payload.rideSockets;
      })
      .addCase(fetchRideSocketLogs.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })

      .addCase(fetchRideById.pending, state => {
        state.loading = true;
      })
      .addCase(fetchRideById.fulfilled, (state, action) => {
        state.loading = false;
        state.ride = action.payload.data;
      })
      .addCase(fetchRideById.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })

      .addCase(updateRiderProfile.pending, state => {
        state.loading = true;
      })
      .addCase(updateRiderProfile.fulfilled, (state, action) => {
        state.loading = false;
        state.rider = action.payload.rider;
      })
      .addCase(updateRiderProfile.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })

      .addCase(updatePhoneNumber.fulfilled, (state, action) => {
        state.otpMessage = action.payload.message;
      })
      .addCase(verifyOtpAndUpdatePhoneNumber.fulfilled, (state, action) => {
        state.rider = action.payload.rider;
      })
      .addCase(resendOtp.fulfilled, (state, action) => {
        state.otpMessage = action.payload.message;
      });
  },
});

export const {clearError, clearOtpMessage} = ridersSlice.actions;
export default ridersSlice.reducer;

/** Every REST path the app calls, in one place. */
export const ENDPOINTS = {
  auth: {
    login: "/api/auth/login",
    register: "/api/auth/register",
    verify: "/api/auth/verify",
    resendOtp: "/api/auth/resend-otp",
    deleteAccount: "/api/auth/delete-account",
  },
  user: {
    healthCheck: "/api/user/healthCheck",
    profile: "/api/user/profile",
    profileUpdate: "/api/user/profile-update",
    checkPhone: "/api/user/check-phone-number-against-user",
    preferences: "/api/user/preferences",
    phoneUpdateRequest: "/api/user/phone-update-request",
    phoneUpdateVerify: "/api/user/phone-update-verify",
    sendOtp: "/api/user/send-otp",
    verifyOtp: "/api/user/verify-otp",
    receivingRidesDetails: "/api/user/get-user-receiving-rides-details",
  },
  rides: {
    book: "/api/ride/book-a-ride/customer/booking",
    vehicles: "/api/vehicle",
    calculatePrice: "/api/ride/calculate-total-distance-price",
    ongoing: "/api/ride/customer/ongoing",
    customerRides: "/api/ride/customer/rides",
    byId: (id: string) => `/api/ride/${id}`,
    quickCancel: (rideId: string) => `/api/ride/cancel-ride/quick-cancel/${rideId}`,
    rateRider: (riderId: string) => `/api/ride/rating/customer/rating-rider/${riderId}`,
  },
  push: {
    registerDevice: "/api/v1/notification/devices/register",
    linkDevice: "/api/v1/notification/devices/link",
    unlinkDevice: "/api/v1/notification/devices/unlink",
  },
  liveActivity: {
    registerToken: "/api/v1/notification/devices/live-activity",
    registerStartToken: "/api/v1/notification/devices/live-activity/start-token",
    release: "/api/v1/notification/devices/live-activity/release",
  },
  adminPush: {
    stats: "/api/v1/notification/admin/push/stats",
    broadcast: "/api/v1/notification/admin/push/broadcast",
    toUser: "/api/v1/notification/admin/push/user",
    devices: "/api/v1/notification/admin/push/devices",
    toTokens: "/api/v1/notification/admin/push/tokens",
  },
  chat: {
    supportMessages: "/api/chat/support/messages/customer/",
    rideMessages: (groupId: string) => `/api/chat/driver/rides/messages/${groupId}`,
  },
} as const;

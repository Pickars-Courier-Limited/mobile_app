export interface UserProfile {
  _id?: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  countryCode: string;
  email?: string;
  referralCode?: string;
  imageUrl?: string | null;
  verified?: boolean;
  promoCode?: string;
  pickupCode?: unknown;
  oldPhoneNumber?: string;
  newPhoneNumber?: string;
  newsletterSubscription?: boolean;
  emailNotifications?: boolean;
  promotionNotifications?: boolean;
  marketingEmails?: boolean;
  /** Opt-in 4-digit Delivery PIN on new bookings (default off). */
  requireDeliveryPin?: boolean;
  walletBalance?: number;
  completedRidesCount?: number;
  [key: string]: unknown;
}

export interface PhoneCheckResult {
  isSame: boolean;
  exists: boolean;
  user?: { firstName: string; lastName: string; phoneNumber: string };
}

export type NotificationPreferences = Record<string, unknown>;

export interface UserState {
  profile: UserProfile | null;
  phoneCheckResult: PhoneCheckResult | null;
  loading: boolean;
  error: string | null;
  success: string | null;
}

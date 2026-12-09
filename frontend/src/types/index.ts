export type RoleCode = 'ADMIN' | 'ASESOR' | 'ASESI';

export interface UserProfile {
  id: number;
  member_code?: string;
  institution?: string;
  department?: string;
  language_specialty?: string;
  phone?: string;
  country?: string;
  bio?: string;
  avatar_url?: string;
}

export interface AuthUser {
  id: number;
  name: string;
  username: string;
  email: string;
  email_verified: boolean;
  email_verified_at?: string | null;
  status: 'active' | 'pending_verification' | 'inactive' | 'suspended' | 'locked';
  user_group?: string | null;
  role: RoleCode;
  role_name: string;
  permissions: string[];
  two_factor_enabled: boolean;
  otp_enabled: boolean;
  last_login_at?: string | null;
  profile?: UserProfile | null;
  redirect_to: string;
}

export interface NotificationItem {
  id: number;
  category: string;
  title: string;
  message: string;
  action_url?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface ApiError extends Error {
  status?: number;
  data?: Record<string, unknown>;
}

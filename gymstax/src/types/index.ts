export type MemberStatus = 'active' | 'expiring_soon' | 'expired' | 'payment_due';

export type PaymentMode = 'cash' | 'online';

export type Gender = 'male' | 'female' | 'other';

export type Batch = 'morning' | 'noon' | 'evening' | 'night';

export type UserRole = 'gym_owner' | 'platform_admin';

export type GymStaxSubscriptionStatus = 'trial' | 'active' | 'expired' | 'suspended';

export interface GymStaxSubscription {
  id: string;
  gym_id: string;
  status: GymStaxSubscriptionStatus;
  trial_started_at: string;
  trial_ends_at: string;
  subscription_started_at?: string | null;
  subscription_ends_at?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserProfile {
  id: string;
  owner_name: string;
  email: string;
  phone: string;
  role?: UserRole;
  created_at: string;
  updated_at: string;
}

export interface Gym {
  id: string;
  owner_id: string;
  gym_name: string;
  address: string;
  phone: string;
  logo_url?: string;
  upi_id?: string;
  currency_symbol: string;
  expiry_alert_days: number;
  terms_note?: string;
  invoice_prefix: string;
  onboarding_completed?: boolean;
  subscription?: GymStaxSubscription | null;
  created_at: string;
  updated_at: string;
}

export interface MembershipPlan {
  id: string;
  gym_id: string;
  name: string;
  duration_days: number;
  duration_months: number;
  price: number;
  admission_fee: number;
  description?: string;
  status: 'active' | 'inactive';
  created_at?: string;
  updated_at?: string;
}

export interface Member {
  id: string;
  gym_id: string;
  member_name: string;
  member_id: string; // GYM-101
  phone: string;
  email?: string;
  gender: Gender;
  batch: Batch;
  height?: number; // cm
  weight?: number; // kg
  address?: string;
  portal_token?: string; // Unguessable UUID token for public member portal access
  joining_date: string; // YYYY-MM-DD
  status: MemberStatus;
  notes?: string;
  created_at: string;
  updated_at: string;
  // Computed / joined fields from active membership & payments
  membership_id?: string;
  plan_id?: string;
  plan_name?: string;
  membership_start_date?: string;
  membership_expiry_date?: string;
  total_amount_payable?: number;
  total_amount_paid?: number;
  total_due_amount?: number;
}

export interface Membership {
  id: string;
  gym_id: string;
  member_id: string;
  plan_id?: string;
  plan_name: string;
  start_date: string;
  expiry_date: string;
  status: 'active' | 'expired' | 'renewed' | 'cancelled';
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  gym_id: string;
  member_id: string | null;
  member_name?: string;
  member_phone?: string;
  batch?: Batch;
  plan_name?: string;
  membership_id?: string;
  receipt_number: string; // e.g. GYM-2026-000001
  admission_amount: number;
  membership_fee: number;
  amount_payable: number;
  discount: number;
  amount_paid: number;
  due_amount: number;
  payment_mode: PaymentMode;
  payment_date: string; // ISO string
  type: 'admission' | 'renewal' | 'due_clearance';
  notes?: string;
  created_at: string;
  membership_start_date?: string;
  membership_expiry_date?: string;
}

export interface AttendanceRecord {
  id: string;
  gym_id: string;
  member_id: string;
  member_name?: string;
  member_phone?: string;
  member_batch?: string;
  attendance_date: string; // YYYY-MM-DD
  check_in_time: string; // ISO string
  check_out_time?: string;
  batch?: string;
  notes?: string;
  created_at?: string;
}

export type ExpenseCategory =
  | 'rent'
  | 'equipment'
  | 'salary'
  | 'electricity'
  | 'maintenance'
  | 'supplement'
  | 'marketing'
  | 'other';

export interface Expense {
  id: string;
  gym_id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  payment_mode: 'cash' | 'online' | 'cheque';
  expense_date: string; // YYYY-MM-DD
  notes?: string;
  created_at?: string;
}

export interface WhatsAppTemplate {
  id: string;
  gym_id: string;
  template_key: 'receipt' | 'payment_confirmation' | 'expiry_reminder' | 'expired_notice' | 'due_reminder' | 'renewal_confirmation' | 'inactive_absentee';
  template_name: string;
  template_content: string;
  created_at?: string;
  updated_at?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  type: 'expiry' | 'payment' | 'member' | 'system' | 'renewal' | 'broadcast';
  member_id?: string;
  created_at: string;
  read: boolean;
  metadata?: Record<string, any>;
}

export interface GymStaxNotification {
  id: string;
  gym_id: string;
  title: string;
  message: string;
  type: 'system' | 'expiry' | 'payment' | 'renewal' | 'broadcast';
  read: boolean;
  metadata?: Record<string, any>;
  created_at: string;
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface MemberPortalData {
  member: {
    id: string;
    member_name: string;
    member_id: string;
    masked_phone: string;
    batch: Batch;
    gender: Gender;
    status: MemberStatus;
    joining_date: string;
    plan_name?: string;
    membership_start_date?: string;
    membership_expiry_date?: string;
    total_amount_payable?: number;
    total_amount_paid?: number;
    total_due_amount?: number;
  };
  gym: {
    gym_name: string;
    address: string;
    phone: string;
    upi_id?: string;
  };
  payments: Array<{
    id: string;
    receipt_number: string;
    amount_paid: number;
    payment_mode: PaymentMode;
    payment_date: string;
    type: string;
    membership_start_date?: string;
    membership_expiry_date?: string;
    plan_name?: string;
    due_amount: number;
  }>;
  memberships: Array<{
    id: string;
    plan_name: string;
    start_date: string;
    expiry_date: string;
    status: string;
  }>;
}

export interface AdminGymRecord {
  id: string;
  gym_name: string;
  address?: string;
  phone: string;
  currency_symbol: string;
  created_at: string;
  gym: Gym;
  owner: {
    id: string;
    owner_name: string;
    email: string;
    phone: string;
  };
  subscription: GymStaxSubscription | null;
  effectiveStatus: GymStaxSubscriptionStatus;
  memberCount: number;
  activeMemberCount: number;
  total_members: number;
  active_members: number;
  total_payments: number;
  total_revenue: number;
}

export interface AdminStats {
  total_gyms: number;
  active_gyms: number;
  trial_gyms: number;
  expired_gyms: number;
  suspended_gyms: number;
  total_members: number;
  total_revenue: number;
  totalGyms: number;
  activeGyms: number;
  trialGyms: number;
  expiredGyms: number;
  suspendedGyms: number;
  totalMembers: number;
  totalRevenue: number;
  active_subscriptions?: number;
  expiring_soon_subscriptions?: number;
}

export interface AdminBroadcastLog {
  id: string;
  target: 'all' | 'single';
  gym_id?: string | null;
  gym_name?: string | null;
  owner_name?: string | null;
  title: string;
  message: string;
  type: string;
  recipient_count: number;
  created_at: string;
  updated_at?: string;
  is_edited?: boolean;
}

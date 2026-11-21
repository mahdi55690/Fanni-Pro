// Domain model types for Fanni Pro (All monetary amounts are integers in Halalas: 1 SAR = 100 Halalas)

export type Role = 'technician' | 'owner' | 'admin';
export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'unpaid' | 'split';
export type JobStatus = 'done' | 'pending' | 'returned' | 'cancelled';
export type CommissionBase = 'net_profit' | 'gross_price';
export type CommissionCalcMode = 'on_invoice' | 'on_collected';
export type CommissionRuleType = 'percentage' | 'fixed' | 'tiered';
export type NumeralSystem = 'western' | 'arabic'; // 123 vs ١٢٣
export type ExpenseCategory = 'shop_rent' | 'electricity' | 'tools' | 'parts_stock' | 'tea_coffee' | 'other';
export type ExpensePaidBy = 'shop' | 'technician';

export interface CommissionTier {
  upToHalalas: number | null; // null means above last tier
  percent: number;
}

export interface CommissionRule {
  id: string; // UUID
  shop_id: string;
  name: string;
  base: CommissionBase;
  calc_mode: CommissionCalcMode;
  rule_type: CommissionRuleType;
  percent: number; // e.g. 50 for 50%
  fixed_amount_halalas?: number;
  min_amount_halalas?: number;
  max_amount_halalas?: number;
  tiers?: CommissionTier[];
  is_default: boolean;
  created_at?: string;
}

export type CommissionRuleSnapshot = Omit<CommissionRule, 'shop_id' | 'is_default' | 'created_at'>;

export interface Shop {
  id: string; // UUID
  name: string;
  currency: string; // default 'SAR'
  owner_whatsapp: string; // e.g. '966501234567'
  timezone: string; // 'Asia/Riyadh'
  vat_enabled: boolean;
  vat_percentage: number; // default 15
  hijri_enabled: boolean;
  numeral_system: NumeralSystem;
  pin_hash?: string;
  supabase_url?: string;
  supabase_anon_key?: string;
  daily_template?: string;
  monthly_template?: string;
  created_at: string;
  updated_at: string;
}

export interface User {
  id: string; // UUID
  shop_id: string;
  name: string;
  phone?: string;
  role: Role;
  active: boolean;
  commission_rule_id?: string;
  created_at: string;
}

export type ServiceCategory =
  | 'all'
  | 'accounts_frp'
  | 'flashing_rom'
  | 'network_imei'
  | 'data_recovery'
  | 'ios_repair';

export interface ServiceType {
  id: string; // UUID
  shop_id: string;
  name_ar: string;
  name_en: string;
  category?: ServiceCategory;
  default_price_halalas: number;
  default_parts_cost_halalas: number;
  commission_rule_id?: string;
  icon?: string;
  sort_order: number;
  active: boolean;
  created_at?: string;
}

export type ServerCostPaidBy = 'deduct_first' | 'shop' | 'technician' | 'split';

export interface Job {
  id: string; // UUID
  shop_id: string;
  technician_id: string;
  daily_number: number;
  date: string; // YYYY-MM-DD
  created_at: string;
  updated_at: string;

  // Customer info (PDPL compliant / optional)
  customer_name?: string;
  customer_phone?: string;

  // Device info
  device_brand: string;
  device_model: string;
  imei_or_serial?: string;
  service_type_id: string;
  notes?: string;
  receipt_photo_url?: string;

  // Monetary fields (in Halalas)
  price_charged_halalas: number;
  discount_halalas: number;
  parts_cost_halalas: number;
  other_cost_halalas: number;
  server_cost_halalas?: number; // تكلفة السيرفر والكردت
  server_cost_paid_by?: ServerCostPaidBy; // طريقة احتساب/تحمل تكلفة السيرفر
  amount_paid_halalas: number;
  payment_method: PaymentMethod;

  // Status & Commission
  status: JobStatus;
  commission_rule_snapshot: CommissionRuleSnapshot;
  commission_amount_halalas: number; // Nominal or total calculated
  earned_commission_halalas: number; // Realized immediately
  pending_commission_halalas: number; // Deferred if unpaid in on_collected mode
  shop_share_halalas: number;

  // Integrity & Returns
  locked: boolean;
  return_reason?: string;
  returned_at?: string;
  synced_at?: string;
}

export interface Payment {
  id: string; // UUID
  job_id: string;
  amount_halalas: number;
  method: 'cash' | 'card' | 'transfer';
  date: string;
  created_at: string;
}

export interface Expense {
  id: string; // UUID
  shop_id: string;
  technician_id?: string;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  amount_halalas: number;
  note?: string;
  paid_by: ExpensePaidBy;
  deduct_from_commission: boolean;
  created_at: string;
}

export interface Advance {
  id: string; // UUID
  shop_id: string;
  technician_id: string;
  date: string; // YYYY-MM-DD
  amount_halalas: number;
  note?: string;
  settled: boolean;
  settled_at?: string;
  created_at: string;
}

export interface DailyClose {
  id: string; // UUID
  shop_id: string;
  date: string; // YYYY-MM-DD
  expected_cash_halalas: number;
  counted_cash_halalas: number;
  difference_halalas: number;
  notes?: string;
  closed_by: string; // user_id
  closed_at: string;
  report_shared_at?: string;
}

export interface AuditLog {
  id: string; // UUID
  shop_id: string;
  user_id?: string;
  entity: string;
  entity_id: string;
  action: 'create' | 'update' | 'return' | 'lock' | 'unlock' | 'delete';
  before_json?: Record<string, unknown> | null;
  after_json?: Record<string, unknown> | null;
  reason?: string;
  at: string;
}

export interface SyncQueueItem {
  id: string;
  table: string;
  action: 'insert' | 'update' | 'delete';
  payload: Record<string, unknown>;
  clientTimestamp: number;
  status: 'pending' | 'syncing' | 'failed';
  attempts: number;
  error?: string;
}

export interface AppSettings {
  key: string;
  value: unknown;
}

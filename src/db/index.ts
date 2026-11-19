// Dexie IndexedDB Database Definition for Fanni Pro (Offline-First)

import Dexie, { type EntityTable } from 'dexie';
import type {
  Shop,
  User,
  ServiceType,
  Job,
  Payment,
  Expense,
  Advance,
  DailyClose,
  AuditLog,
  CommissionRule,
  SyncQueueItem,
  AppSettings,
} from '../types';

export class FanniDatabase extends Dexie {
  shops!: EntityTable<Shop, 'id'>;
  users!: EntityTable<User, 'id'>;
  commissionRules!: EntityTable<CommissionRule, 'id'>;
  serviceTypes!: EntityTable<ServiceType, 'id'>;
  jobs!: EntityTable<Job, 'id'>;
  payments!: EntityTable<Payment, 'id'>;
  expenses!: EntityTable<Expense, 'id'>;
  advances!: EntityTable<Advance, 'id'>;
  dailyCloses!: EntityTable<DailyClose, 'id'>;
  auditLogs!: EntityTable<AuditLog, 'id'>;
  syncQueue!: EntityTable<SyncQueueItem, 'id'>;
  settings!: EntityTable<AppSettings, 'key'>;

  constructor() {
    super('FanniProDB');
    this.version(2).stores({
      shops: 'id',
      users: 'id, shop_id, role',
      commissionRules: 'id, shop_id, is_default',
      serviceTypes: 'id, shop_id, active, sort_order',
      jobs: 'id, shop_id, technician_id, date, daily_number, status, payment_method, locked, created_at',
      payments: 'id, job_id, date',
      expenses: 'id, shop_id, date, paid_by',
      advances: 'id, shop_id, technician_id, date, settled',
      dailyCloses: 'id, [shop_id+date], date',
      auditLogs: 'id, shop_id, entity_id, at',
      syncQueue: 'id, clientTimestamp, status',
      settings: 'key',
    });
  }
}

export const db = new FanniDatabase();

// Default seed service types (Common Saudi phone repair services)
export const DEFAULT_SERVICE_TYPES: Omit<ServiceType, 'shop_id'>[] = [
  {
    id: 'srv-flashing',
    name_ar: 'سوفتوير وفلاش وتفليش',
    name_en: 'Flashing & Firmware Installation',
    default_price_halalas: 8000, // 80 SAR
    default_parts_cost_halalas: 0,
    icon: 'Terminal',
    sort_order: 1,
    active: true,
  },
  {
    id: 'srv-os-update',
    name_ar: 'تحديث وترقية النظام',
    name_en: 'OS System Update',
    default_price_halalas: 5000, // 50 SAR
    default_parts_cost_halalas: 0,
    icon: 'RefreshCw',
    sort_order: 2,
    active: true,
  },
  {
    id: 'srv-data-transfer',
    name_ar: 'نقل ونسخ احتياطي للبيانات',
    name_en: 'Data Transfer & Backup',
    default_price_halalas: 6000, // 60 SAR
    default_parts_cost_halalas: 0,
    icon: 'HardDrive',
    sort_order: 3,
    active: true,
  },
  {
    id: 'srv-frp-unlock',
    name_ar: 'تخطي حماية وحسابات (FRP/iCloud)',
    name_en: 'FRP / Account Bypass',
    default_price_halalas: 12000, // 120 SAR
    default_parts_cost_halalas: 2000, // 20 SAR server credit
    icon: 'Unlock',
    sort_order: 4,
    active: true,
  },
  {
    id: 'srv-diagnostics',
    name_ar: 'فحص وتشخيص شامل',
    name_en: 'Full Hardware/Software Diagnostics',
    default_price_halalas: 3000, // 30 SAR
    default_parts_cost_halalas: 0,
    icon: 'Cpu',
    sort_order: 5,
    active: true,
  },
  {
    id: 'srv-screen-replacement',
    name_ar: 'تغيير شاشة أصلية/تجاري',
    name_en: 'Screen Replacement',
    default_price_halalas: 25000, // 250 SAR
    default_parts_cost_halalas: 15000, // 150 SAR screen cost
    icon: 'Smartphone',
    sort_order: 6,
    active: true,
  },
  {
    id: 'srv-battery-replacement',
    name_ar: 'تغيير بطارية',
    name_en: 'Battery Replacement',
    default_price_halalas: 12000, // 120 SAR
    default_parts_cost_halalas: 6000, // 60 SAR battery cost
    icon: 'BatteryCharging',
    sort_order: 7,
    active: true,
  },
  {
    id: 'srv-accessories',
    name_ar: 'بيع إكسسوارات وحماية شاشة',
    name_en: 'Accessories & Screen Protector',
    default_price_halalas: 4000, // 40 SAR
    default_parts_cost_halalas: 1000, // 10 SAR cost
    icon: 'ShoppingBag',
    sort_order: 8,
    active: true,
  },
];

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

// Comprehensive Software & Firmware Services for Mobile Phone Technicians
export const DEFAULT_SERVICE_TYPES: Omit<ServiceType, 'shop_id'>[] = [
  // 1. حسابات وتخطي حماية (Accounts & Protection Bypass)
  {
    id: 'srv-frp-bypass',
    name_ar: 'تخطي حساب جوجل (FRP Bypass)',
    name_en: 'Google Account (FRP) Bypass',
    category: 'accounts_frp',
    default_price_halalas: 10000, // 100 SAR
    default_parts_cost_halalas: 0,
    icon: 'ShieldAlert',
    sort_order: 1,
    active: true,
  },
  {
    id: 'srv-icloud-bypass',
    name_ar: 'تخطي / فك آيكلاود (iCloud Bypass)',
    name_en: 'iCloud Activation Bypass (Hello/Passcode)',
    category: 'accounts_frp',
    default_price_halalas: 15000, // 150 SAR
    default_parts_cost_halalas: 0,
    icon: 'Lock',
    sort_order: 2,
    active: true,
  },
  {
    id: 'srv-mi-account',
    name_ar: 'تخطي حساب شاومي (Mi Account)',
    name_en: 'Xiaomi Mi Account Unlock / EDL',
    category: 'accounts_frp',
    default_price_halalas: 12000, // 120 SAR
    default_parts_cost_halalas: 0,
    icon: 'Key',
    sort_order: 3,
    active: true,
  },
  {
    id: 'srv-mdm-bypass',
    name_ar: 'فك قفل الشركات والمؤسسات (MDM)',
    name_en: 'MDM Remote Management Bypass',
    category: 'accounts_frp',
    default_price_halalas: 14000, // 140 SAR
    default_parts_cost_halalas: 0,
    icon: 'ShieldCheck',
    sort_order: 4,
    active: true,
  },
  {
    id: 'srv-kg-knox-bypass',
    name_ar: 'فك نوكس وأجهزة الأقساط (KG Lock)',
    name_en: 'Knox Guard & KG Locked Bypass',
    category: 'accounts_frp',
    default_price_halalas: 20000, // 200 SAR
    default_parts_cost_halalas: 0,
    icon: 'Layers',
    sort_order: 5,
    active: true,
  },
  {
    id: 'srv-huawei-id',
    name_ar: 'تخطي حساب هواوي (Huawei ID)',
    name_en: 'Huawei ID Bypass / Test Point',
    category: 'accounts_frp',
    default_price_halalas: 12000, // 120 SAR
    default_parts_cost_halalas: 0,
    icon: 'Cpu',
    sort_order: 6,
    active: true,
  },
  {
    id: 'srv-screen-lock-keep-data',
    name_ar: 'فك رمز الشاشة بدون حذف البيانات',
    name_en: 'Screen Lock Removal (Without Data Loss)',
    category: 'accounts_frp',
    default_price_halalas: 12000, // 120 SAR
    default_parts_cost_halalas: 0,
    icon: 'FileCheck',
    sort_order: 7,
    active: true,
  },
  {
    id: 'srv-create-gmail',
    name_ar: 'إنشاء وضبط حساب جيميل (Gmail Account)',
    name_en: 'Create & Setup Google / Gmail Account',
    category: 'accounts_frp',
    default_price_halalas: 3000, // 30 SAR
    default_parts_cost_halalas: 0,
    icon: 'Mail',
    sort_order: 8,
    active: true,
  },
  {
    id: 'srv-create-icloud',
    name_ar: 'إنشاء وتفعيل حساب آيكلاود (Apple ID / iCloud)',
    name_en: 'Create Apple ID & iCloud Account',
    category: 'accounts_frp',
    default_price_halalas: 4000, // 40 SAR
    default_parts_cost_halalas: 0,
    icon: 'Cloud',
    sort_order: 9,
    active: true,
  },
  {
    id: 'srv-install-apps-setup',
    name_ar: 'تنزيل وتشغيل وتحديث البرامج والتطبيقات',
    name_en: 'Download, Install & Setup Apps & Software',
    category: 'flashing_rom',
    default_price_halalas: 3000, // 30 SAR
    default_parts_cost_halalas: 0,
    icon: 'Download',
    sort_order: 10,
    active: true,
  },

  // 2. تفليش ورومات وإحياء الأجهزة (Flashing & Firmware)
  {
    id: 'srv-stock-flashing',
    name_ar: 'سوفتوير وفلاش روم رسمي (Stock ROM)',
    name_en: 'Full Stock Firmware Flashing (Odin/EDL)',
    category: 'flashing_rom',
    default_price_halalas: 8000, // 80 SAR
    default_parts_cost_halalas: 0,
    icon: 'Terminal',
    sort_order: 11,
    active: true,
  },
  {
    id: 'srv-bootloop-fix',
    name_ar: 'إصلاح التعليق على الشعار والريستارت',
    name_en: 'Fix Bootloop & Hanging on Logo',
    category: 'flashing_rom',
    default_price_halalas: 9000, // 90 SAR
    default_parts_cost_halalas: 0,
    icon: 'RotateCcw',
    sort_order: 12,
    active: true,
  },
  {
    id: 'srv-unbrick-edl',
    name_ar: 'إصلاح الموت المفاجئ والطوارئ (Unbrick/EDL)',
    name_en: 'Dead Boot Repair / Test Point Emergency',
    category: 'flashing_rom',
    default_price_halalas: 15000, // 150 SAR
    default_parts_cost_halalas: 0,
    icon: 'Zap',
    sort_order: 13,
    active: true,
  },
  {
    id: 'srv-os-update-patch',
    name_ar: 'تحديث وترقية النظام الرسمي (OS Update)',
    name_en: 'Official OS System Update & Security Patch',
    category: 'flashing_rom',
    default_price_halalas: 5000, // 50 SAR
    default_parts_cost_halalas: 0,
    icon: 'RefreshCw',
    sort_order: 14,
    active: true,
  },
  {
    id: 'srv-downgrade-os',
    name_ar: 'تنزيل إصدار النظام (Downgrade)',
    name_en: 'OS Version Downgrade (Android / iOS)',
    category: 'flashing_rom',
    default_price_halalas: 8000, // 80 SAR
    default_parts_cost_halalas: 0,
    icon: 'Download',
    sort_order: 15,
    active: true,
  },
  {
    id: 'srv-csc-arabization',
    name_ar: 'تعريب وتغيير التوجيه (CSC / Arabic)',
    name_en: 'CSC Region Change & Arabization',
    category: 'flashing_rom',
    default_price_halalas: 6000, // 60 SAR
    default_parts_cost_halalas: 0,
    icon: 'Globe',
    sort_order: 16,
    active: true,
  },

  // 3. شبكة وتشفير وسيريال (Network & IMEI Unlock)
  {
    id: 'srv-carrier-unlock',
    name_ar: 'فك قفل الشبكة الدولي (Carrier Unlock)',
    name_en: 'SIM Network Carrier / Region Unlock',
    category: 'network_imei',
    default_price_halalas: 12000, // 120 SAR
    default_parts_cost_halalas: 0,
    icon: 'Wifi',
    sort_order: 17,
    active: true,
  },
  {
    id: 'srv-imei-baseband-repair',
    name_ar: 'إصلاح السيريال والشبكة (IMEI / Baseband)',
    name_en: 'IMEI Repair & Null Baseband Fix',
    category: 'network_imei',
    default_price_halalas: 16000, // 160 SAR
    default_parts_cost_halalas: 0,
    icon: 'Smartphone',
    sort_order: 18,
    active: true,
  },
  {
    id: 'srv-qcn-cert-write',
    name_ar: 'إصلاح التغطية وملفات المودم (Cert/QCN)',
    name_en: 'Write QCN / Cert / NVRAM Modem Files',
    category: 'network_imei',
    default_price_halalas: 10000, // 100 SAR
    default_parts_cost_halalas: 0,
    icon: 'Signal',
    sort_order: 19,
    active: true,
  },
  {
    id: 'srv-imei-icloud-check',
    name_ar: 'فحص وتدقيق السيريال والآيكلاود (Check)',
    name_en: 'IMEI / Clean / Blacklist / iCloud Status Check',
    category: 'network_imei',
    default_price_halalas: 2000, // 20 SAR
    default_parts_cost_halalas: 0,
    icon: 'Search',
    sort_order: 20,
    active: true,
  },

  // 4. أخطاء آيفون والريكفري (iOS & Recovery Repair)
  {
    id: 'srv-itunes-restore-error',
    name_ar: 'إصلاح أخطاء ريستور الآيفون (Error 4013/9)',
    name_en: 'iTunes / 3uTools Restore Errors Fix',
    category: 'ios_repair',
    default_price_halalas: 10000, // 100 SAR
    default_parts_cost_halalas: 0,
    icon: 'Laptop',
    sort_order: 21,
    active: true,
  },
  {
    id: 'srv-recovery-dfu-exit',
    name_ar: 'إخراج من وضع الريكفري / DFU Loop',
    name_en: 'Exit Recovery Mode / DFU Loop Fix',
    category: 'ios_repair',
    default_price_halalas: 5000, // 50 SAR
    default_parts_cost_halalas: 0,
    icon: 'AlertTriangle',
    sort_order: 22,
    active: true,
  },
  {
    id: 'srv-root-jailbreak',
    name_ar: 'عمل روت / جيلبريك (Root & Magisk)',
    name_en: 'Rooting / Magisk / KernelSU / Jailbreak',
    category: 'ios_repair',
    default_price_halalas: 9000, // 90 SAR
    default_parts_cost_halalas: 0,
    icon: 'Unlock',
    sort_order: 23,
    active: true,
  },

  // 5. نقل ونسخ واسترجاع البيانات (Data Transfer & Recovery)
  {
    id: 'srv-full-data-transfer',
    name_ar: 'نقل شامل للبيانات والواتساب (Transfer)',
    name_en: 'Full Data & WhatsApp Transfer (iOS ⇄ Android)',
    category: 'data_recovery',
    default_price_halalas: 7000, // 70 SAR
    default_parts_cost_halalas: 0,
    icon: 'HardDrive',
    sort_order: 24,
    active: true,
  },
  {
    id: 'srv-data-recovery',
    name_ar: 'استرجاع البيانات والملفات المحذوفة',
    name_en: 'Deep Deleted Data & Photos Recovery',
    category: 'data_recovery',
    default_price_halalas: 12000, // 120 SAR
    default_parts_cost_halalas: 0,
    icon: 'Database',
    sort_order: 25,
    active: true,
  },
  {
    id: 'srv-read-dump-firmware',
    name_ar: 'سحب وقراءة دامب الفلاشة (Full Dump)',
    name_en: 'Full ROM Dump Extraction / Backup Read',
    category: 'data_recovery',
    default_price_halalas: 7000, // 70 SAR
    default_parts_cost_halalas: 0,
    icon: 'Save',
    sort_order: 26,
    active: true,
  },
];

/**
 * Upgrades or populates shop services with the comprehensive 26 software services.
 * Preserves custom prices on existing software services and deactivates legacy hardware ones safely without breaking FK links.
 */
export async function upgradeToSoftwareServices(shopId: string): Promise<ServiceType[]> {
  const existing = await db.serviceTypes.where('shop_id').equals(shopId).toArray();
  const existingMap = new Map(existing.map((s) => [s.id, s]));
  const now = new Date().toISOString();

  const newServices: ServiceType[] = DEFAULT_SERVICE_TYPES.map((s, idx) => {
    const prev = existingMap.get(s.id);
    return {
      ...s,
      shop_id: shopId,
      default_price_halalas: prev ? prev.default_price_halalas : s.default_price_halalas,
      default_parts_cost_halalas: 0,
      active: prev ? prev.active : s.active,
      sort_order: idx + 1,
      created_at: prev?.created_at || now,
    };
  });

  // Deactivate legacy hardware or numbered services rather than deleting them (safe for foreign keys)
  const defaultIds = new Set(DEFAULT_SERVICE_TYPES.map((s) => s.id));
  const legacyToDeactivate: ServiceType[] = existing
    .filter((s) => !defaultIds.has(s.id) && (s.active || (s.default_parts_cost_halalas || 0) > 0))
    .map((s) => ({ ...s, active: false, default_parts_cost_halalas: 0 }));

  const allToPersist = [...newServices, ...legacyToDeactivate];

  await db.transaction('rw', db.serviceTypes, async () => {
    await db.serviceTypes.bulkPut(allToPersist);
  });

  return allToPersist;
}

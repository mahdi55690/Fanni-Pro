// App Context & State Provider for Fanni Pro
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { db, DEFAULT_SERVICE_TYPES, upgradeToSoftwareServices } from '../db';
import { loadDemoData } from '../db/demoData';
import { snapshotRule } from '../utils/commission';
import { syncEngine } from '../services/syncEngine';
import { isSupabaseConfigured, saveSupabaseCredentials } from '../lib/supabase';
import type { Shop, User, CommissionRule, ServiceType } from '../types';
import { useLiveQuery } from 'dexie-react-hooks';

interface AppContextType {
  shop: Shop | null;
  currentUser: User | null;
  defaultRule: CommissionRule | null;
  serviceTypes: ServiceType[];
  isLoading: boolean;
  isOnboarded: boolean;
  completeOnboarding: (
    shopData: Partial<Shop>,
    userData: { name: string; phone?: string },
    ruleData: Partial<CommissionRule>,
    loadDemo: boolean
  ) => Promise<void>;
  updateShop: (updates: Partial<Shop>) => Promise<void>;
  refreshState: () => Promise<void>;
  upgradeServices: () => Promise<void>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const generateEntityId = (prefix: string) =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? `${prefix}-${crypto.randomUUID()}`
    : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoading, setIsLoading] = useState(true);

  // Live queries for reactive state
  const shops = useLiveQuery(() => db.shops.toArray());
  const users = useLiveQuery(() => db.users.toArray());
  const rules = useLiveQuery(() => db.commissionRules.toArray());
  const serviceTypes = useLiveQuery(() => db.serviceTypes.orderBy('sort_order').toArray()) || [];

  const shop = shops && shops.length > 0 ? shops[0] : null;
  const currentUser = users && users.length > 0 ? users[0] : null;
  const defaultRule = rules && rules.length > 0 ? rules.find(r => r.is_default) || rules[0] : null;

  const isOnboarded = Boolean(shop && currentUser && defaultRule);

  useEffect(() => {
    if (shops !== undefined && users !== undefined && rules !== undefined) {
      setIsLoading(false);
    }
  }, [shops, users, rules]);

  // Request persistent storage in browser so IndexedDB is never evicted by OS
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
      navigator.storage.persist().catch(() => {});
    }
  }, []);

  // Restore shop profile from localStorage backup if IndexedDB is ever empty
  useEffect(() => {
    async function restoreFromLocalStorage() {
      if (shops && shops.length === 0) {
        const savedName = localStorage.getItem('fanni_shop_name');
        const savedPhone = localStorage.getItem('fanni_owner_whatsapp');
        const savedTech = localStorage.getItem('fanni_tech_name');
        const savedShopId = localStorage.getItem('fanni_shop_id') || generateEntityId('shop');
        const savedUserId = generateEntityId('user');
        const savedRuleId = generateEntityId('rule');

        if (savedName) {
          const restoredShop: Shop = {
            id: savedShopId,
            name: savedName,
            currency: 'SAR',
            owner_whatsapp: savedPhone || '',
            timezone: 'Asia/Riyadh',
            vat_enabled: false,
            vat_percentage: 15,
            hijri_enabled: true,
            numeral_system: 'western',
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          const restoredUser: User = {
            id: savedUserId,
            shop_id: savedShopId,
            name: savedTech || 'فني الصيانة',
            role: 'technician',
            active: true,
            created_at: new Date().toISOString(),
          };
          const restoredRule: CommissionRule = {
            id: savedRuleId,
            shop_id: savedShopId,
            name: '50% من صافي الربح',
            base: 'net_profit',
            calc_mode: 'on_collected',
            rule_type: 'percentage',
            percent: 50,
            is_default: true,
            created_at: new Date().toISOString(),
          };
          await db.transaction('rw', [db.shops, db.users, db.commissionRules], async () => {
            await db.shops.put(restoredShop);
            await db.users.put(restoredUser);
            await db.commissionRules.put(restoredRule);
          });
          await syncEngine.enqueueChange('shops', 'insert', restoredShop as unknown as Record<string, unknown>);
          await syncEngine.enqueueChange('users', 'insert', restoredUser as unknown as Record<string, unknown>);
          await syncEngine.enqueueChange('commission_rules', 'insert', restoredRule as unknown as Record<string, unknown>);
        }
      }
    }
    restoreFromLocalStorage();
  }, [shops]);

  // Auto-heal missing user or rule if shop exists
  useEffect(() => {
    async function autoHeal() {
      if (shop && (!currentUser || !defaultRule)) {
        if (!currentUser) {
          const newUser: User = {
            id: generateEntityId('user'),
            shop_id: shop.id,
            name: localStorage.getItem('fanni_tech_name') || 'فني الصيانة',
            role: 'technician',
            active: true,
            created_at: new Date().toISOString(),
          };
          await db.users.put(newUser);
          await syncEngine.enqueueChange('users', 'insert', newUser as unknown as Record<string, unknown>);
        }
        if (!defaultRule) {
          const newRule: CommissionRule = {
            id: generateEntityId('rule'),
            shop_id: shop.id,
            name: '50% من صافي الربح',
            base: 'net_profit',
            calc_mode: 'on_collected',
            rule_type: 'percentage',
            percent: 50,
            is_default: true,
            created_at: new Date().toISOString(),
          };
          await db.commissionRules.put(newRule);
          await syncEngine.enqueueChange('commission_rules', 'insert', newRule as unknown as Record<string, unknown>);
        }
      }
    }
    autoHeal();
  }, [shop, currentUser, defaultRule]);

  // Restore Supabase credentials from local shop entity if localStorage was cleared
  useEffect(() => {
    if (shop?.supabase_url && shop?.supabase_anon_key && !isSupabaseConfigured()) {
      saveSupabaseCredentials(shop.supabase_url, shop.supabase_anon_key);
      syncEngine.recheckState();
    }
  }, [shop]);

  useEffect(() => {
    if (shop?.id) {
      if (isSupabaseConfigured()) {
        syncEngine.subscribeToRealtime(shop.id);
        // On app startup, immediately process queued changes AND pull latest cloud updates
        syncEngine.processQueue().then(() => {
          return syncEngine.pullRemoteChanges(shop.id);
        }).catch((err) => {
          console.warn('Initial cloud sync check:', err);
        });
      }
    } else if (isSupabaseConfigured()) {
      // Local DB is empty, but Supabase is configured: try to download existing shop
      syncEngine.pullRemoteShop().catch((err) => {
        console.warn('Initial shop pull error:', err);
      });
    }
    return () => {
      syncEngine.unsubscribeFromRealtime();
    };
  }, [shop?.id]);

  const upgradedShopRef = useRef<string | null>(null);

  // Automatically upgrade older services to the comprehensive 26 software services and zero-out any old parts costs
  useEffect(() => {
    if (shop?.id && serviceTypes.length > 0 && upgradedShopRef.current !== shop.id) {
      const hasHardware = serviceTypes.some((s) => s.id === 'srv-screen-replacement' || s.id === 'srv-battery-replacement');
      const hasOldPartsCosts = serviceTypes.some((s) => (s.default_parts_cost_halalas || 0) > 0);
      const isMissingNewServices = !serviceTypes.some((s) => s.id === 'srv-create-gmail' || s.id === 'srv-create-icloud' || s.id === 'srv-install-apps-setup');

      if (hasHardware || hasOldPartsCosts || isMissingNewServices || serviceTypes.length < DEFAULT_SERVICE_TYPES.length) {
        upgradedShopRef.current = shop.id;
        upgradeToSoftwareServices(shop.id)
          .then(async (updated) => {
            for (const srv of updated) {
              await syncEngine.enqueueChange('service_types', 'update', srv as unknown as Record<string, unknown>);
            }
          })
          .catch((err) => console.error('Error upgrading software services:', err));
      } else {
        upgradedShopRef.current = shop.id;
      }
    }
  }, [shop?.id, serviceTypes]);

  const completeOnboarding = async (
    shopData: Partial<Shop>,
    userData: { name: string; phone?: string },
    ruleData: Partial<CommissionRule>,
    loadDemo: boolean
  ) => {
    const shopId = generateEntityId('shop');
    const userId = generateEntityId('user');
    const ruleId = generateEntityId('rule');

    const newShop: Shop = {
      id: shopId,
      name: shopData.name || 'محل صيانة الجوالات',
      currency: 'SAR',
      owner_whatsapp: shopData.owner_whatsapp || '',
      timezone: 'Asia/Riyadh',
      vat_enabled: shopData.vat_enabled || false,
      vat_percentage: 15,
      hijri_enabled: shopData.hijri_enabled || false,
      numeral_system: shopData.numeral_system || 'western',
      daily_template: shopData.daily_template,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    const newUser: User = {
      id: userId,
      shop_id: shopId,
      name: userData.name || 'فني الصيانة',
      phone: userData.phone,
      role: 'technician',
      active: true,
      created_at: new Date().toISOString(),
    };

    const newRule: CommissionRule = {
      id: ruleId,
      shop_id: shopId,
      name: ruleData.name || 'النسبة الافتراضية',
      base: ruleData.base || 'net_profit',
      calc_mode: ruleData.calc_mode || 'on_collected',
      rule_type: 'percentage',
      percent: ruleData.percent !== undefined ? ruleData.percent : 50,
      is_default: true,
      created_at: new Date().toISOString(),
    };

    // Pre-seed service types using canonical IDs so presets & upgrades stay consistent
    const shopServices: ServiceType[] = DEFAULT_SERVICE_TYPES.map((s, idx) => ({
      ...s,
      id: s.id,
      shop_id: shopId,
      sort_order: idx + 1,
      commission_rule_id: ruleId,
      created_at: new Date().toISOString(),
    }));

    await db.transaction('rw', [db.shops, db.users, db.commissionRules, db.serviceTypes], async () => {
      await db.shops.put(newShop);
      await db.users.put(newUser);
      await db.commissionRules.put(newRule);
      await db.serviceTypes.bulkPut(shopServices);
    });

    // Enqueue parent records in FK order so cloud sync succeeds immediately
    await syncEngine.enqueueChange('shops', 'insert', newShop as unknown as Record<string, unknown>);
    await syncEngine.enqueueChange('users', 'insert', newUser as unknown as Record<string, unknown>);
    await syncEngine.enqueueChange('commission_rules', 'insert', newRule as unknown as Record<string, unknown>);
    for (const srv of shopServices) {
      await syncEngine.enqueueChange('service_types', 'insert', srv as unknown as Record<string, unknown>);
    }

    // Permanent localStorage fail-safe
    if (typeof window !== 'undefined') {
      localStorage.setItem('fanni_shop_id', shopId);
      localStorage.setItem('fanni_shop_name', newShop.name);
      localStorage.setItem('fanni_owner_whatsapp', newShop.owner_whatsapp);
      localStorage.setItem('fanni_tech_name', newUser.name);
      localStorage.setItem('fanni_is_onboarded', 'true');
    }

    if (loadDemo) {
      await loadDemoData(shopId, userId, snapshotRule(newRule));
    }
  };

  const updateShop = async (updates: Partial<Shop>) => {
    if (!shop) return;
    const updated: Shop = {
      ...shop,
      ...updates,
      updated_at: new Date().toISOString(),
    };
    await db.shops.put(updated);

    // Keep localStorage in sync as permanent backup
    if (typeof window !== 'undefined') {
      if (updated.name) localStorage.setItem('fanni_shop_name', updated.name);
      if (updated.owner_whatsapp) localStorage.setItem('fanni_owner_whatsapp', updated.owner_whatsapp);
    }

    // Enqueue cloud sync
    await syncEngine.enqueueChange('shops', 'update', updated as unknown as Record<string, unknown>);
  };

  const upgradeServices = async () => {
    if (!shop?.id) return;
    const updated = await upgradeToSoftwareServices(shop.id);
    for (const srv of updated) {
      await syncEngine.enqueueChange('service_types', 'update', srv as unknown as Record<string, unknown>);
    }
  };

  const refreshState = async () => {
    // dexie useLiveQuery automatically updates reactive state
  };

  return (
    <AppContext.Provider
      value={{
        shop,
        currentUser,
        defaultRule,
        serviceTypes,
        isLoading,
        isOnboarded,
        completeOnboarding,
        updateShop,
        refreshState,
        upgradeServices,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};

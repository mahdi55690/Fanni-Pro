import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const STORAGE_KEY_URL = 'fanni_supabase_url';
const STORAGE_KEY_ANON = 'fanni_supabase_anon_key';
const STORAGE_KEY_DISABLED = 'fanni_supabase_disabled';

const inMemoryStore: Record<string, string> = {};

function getStorageItem(key: string): string | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      return globalThis.localStorage.getItem(key);
    }
  } catch {}
  return inMemoryStore[key] || null;
}

function setStorageItem(key: string, val: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, val);
    } else if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      globalThis.localStorage.setItem(key, val);
    }
  } catch {}
  inMemoryStore[key] = val;
}

function removeStorageItem(key: string): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    } else if (typeof globalThis !== 'undefined' && globalThis.localStorage) {
      globalThis.localStorage.removeItem(key);
    }
  } catch {}
  delete inMemoryStore[key];
}

export function getSupabaseCredentials(): { url: string; anonKey: string } {
  // If explicitly disabled/disconnected, do not fallback to Vite env variables
  const isDisabled = getStorageItem(STORAGE_KEY_DISABLED) === 'true';
  if (isDisabled) {
    return { url: '', anonKey: '' };
  }

  // Check localStorage first (runtime UI config), then fallback to Vite env variables
  const localUrl = getStorageItem(STORAGE_KEY_URL);
  const localKey = getStorageItem(STORAGE_KEY_ANON);

  const envUrl = import.meta.env.VITE_SUPABASE_URL || '';
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

  const url = (localUrl || envUrl).trim();
  const anonKey = (localKey || envKey).trim();

  return { url, anonKey };
}

export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = getSupabaseCredentials();
  return Boolean(
    url &&
    anonKey &&
    url.startsWith('https://') &&
    !url.includes('your-project') &&
    anonKey.length > 20
  );
}

export function saveSupabaseCredentials(url: string, anonKey: string): void {
  removeStorageItem(STORAGE_KEY_DISABLED);
  if (url.trim()) {
    setStorageItem(STORAGE_KEY_URL, url.trim());
  } else {
    removeStorageItem(STORAGE_KEY_URL);
  }
  if (anonKey.trim()) {
    setStorageItem(STORAGE_KEY_ANON, anonKey.trim());
  } else {
    removeStorageItem(STORAGE_KEY_ANON);
  }
  _supabaseClient = null;
}

export function clearSupabaseCredentials(): void {
  setStorageItem(STORAGE_KEY_DISABLED, 'true');
  removeStorageItem(STORAGE_KEY_URL);
  removeStorageItem(STORAGE_KEY_ANON);
  _supabaseClient = null;
}

let _supabaseClient: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) {
    return null;
  }
  if (!_supabaseClient) {
    const { url, anonKey } = getSupabaseCredentials();
    _supabaseClient = createClient(url, anonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    });
  }
  return _supabaseClient;
}

export interface ConnectionTestResult {
  success: boolean;
  message: string;
  latencyMs?: number;
}

export async function testSupabaseConnection(): Promise<ConnectionTestResult> {
  if (!isSupabaseConfigured()) {
    return {
      success: false,
      message: 'بيانات الاتصال بـ Supabase غير مكتملة. يرجى إدخال عنوان المشروع ومفتاح Anon Key.',
    };
  }

  const client = getSupabaseClient();
  if (!client) {
    return {
      success: false,
      message: 'تعذر إنشاء عميل Supabase. يرجى التحقق من صحة الرابط.',
    };
  }

  const startTime = performance.now();
  try {
    // Attempt a light query to verify database and table access
    const { error } = await client.from('shops').select('id').limit(1);
    const latencyMs = Math.round(performance.now() - startTime);

    if (error) {
      // If table doesn't exist yet or permission denied, report clearly
      return {
        success: false,
        message: `خطأ في الاتصال بقاعدة البيانات: ${error.message}`,
        latencyMs,
      };
    }

    return {
      success: true,
      message: `تم الاتصال بالسحابة بنجاح! زمن الاستجابة: ${latencyMs} ملي ثانية`,
      latencyMs,
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - startTime);
    return {
      success: false,
      message: `فشل الاتصال: ${(err as Error).message || 'تأكد من اتصال الإنترنت وصحة الرابط.'}`,
      latencyMs,
    };
  }
}

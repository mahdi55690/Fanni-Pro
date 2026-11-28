// Bi-Directional Offline-First Sync Engine for Fanni Pro
// Synchronizes Dexie IndexedDB with Supabase PostgreSQL via an idempotent queue

import { db } from '../db';
import { getSupabaseClient, isSupabaseConfigured } from '../lib/supabase';
import type { SyncQueueItem } from '../types';

export type SyncStatusType = 'synced' | 'syncing' | 'offline' | 'error' | 'unconfigured';

export interface SyncEngineState {
  status: SyncStatusType;
  pendingCount: number;
  lastSyncAt: string | null;
  error: string | null;
  isOnline: boolean;
}

type SyncListener = (state: SyncEngineState) => void;

class SyncEngine {
  private isProcessing = false;
  private listeners: Set<SyncListener> = new Set();
  private lastSyncAt: string | null = null;
  private error: string | null = null;
  private realtimeChannel: ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>['channel']> | null = null;
  private activeShopId: string | null = null;
  private syncIntervalId: ReturnType<typeof setInterval> | null = null;
  private visibilityHandler: (() => void) | null = null;

  private lastTimestamp = 0;

  constructor() {
    this.lastSyncAt = typeof window !== 'undefined' ? localStorage.getItem('fanni_last_sync_at') : null;
    this.setupNetworkListeners();
  }

  private getNextTimestamp(): number {
    const now = Date.now();
    this.lastTimestamp = now > this.lastTimestamp ? now : this.lastTimestamp + 1;
    return this.lastTimestamp;
  }

  /**
   * Strips client-only fields so PostgreSQL / PostgREST never rejects unknown columns.
   */
  private sanitizePayload(table: string, payload: Record<string, unknown>): Record<string, unknown> {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(payload)) {
      if (v === undefined) continue;
      if (table === 'shops' && (k === 'supabase_url' || k === 'supabase_anon_key')) continue;
      if (table === 'users' && k === 'commission_rule_id') continue;
      clean[k] = v;
    }
    return clean;
  }

  private setupNetworkListeners() {
    if (typeof window === 'undefined') return;

    window.addEventListener('online', () => {
      this.notifyListeners();
      this.retryFailedItems()
        .then(() => (this.activeShopId ? this.pullRemoteChanges(this.activeShopId) : undefined))
        .catch(() => {});
    });

    window.addEventListener('offline', () => {
      this.notifyListeners();
    });
  }

  public subscribe(listener: SyncListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notifyListeners() {
    const state = this.getState();
    this.listeners.forEach((listener) => {
      try {
        listener(state);
      } catch (err) {
        console.error('Error in sync listener:', err);
      }
    });
  }

  public getState(): SyncEngineState {
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
    const isConfigured = isSupabaseConfigured();

    let status: SyncStatusType = 'synced';
    if (!isConfigured) {
      status = 'unconfigured';
    } else if (!isOnline) {
      status = 'offline';
    } else if (this.isProcessing) {
      status = 'syncing';
    } else if (this.error) {
      status = 'error';
    }

    return {
      status,
      pendingCount: 0, // updated asynchronously
      lastSyncAt: this.lastSyncAt,
      error: this.error,
      isOnline,
    };
  }

  /**
   * Enqueue a local database change to be pushed to Supabase
   */
  public async enqueueChange(
    table: string,
    action: 'insert' | 'update' | 'delete',
    payload: Record<string, unknown>
  ): Promise<void> {
    const ts = this.getNextTimestamp();
    const queueItem: SyncQueueItem = {
      id: `sync-${ts}-${Math.random().toString(36).substring(2, 7)}`,
      table,
      action,
      payload,
      clientTimestamp: ts,
      status: 'pending',
      attempts: 0,
    };

    await db.syncQueue.put(queueItem);
    this.notifyListeners();

    // Trigger process in background if online
    if (typeof navigator !== 'undefined' && navigator.onLine && isSupabaseConfigured()) {
      this.processQueue().catch((err) => {
        console.warn('Background sync failed:', err);
      });
    }
  }

  /**
   * Process all pending items in the sync queue
   */
  public async processQueue(): Promise<{ syncedCount: number; errors: number }> {
    if (this.isProcessing) {
      return { syncedCount: 0, errors: 0 };
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.notifyListeners();
      return { syncedCount: 0, errors: 0 };
    }

    if (!isSupabaseConfigured()) {
      this.notifyListeners();
      return { syncedCount: 0, errors: 0 };
    }

    const client = getSupabaseClient();
    if (!client) {
      return { syncedCount: 0, errors: 0 };
    }

    this.isProcessing = true;
    this.error = null;
    this.notifyListeners();

    let syncedCount = 0;
    let errors = 0;

    try {
      const pendingItems = await db.syncQueue
        .filter((item) => item.status === 'pending' || (item.status === 'failed' && item.attempts < 5))
        .toArray();
      pendingItems.sort((a, b) => a.clientTimestamp - b.clientTimestamp);

      for (const item of pendingItems) {
        try {
          const { table, action, payload } = item;

          if (action === 'insert' || action === 'update') {
            const cleanPayload = this.sanitizePayload(table, payload);
            const { error: upsertError } = await client
              .from(table)
              .upsert(cleanPayload, { onConflict: 'id' });

            if (upsertError) {
              throw upsertError;
            }
          } else if (action === 'delete') {
            const idToDelete = (payload.id as string) || item.id;
            const { error: deleteError } = await client
              .from(table)
              .delete()
              .eq('id', idToDelete);

            if (deleteError) {
              throw deleteError;
            }
          }

          // Successfully synchronized: remove from queue
          await db.syncQueue.delete(item.id);
          syncedCount++;
        } catch (itemErr) {
          errors++;
          console.error(`Sync error on item ${item.id} (${item.table}):`, itemErr);
          await db.syncQueue.update(item.id, {
            status: 'failed',
            attempts: item.attempts + 1,
            error: (itemErr as Error).message || String(itemErr),
          });
        }
      }

      const now = new Date().toISOString();
      this.lastSyncAt = now;
      if (typeof window !== 'undefined') {
        localStorage.setItem('fanni_last_sync_at', now);
      }
    } catch (err) {
      this.error = (err as Error).message || 'فشلت عملية المزامنة';
    } finally {
      this.isProcessing = false;
      this.notifyListeners();
    }

    return { syncedCount, errors };
  }

  /**
   * Pull latest changes from Supabase down into local Dexie database
   */
  public async pullRemoteChanges(shopId: string): Promise<{ pulledCount: number }> {
    if (!isSupabaseConfigured() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { pulledCount: 0 };
    }

    const client = getSupabaseClient();
    if (!client || !shopId) {
      return { pulledCount: 0 };
    }

    let pulledCount = 0;

    try {
      // Get all locally pending changes in outbox queue to prevent overwriting un-synced edits
      const pendingQueue = await db.syncQueue
        .where('status')
        .equals('pending')
        .toArray();

      const pendingIdsByTable = new Map<string, Set<string>>();
      for (const item of pendingQueue) {
        if (!pendingIdsByTable.has(item.table)) {
          pendingIdsByTable.set(item.table, new Set());
        }
        const recordId = (item.payload?.id as string) || item.id;
        if (recordId) {
          pendingIdsByTable.get(item.table)!.add(recordId);
        }
      }

      // Pull recent jobs
      const { data: remoteJobs, error: jobsError } = await client
        .from('jobs')
        .select('*')
        .eq('shop_id', shopId)
        .order('created_at', { ascending: false })
        .limit(100);

      if (!jobsError && remoteJobs && remoteJobs.length > 0) {
        const pendingJobs = pendingIdsByTable.get('jobs') || new Set();
        const safeJobs = remoteJobs.filter((j) => !pendingJobs.has(j.id));
        if (safeJobs.length > 0) {
          await db.jobs.bulkPut(safeJobs);
          pulledCount += safeJobs.length;
        }

        // Pull payments linked to pulled jobs
        const jobIds = remoteJobs.map((j) => j.id);
        const { data: remotePayments, error: payError } = await client
          .from('payments')
          .select('*')
          .in('job_id', jobIds);

        if (!payError && remotePayments && remotePayments.length > 0) {
          const pendingPayments = pendingIdsByTable.get('payments') || new Set();
          const safePayments = remotePayments
            .filter((p) => !pendingPayments.has(p.id))
            .map((p) => ({
              ...p,
              date: typeof p.date === 'string' ? p.date.slice(0, 10) : String(p.date || ''),
            }));
          if (safePayments.length > 0) {
            await db.payments.bulkPut(safePayments);
            pulledCount += safePayments.length;
          }
        }
      }

      // Pull expenses
      const { data: remoteExpenses, error: expError } = await client
        .from('expenses')
        .select('*')
        .eq('shop_id', shopId)
        .limit(100);

      if (!expError && remoteExpenses && remoteExpenses.length > 0) {
        const pendingExpenses = pendingIdsByTable.get('expenses') || new Set();
        const safeExpenses = remoteExpenses.filter((e) => !pendingExpenses.has(e.id));
        if (safeExpenses.length > 0) {
          await db.expenses.bulkPut(safeExpenses);
          pulledCount += safeExpenses.length;
        }
      }

      // Pull advances
      const { data: remoteAdvances, error: advError } = await client
        .from('advances')
        .select('*')
        .eq('shop_id', shopId)
        .limit(100);

      if (!advError && remoteAdvances && remoteAdvances.length > 0) {
        const pendingAdvances = pendingIdsByTable.get('advances') || new Set();
        const safeAdvances = remoteAdvances.filter((a) => !pendingAdvances.has(a.id));
        if (safeAdvances.length > 0) {
          await db.advances.bulkPut(safeAdvances);
          pulledCount += safeAdvances.length;
        }
      }

      // Pull daily closes
      const { data: remoteCloses, error: closeError } = await client
        .from('daily_closes')
        .select('*')
        .eq('shop_id', shopId)
        .limit(50);

      if (!closeError && remoteCloses && remoteCloses.length > 0) {
        const pendingCloses = pendingIdsByTable.get('daily_closes') || new Set();
        const safeCloses = remoteCloses.filter((c) => !pendingCloses.has(c.id));
        if (safeCloses.length > 0) {
          await db.dailyCloses.bulkPut(safeCloses);
          pulledCount += safeCloses.length;
        }
      }

      // Pull service types
      const { data: remoteServices } = await client
        .from('service_types')
        .select('*')
        .eq('shop_id', shopId);
      if (remoteServices && remoteServices.length > 0) {
        await db.serviceTypes.bulkPut(remoteServices);
      }

      const now = new Date().toISOString();
      this.lastSyncAt = now;
      if (typeof window !== 'undefined') {
        localStorage.setItem('fanni_last_sync_at', now);
      }
      this.notifyListeners();
    } catch (err) {
      console.error('Error pulling remote changes:', err);
    }

    return { pulledCount };
  }

  /**
   * Pull entire shop configuration (shop, users, rules, services) if local DB is empty
   */
  public async pullRemoteShop(): Promise<boolean> {
    if (!isSupabaseConfigured() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return false;
    }
    const client = getSupabaseClient();
    if (!client) return false;

    try {
      const { data: remoteShops, error: shopErr } = await client.from('shops').select('*').limit(1);
      if (shopErr || !remoteShops || remoteShops.length === 0) return false;

      const shop = remoteShops[0];
      await db.shops.put(shop);

      const [usersRes, rulesRes, servicesRes] = await Promise.all([
        client.from('users').select('*').eq('shop_id', shop.id),
        client.from('commission_rules').select('*').eq('shop_id', shop.id),
        client.from('service_types').select('*').eq('shop_id', shop.id),
      ]);

      if (usersRes.data && usersRes.data.length > 0) {
        await db.users.bulkPut(usersRes.data);
      }
      if (rulesRes.data && rulesRes.data.length > 0) {
        await db.commissionRules.bulkPut(rulesRes.data);
      }
      if (servicesRes.data && servicesRes.data.length > 0) {
        await db.serviceTypes.bulkPut(servicesRes.data);
      }

      await this.pullRemoteChanges(shop.id);
      return true;
    } catch (err) {
      console.error('Error pulling remote shop:', err);
      return false;
    }
  }

  public recheckState(): void {
    this.notifyListeners();
  }

  /**
   * Pushes all local shop records to Supabase in dependency order so an existing local DB bootstraps cleanly.
   */
  public async pushAllLocalData(shopId: string): Promise<{ syncedCount: number; errors: number }> {
    if (!isSupabaseConfigured() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { syncedCount: 0, errors: 0 };
    }
    const client = getSupabaseClient();
    if (!client || !shopId) return { syncedCount: 0, errors: 0 };

    let syncedCount = 0;
    let errors = 0;

    try {
      const shop = await db.shops.get(shopId);
      const users = await db.users.where('shop_id').equals(shopId).toArray();
      const rules = await db.commissionRules.where('shop_id').equals(shopId).toArray();
      const services = await db.serviceTypes.where('shop_id').equals(shopId).toArray();
      const jobs = await db.jobs.where('shop_id').equals(shopId).toArray();
      const jobIds = new Set(jobs.map((j) => j.id));
      const allPayments = await db.payments.toArray();
      const payments = allPayments.filter((p) => jobIds.has(p.job_id));
      const expenses = await db.expenses.where('shop_id').equals(shopId).toArray();
      const advances = await db.advances.where('shop_id').equals(shopId).toArray();
      const dailyCloses = await db.dailyCloses.where('shop_id').equals(shopId).toArray();

      const steps: Array<{ table: string; rows: Record<string, unknown>[] }> = [
        { table: 'shops', rows: shop ? [shop as unknown as Record<string, unknown>] : [] },
        { table: 'users', rows: users as unknown as Record<string, unknown>[] },
        { table: 'commission_rules', rows: rules as unknown as Record<string, unknown>[] },
        { table: 'service_types', rows: services as unknown as Record<string, unknown>[] },
        { table: 'jobs', rows: jobs as unknown as Record<string, unknown>[] },
        { table: 'payments', rows: payments as unknown as Record<string, unknown>[] },
        { table: 'expenses', rows: expenses as unknown as Record<string, unknown>[] },
        { table: 'advances', rows: advances as unknown as Record<string, unknown>[] },
        { table: 'daily_closes', rows: dailyCloses as unknown as Record<string, unknown>[] },
      ];

      for (const step of steps) {
        if (step.rows.length === 0) continue;
        const cleanRows = step.rows.map((r) => this.sanitizePayload(step.table, r));
        const { error: upsertErr } = await client.from(step.table).upsert(cleanRows, { onConflict: 'id' });
        if (upsertErr) {
          errors++;
          console.error(`Full push error on ${step.table}:`, upsertErr);
        } else {
          syncedCount += cleanRows.length;
        }
      }

      if (errors === 0) {
        const now = new Date().toISOString();
        this.lastSyncAt = now;
        this.error = null;
        if (typeof window !== 'undefined') {
          localStorage.setItem('fanni_last_sync_at', now);
        }
        this.notifyListeners();
      }
    } catch (err) {
      errors++;
      console.error('Error in pushAllLocalData:', err);
    }

    return { syncedCount, errors };
  }

  /**
   * Ensures the shop exists in Supabase before queuing/pushing child records.
   */
  public async ensureCloudBootstrapped(shopId: string): Promise<void> {
    if (!isSupabaseConfigured() || (typeof navigator !== 'undefined' && !navigator.onLine)) return;
    const client = getSupabaseClient();
    if (!client || !shopId) return;

    try {
      const { data, error } = await client.from('shops').select('id').eq('id', shopId).maybeSingle();
      if (!error && !data) {
        await this.pushAllLocalData(shopId);
      }
    } catch (err) {
      console.warn('Cloud bootstrap check skipped:', err);
    }
  }

  /**
   * Bidirectional active sync: retries failed items, ensures shop exists, pushes queue, pulls remote changes.
   */
  public async syncAll(shopId?: string): Promise<{ syncedCount: number; pulledCount: number; errors: number }> {
    const targetShopId = shopId || this.activeShopId;
    if (!isSupabaseConfigured() || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return { syncedCount: 0, pulledCount: 0, errors: 0 };
    }
    if (targetShopId) {
      await this.ensureCloudBootstrapped(targetShopId);
    }
    await this.retryFailedItems();
    const pushRes = await this.processQueue();
    const pullRes = targetShopId ? await this.pullRemoteChanges(targetShopId) : { pulledCount: 0 };
    return {
      syncedCount: pushRes.syncedCount,
      pulledCount: pullRes.pulledCount,
      errors: pushRes.errors,
    };
  }

  private async applyRealtimeChange(
    tableName: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    dexieTable: any,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    payload: any,
    normalize?: (row: Record<string, unknown>) => Record<string, unknown>
  ): Promise<void> {
    try {
      if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
        const incoming = payload.new as Record<string, unknown>;
        const pendingItem = await db.syncQueue
          .where('status')
          .equals('pending')
          .filter((item) => item.table === tableName && item.payload?.id === incoming.id)
          .first();
        if (!pendingItem) {
          await dexieTable.put(normalize ? normalize(incoming) : incoming);
        }
      } else if (payload.eventType === 'DELETE') {
        const oldId = (payload.old as Record<string, unknown>)?.id;
        if (oldId) {
          await dexieTable.delete(oldId);
        }
      }
    } catch (err) {
      console.warn(`Realtime apply error on ${tableName}:`, err);
    }
  }

  /**
   * Subscribe to Supabase Realtime channel for live updates from other devices
   */
  public subscribeToRealtime(shopId: string): void {
    if (this.realtimeChannel || !isSupabaseConfigured()) return;

    const client = getSupabaseClient();
    if (!client || !shopId) return;

    this.realtimeChannel = client
      .channel(`shop-${shopId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'jobs', filter: `shop_id=eq.${shopId}` },
        (payload) => this.applyRealtimeChange('jobs', db.jobs, payload)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'payments' },
        (payload) =>
          this.applyRealtimeChange('payments', db.payments, payload, (row) => ({
            ...row,
            date: typeof row.date === 'string' ? row.date.slice(0, 10) : String(row.date || ''),
          }))
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'expenses', filter: `shop_id=eq.${shopId}` },
        (payload) => this.applyRealtimeChange('expenses', db.expenses, payload)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'advances', filter: `shop_id=eq.${shopId}` },
        (payload) => this.applyRealtimeChange('advances', db.advances, payload)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'daily_closes', filter: `shop_id=eq.${shopId}` },
        (payload) => this.applyRealtimeChange('daily_closes', db.dailyCloses, payload)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'service_types', filter: `shop_id=eq.${shopId}` },
        (payload) => this.applyRealtimeChange('service_types', db.serviceTypes, payload)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'commission_rules', filter: `shop_id=eq.${shopId}` },
        (payload) => this.applyRealtimeChange('commission_rules', db.commissionRules, payload)
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'shops', filter: `id=eq.${shopId}` },
        (payload) => this.applyRealtimeChange('shops', db.shops, payload)
      )
      .subscribe();
  }

  public unsubscribeFromRealtime(): void {
    if (this.realtimeChannel) {
      const client = getSupabaseClient();
      if (client) {
        client.removeChannel(this.realtimeChannel);
      }
      this.realtimeChannel = null;
    }
  }

  /**
   * Starts full active bidirectional sync: Realtime WebSocket + 20s active polling heartbeat + tab visibility sync.
   */
  public startActiveSync(shopId: string): void {
    if (!shopId || !isSupabaseConfigured()) return;
    this.activeShopId = shopId;
    this.subscribeToRealtime(shopId);

    // Run initial bootstrap + two-way sync immediately
    this.syncAll(shopId).catch((err) => {
      console.warn('Initial active sync error:', err);
    });

    if (typeof window === 'undefined') return;

    if (!this.syncIntervalId) {
      this.syncIntervalId = setInterval(() => {
        if (
          this.activeShopId &&
          isSupabaseConfigured() &&
          navigator.onLine &&
          document.visibilityState === 'visible' &&
          !this.isProcessing
        ) {
          this.processQueue()
            .then(() => (this.activeShopId ? this.pullRemoteChanges(this.activeShopId) : undefined))
            .catch(() => {});
        }
      }, 20000);
    }

    if (!this.visibilityHandler) {
      this.visibilityHandler = () => {
        if (
          document.visibilityState === 'visible' &&
          this.activeShopId &&
          isSupabaseConfigured() &&
          navigator.onLine
        ) {
          this.processQueue()
            .then(() => (this.activeShopId ? this.pullRemoteChanges(this.activeShopId) : undefined))
            .catch(() => {});
        }
      };
      document.addEventListener('visibilitychange', this.visibilityHandler);
      window.addEventListener('focus', this.visibilityHandler);
    }
  }

  public stopActiveSync(): void {
    this.activeShopId = null;
    this.unsubscribeFromRealtime();
    if (this.syncIntervalId) {
      clearInterval(this.syncIntervalId);
      this.syncIntervalId = null;
    }
    if (this.visibilityHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      if (typeof window !== 'undefined') {
        window.removeEventListener('focus', this.visibilityHandler);
      }
      this.visibilityHandler = null;
    }
  }

  /**
   * Get the current count of pending items in the offline queue
   */
  public async getPendingQueueCount(): Promise<number> {
    try {
      return await db.syncQueue.where('status').equals('pending').count();
    } catch {
      return 0;
    }
  }

  /**
   * Reset or retry all failed items in the queue
   */
  public async retryFailedItems(): Promise<void> {
    const failedItems = await db.syncQueue.where('status').equals('failed').toArray();
    for (const item of failedItems) {
      await db.syncQueue.update(item.id, { status: 'pending', error: undefined });
    }
    if (failedItems.length > 0) {
      await this.processQueue();
    }
  }
}

export const syncEngine = new SyncEngine();

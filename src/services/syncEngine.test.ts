import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from '../db';
import { syncEngine } from './syncEngine';
import {
  getSupabaseCredentials,
  saveSupabaseCredentials,
  clearSupabaseCredentials,
  isSupabaseConfigured,
} from '../lib/supabase';

describe('Supabase Client Configuration', () => {
  beforeEach(() => {
    clearSupabaseCredentials();
  });

  it('detects unconfigured credentials by default', () => {
    expect(isSupabaseConfigured()).toBe(false);
  });

  it('saves and retrieves runtime credentials properly', () => {
    saveSupabaseCredentials('https://abcdefghijklmnop.supabase.co', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.dummy_anon_key_for_testing_purposes');
    expect(isSupabaseConfigured()).toBe(true);
    const creds = getSupabaseCredentials();
    expect(creds.url).toBe('https://abcdefghijklmnop.supabase.co');
    expect(creds.anonKey).toContain('dummy_anon_key');
  });

  it('rejects invalid or placeholder URLs', () => {
    saveSupabaseCredentials('https://your-project.supabase.co', 'dummy_key');
    expect(isSupabaseConfigured()).toBe(false);
  });
});

describe('Sync Engine Offline Queue', () => {
  beforeEach(async () => {
    await db.syncQueue.clear();
  });

  it('enqueues a job creation into syncQueue as pending', async () => {
    await syncEngine.enqueueChange('jobs', 'insert', {
      id: 'job-test-1',
      device_brand: 'Apple',
      device_model: 'iPhone 13 Pro',
      price_charged_halalas: 25000,
    });

    const pendingCount = await syncEngine.getPendingQueueCount();
    expect(pendingCount).toBe(1);

    const queuedItems = await db.syncQueue.toArray();
    expect(queuedItems.length).toBe(1);
    expect(queuedItems[0].table).toBe('jobs');
    expect(queuedItems[0].action).toBe('insert');
    expect(queuedItems[0].status).toBe('pending');
    expect(queuedItems[0].payload.device_brand).toBe('Apple');
  });

  it('enqueues multiple operations and preserves FIFO order', async () => {
    await syncEngine.enqueueChange('jobs', 'insert', { id: 'job-1' });
    await syncEngine.enqueueChange('expenses', 'insert', { id: 'exp-1' });
    await syncEngine.enqueueChange('jobs', 'update', { id: 'job-1', status: 'returned' });

    const pendingCount = await syncEngine.getPendingQueueCount();
    expect(pendingCount).toBe(3);

    const items = await db.syncQueue.orderBy('clientTimestamp').toArray();
    expect(items[0].table).toBe('jobs');
    expect(items[1].table).toBe('expenses');
    expect(items[2].action).toBe('update');
  });

  it('returns appropriate sync engine state when unconfigured', () => {
    clearSupabaseCredentials();
    const state = syncEngine.getState();
    expect(state.status).toBe('unconfigured');
  });

  it('sanitizes local-only fields from shop and user payloads before cloud upsert', () => {
    // @ts-expect-error testing private helper
    const cleanShop = syncEngine.sanitizePayload('shops', {
      id: 'shop-1',
      name: 'Test',
      supabase_url: 'https://x.supabase.co',
      supabase_anon_key: 'secret',
      pin_hash: undefined,
    });
    expect(cleanShop).toEqual({ id: 'shop-1', name: 'Test' });

    // @ts-expect-error testing private helper
    const cleanUser = syncEngine.sanitizePayload('users', {
      id: 'user-1',
      name: 'Tech',
      commission_rule_id: 'rule-1',
    });
    expect(cleanUser).toEqual({ id: 'user-1', name: 'Tech' });
  });
});

import { useState, useEffect, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { syncEngine, type SyncEngineState } from '../services/syncEngine';

export function useSyncStatus() {
  const [engineState, setEngineState] = useState<SyncEngineState>(syncEngine.getState());

  // Live count of pending items from Dexie syncQueue
  const pendingCount = useLiveQuery(
    async () => {
      try {
        return await db.syncQueue.where('status').equals('pending').count();
      } catch {
        return 0;
      }
    },
    [],
    0
  );

  const failedCount = useLiveQuery(
    async () => {
      try {
        return await db.syncQueue.where('status').equals('failed').count();
      } catch {
        return 0;
      }
    },
    [],
    0
  );

  useEffect(() => {
    const unsubscribe = syncEngine.subscribe((state) => {
      setEngineState(state);
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const syncNow = useCallback(async () => {
    return await syncEngine.processQueue();
  }, []);

  const retryFailed = useCallback(async () => {
    await syncEngine.retryFailedItems();
  }, []);

  return {
    status: engineState.status,
    isOnline: engineState.isOnline,
    lastSyncAt: engineState.lastSyncAt,
    error: engineState.error,
    pendingCount: pendingCount ?? 0,
    failedCount: failedCount ?? 0,
    syncNow,
    retryFailed,
  };
}

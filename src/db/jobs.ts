// Job and Financial Operations Service for Fanni Pro
// Handles integer halalas, sequential numbering, audit logs, and commission snapshots.

import { db } from './index';
import type { Job, CommissionRuleSnapshot, PaymentMethod, DailyClose, AuditLog } from '../types';
import { calculateCommission } from '../utils/commission';
import { syncEngine } from '../services/syncEngine';

export interface CreateJobInput {
  shopId: string;
  technicianId: string;
  date: string; // YYYY-MM-DD
  serviceTypeId: string;
  deviceBrand: string;
  deviceModel: string;
  imeiOrSerial?: string;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
  priceChargedHalalas: number;
  discountHalalas?: number;
  partsCostHalalas?: number;
  otherCostHalalas?: number;
  serverCostHalalas?: number;
  serverCostPaidBy?: 'shop' | 'technician' | 'split';
  paymentMethod: PaymentMethod;
  ruleSnapshot: CommissionRuleSnapshot;
}

export async function createJob(input: CreateJobInput): Promise<Job> {
  const {
    shopId,
    technicianId,
    date,
    serviceTypeId,
    deviceBrand,
    deviceModel,
    imeiOrSerial,
    customerName,
    customerPhone,
    notes,
    priceChargedHalalas,
    discountHalalas = 0,
    partsCostHalalas = 0,
    otherCostHalalas = 0,
    serverCostHalalas = 0,
    serverCostPaidBy = 'shop',
    paymentMethod,
    ruleSnapshot,
  } = input;

  const finalPriceHalalas = Math.max(0, priceChargedHalalas - discountHalalas);
  const amountPaidHalalas = paymentMethod === 'unpaid' ? 0 : finalPriceHalalas;

  // Calculate commission
  const commResult = calculateCommission({
    priceChargedHalalas,
    discountHalalas,
    partsCostHalalas,
    otherCostHalalas,
    serverCostHalalas,
    serverCostPaidBy,
    amountPaidHalalas,
    isReturned: false,
    rule: ruleSnapshot,
  });

  // Calculate sequential daily number
  const existingJobsToday = await db.jobs
    .where('shop_id')
    .equals(shopId)
    .filter((j) => j.date === date)
    .toArray();

  const maxDailyNumber = existingJobsToday.reduce((max, j) => Math.max(max, j.daily_number || 0), 0);
  const dailyNumber = maxDailyNumber + 1;

  const jobId = `job-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
  const now = new Date().toISOString();

  const newJob: Job = {
    id: jobId,
    shop_id: shopId,
    technician_id: technicianId,
    daily_number: dailyNumber,
    date,
    created_at: now,
    updated_at: now,
    customer_name: customerName?.trim() || undefined,
    customer_phone: customerPhone?.trim() || undefined,
    device_brand: deviceBrand.trim(),
    device_model: deviceModel.trim(),
    imei_or_serial: imeiOrSerial?.trim() || undefined,
    service_type_id: serviceTypeId,
    notes: notes?.trim() || undefined,
    price_charged_halalas: priceChargedHalalas,
    discount_halalas: discountHalalas,
    parts_cost_halalas: partsCostHalalas,
    other_cost_halalas: otherCostHalalas,
    server_cost_halalas: serverCostHalalas > 0 ? serverCostHalalas : undefined,
    server_cost_paid_by: serverCostHalalas > 0 ? serverCostPaidBy : undefined,
    amount_paid_halalas: amountPaidHalalas,
    payment_method: paymentMethod,
    status: 'done',
    commission_rule_snapshot: ruleSnapshot,
    commission_amount_halalas: commResult.nominalCommissionHalalas,
    earned_commission_halalas: commResult.earnedCommissionHalalas,
    pending_commission_halalas: commResult.pendingCommissionHalalas,
    shop_share_halalas: commResult.shopShareHalalas,
    locked: false,
  };

  const auditEntry: AuditLog = {
    id: `audit-${Date.now()}`,
    shop_id: shopId,
    user_id: technicianId,
    entity: 'job',
    entity_id: jobId,
    action: 'create',
    after_json: newJob as unknown as Record<string, unknown>,
    at: now,
  };

  await db.transaction('rw', [db.jobs, db.auditLogs], async () => {
    await db.jobs.put(newJob);
    await db.auditLogs.put(auditEntry);
  });

  // Enqueue for cloud sync
  await syncEngine.enqueueChange('jobs', 'insert', newJob as unknown as Record<string, unknown>);

  return newJob;
}

export async function deleteJob(jobId: string, userId: string): Promise<Job | null> {
  const existing = await db.jobs.get(jobId);
  if (!existing) return null;

  const now = new Date().toISOString();
  const auditEntry: AuditLog = {
    id: `audit-${Date.now()}`,
    shop_id: existing.shop_id,
    user_id: userId,
    entity: 'job',
    entity_id: jobId,
    action: 'delete',
    before_json: existing as unknown as Record<string, unknown>,
    at: now,
  };

  await db.transaction('rw', [db.jobs, db.auditLogs], async () => {
    await db.jobs.delete(jobId);
    await db.auditLogs.put(auditEntry);
  });

  // Enqueue for cloud sync
  await syncEngine.enqueueChange('jobs', 'delete', { id: jobId, shop_id: existing.shop_id });

  return existing;
}

export async function returnJob(jobId: string, reason: string, userId: string): Promise<Job | null> {
  const existing = await db.jobs.get(jobId);
  if (!existing) return null;

  const now = new Date().toISOString();
  
  // Calculate negative commission
  const returnResult = calculateCommission({
    priceChargedHalalas: existing.price_charged_halalas,
    discountHalalas: existing.discount_halalas,
    partsCostHalalas: existing.parts_cost_halalas,
    otherCostHalalas: existing.other_cost_halalas,
    amountPaidHalalas: existing.amount_paid_halalas,
    isReturned: true,
    rule: existing.commission_rule_snapshot,
  });

  const updatedJob: Job = {
    ...existing,
    status: 'returned',
    return_reason: reason,
    returned_at: now,
    updated_at: now,
    earned_commission_halalas: returnResult.earnedCommissionHalalas,
    pending_commission_halalas: 0,
    shop_share_halalas: returnResult.shopShareHalalas,
  };

  const auditEntry: AuditLog = {
    id: `audit-${Date.now()}`,
    shop_id: existing.shop_id,
    user_id: userId,
    entity: 'job',
    entity_id: jobId,
    action: 'return',
    before_json: existing as unknown as Record<string, unknown>,
    after_json: updatedJob as unknown as Record<string, unknown>,
    reason,
    at: now,
  };

  await db.transaction('rw', [db.jobs, db.auditLogs], async () => {
    await db.jobs.put(updatedJob);
    await db.auditLogs.put(auditEntry);
  });

  // Enqueue for cloud sync
  await syncEngine.enqueueChange('jobs', 'update', updatedJob as unknown as Record<string, unknown>);

  return updatedJob;
}

export async function settleUnpaidJob(
  jobId: string,
  method: 'cash' | 'card' | 'transfer',
  userId: string
): Promise<Job | null> {
  const existing = await db.jobs.get(jobId);
  if (!existing) return null;

  const now = new Date().toISOString();
  const finalPrice = Math.max(0, existing.price_charged_halalas - existing.discount_halalas);

  const commResult = calculateCommission({
    priceChargedHalalas: existing.price_charged_halalas,
    discountHalalas: existing.discount_halalas,
    partsCostHalalas: existing.parts_cost_halalas,
    otherCostHalalas: existing.other_cost_halalas,
    amountPaidHalalas: finalPrice,
    isReturned: false,
    rule: existing.commission_rule_snapshot,
  });

  const updatedJob: Job = {
    ...existing,
    payment_method: method,
    amount_paid_halalas: finalPrice,
    earned_commission_halalas: commResult.earnedCommissionHalalas,
    pending_commission_halalas: 0,
    shop_share_halalas: commResult.shopShareHalalas,
    updated_at: now,
  };

  const auditEntry: AuditLog = {
    id: `audit-${Date.now()}`,
    shop_id: existing.shop_id,
    user_id: userId,
    entity: 'job',
    entity_id: jobId,
    action: 'update',
    before_json: existing as unknown as Record<string, unknown>,
    after_json: updatedJob as unknown as Record<string, unknown>,
    reason: `تسديد الحساب الآجل بواسطة ${method === 'cash' ? 'نقدي' : method === 'card' ? 'شبكة' : 'تحويل'}`,
    at: now,
  };

  await db.transaction('rw', [db.jobs, db.auditLogs], async () => {
    await db.jobs.put(updatedJob);
    await db.auditLogs.put(auditEntry);
  });

  // Enqueue for cloud sync
  await syncEngine.enqueueChange('jobs', 'update', updatedJob as unknown as Record<string, unknown>);

  return updatedJob;
}

export async function saveDailyClose(closeData: {
  shopId: string;
  date: string;
  expectedCashHalalas: number;
  countedCashHalalas: number;
  differenceHalalas: number;
  notes?: string;
  closedBy: string;
}): Promise<DailyClose> {
  const now = new Date().toISOString();
  const closeId = `close-${closeData.shopId}-${closeData.date}`;

  const record: DailyClose = {
    id: closeId,
    shop_id: closeData.shopId,
    date: closeData.date,
    expected_cash_halalas: closeData.expectedCashHalalas,
    counted_cash_halalas: closeData.countedCashHalalas,
    difference_halalas: closeData.differenceHalalas,
    notes: closeData.notes,
    closed_by: closeData.closedBy,
    closed_at: now,
    report_shared_at: now,
  };

  // Lock all jobs for this date
  await db.transaction('rw', [db.dailyCloses, db.jobs, db.auditLogs], async () => {
    await db.dailyCloses.put(record);
    const jobs = await db.jobs
      .where('shop_id')
      .equals(closeData.shopId)
      .filter((j) => j.date === closeData.date)
      .toArray();

    for (const job of jobs) {
      if (!job.locked) {
        await db.jobs.update(job.id, { locked: true, updated_at: now });
      }
    }

    await db.auditLogs.put({
      id: `audit-${Date.now()}`,
      shop_id: closeData.shopId,
      user_id: closeData.closedBy,
      entity: 'daily_close',
      entity_id: closeId,
      action: 'lock',
      after_json: record as unknown as Record<string, unknown>,
      at: now,
    });
  });

  // Enqueue for cloud sync
  await syncEngine.enqueueChange('daily_closes', 'insert', record as unknown as Record<string, unknown>);

  return record;
}

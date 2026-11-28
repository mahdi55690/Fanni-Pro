// Job and Financial Operations Service for Fanni Pro
// Handles integer halalas, sequential numbering, audit logs, and commission snapshots.

import { db } from './index';
import type { Job, CommissionRuleSnapshot, PaymentMethod, DailyClose, AuditLog, ServerCostPaidBy, JobStatus, Payment } from '../types';
import { calculateCommission } from '../utils/commission';
import { syncEngine } from '../services/syncEngine';
import { getTodayDateString } from '../utils/date';

const generateId = (prefix: string) =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? `${prefix}-${crypto.randomUUID()}`
    : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export interface SplitPaymentItem {
  method: 'cash' | 'card' | 'transfer';
  amountHalalas: number;
}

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
  serverCostPaidBy?: ServerCostPaidBy;
  paymentMethod: PaymentMethod;
  splitPayments?: SplitPaymentItem[];
  status?: JobStatus;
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
    serverCostPaidBy = 'deduct_first',
    paymentMethod,
    splitPayments = [],
    status = 'done',
    ruleSnapshot,
  } = input;

  const finalPriceHalalas = Math.max(0, priceChargedHalalas - discountHalalas);
  const validSplits = splitPayments.filter((p) => p.amountHalalas > 0);

  let amountPaidHalalas = 0;
  if (paymentMethod === 'unpaid') {
    amountPaidHalalas = 0;
  } else if (paymentMethod === 'split') {
    amountPaidHalalas = Math.min(
      finalPriceHalalas,
      validSplits.reduce((sum, p) => sum + p.amountHalalas, 0)
    );
  } else {
    amountPaidHalalas = finalPriceHalalas;
  }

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

  const jobId = generateId('job');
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
    status,
    commission_rule_snapshot: ruleSnapshot,
    commission_amount_halalas: commResult.nominalCommissionHalalas,
    earned_commission_halalas: commResult.earnedCommissionHalalas,
    pending_commission_halalas: commResult.pendingCommissionHalalas,
    shop_share_halalas: commResult.shopShareHalalas,
    locked: false,
  };

  const paymentsToInsert: Payment[] = [];
  if (paymentMethod === 'split') {
    for (const chunk of validSplits) {
      paymentsToInsert.push({
        id: generateId('pay'),
        job_id: jobId,
        amount_halalas: chunk.amountHalalas,
        method: chunk.method,
        date,
        created_at: now,
      });
    }
  } else if (paymentMethod !== 'unpaid' && amountPaidHalalas > 0) {
    paymentsToInsert.push({
      id: generateId('pay'),
      job_id: jobId,
      amount_halalas: amountPaidHalalas,
      method: paymentMethod,
      date,
      created_at: now,
    });
  }

  const auditEntry: AuditLog = {
    id: generateId('audit'),
    shop_id: shopId,
    user_id: technicianId,
    entity: 'job',
    entity_id: jobId,
    action: 'create',
    after_json: newJob as unknown as Record<string, unknown>,
    at: now,
  };

  await db.transaction('rw', [db.jobs, db.payments, db.auditLogs], async () => {
    await db.jobs.put(newJob);
    if (paymentsToInsert.length > 0) {
      await db.payments.bulkPut(paymentsToInsert);
    }
    await db.auditLogs.put(auditEntry);
  });

  // Enqueue parent job first, then payment rows for cloud sync
  await syncEngine.enqueueChange('jobs', 'insert', newJob as unknown as Record<string, unknown>);
  for (const pay of paymentsToInsert) {
    await syncEngine.enqueueChange('payments', 'insert', pay as unknown as Record<string, unknown>);
  }

  return newJob;
}

export interface UpdateJobInput {
  jobId: string;
  userId: string;
  priceChargedHalalas?: number;
  discountHalalas?: number;
  partsCostHalalas?: number;
  otherCostHalalas?: number;
  serverCostHalalas?: number;
  serverCostPaidBy?: ServerCostPaidBy;
  paymentMethod?: PaymentMethod;
  deviceBrand?: string;
  deviceModel?: string;
  customerName?: string;
  customerPhone?: string;
  notes?: string;
}

export async function updateJob(input: UpdateJobInput): Promise<Job | null> {
  const existing = await db.jobs.get(input.jobId);
  if (!existing || existing.locked) return null;

  const priceChargedHalalas =
    input.priceChargedHalalas !== undefined ? input.priceChargedHalalas : existing.price_charged_halalas;
  const discountHalalas =
    input.discountHalalas !== undefined ? input.discountHalalas : existing.discount_halalas;
  const partsCostHalalas =
    input.partsCostHalalas !== undefined ? input.partsCostHalalas : existing.parts_cost_halalas;
  const otherCostHalalas =
    input.otherCostHalalas !== undefined ? input.otherCostHalalas : existing.other_cost_halalas;
  const serverCostHalalas =
    input.serverCostHalalas !== undefined ? input.serverCostHalalas : (existing.server_cost_halalas || 0);
  const serverCostPaidBy =
    input.serverCostPaidBy !== undefined ? input.serverCostPaidBy : (existing.server_cost_paid_by || 'deduct_first');
  const paymentMethod =
    input.paymentMethod !== undefined ? input.paymentMethod : existing.payment_method;

  const finalPrice = Math.max(0, priceChargedHalalas - discountHalalas);
  const amountPaidHalalas =
    paymentMethod === 'unpaid'
      ? 0
      : paymentMethod === 'split'
      ? Math.min(finalPrice, existing.amount_paid_halalas)
      : finalPrice;

  const commResult = calculateCommission({
    priceChargedHalalas,
    discountHalalas,
    partsCostHalalas,
    otherCostHalalas,
    serverCostHalalas,
    serverCostPaidBy,
    amountPaidHalalas,
    isReturned: existing.status === 'returned',
    rule: existing.commission_rule_snapshot,
  });

  const now = new Date().toISOString();
  const updatedJob: Job = {
    ...existing,
    price_charged_halalas: priceChargedHalalas,
    discount_halalas: discountHalalas,
    parts_cost_halalas: partsCostHalalas,
    other_cost_halalas: otherCostHalalas,
    server_cost_halalas: serverCostHalalas > 0 ? serverCostHalalas : undefined,
    server_cost_paid_by: serverCostHalalas > 0 ? serverCostPaidBy : undefined,
    payment_method: paymentMethod,
    amount_paid_halalas: amountPaidHalalas,
    commission_amount_halalas: commResult.nominalCommissionHalalas,
    earned_commission_halalas: commResult.earnedCommissionHalalas,
    pending_commission_halalas: commResult.pendingCommissionHalalas,
    shop_share_halalas: commResult.shopShareHalalas,
    device_brand: input.deviceBrand !== undefined ? input.deviceBrand.trim() : existing.device_brand,
    device_model: input.deviceModel !== undefined ? input.deviceModel.trim() : existing.device_model,
    customer_name: input.customerName !== undefined ? input.customerName.trim() : existing.customer_name,
    customer_phone: input.customerPhone !== undefined ? input.customerPhone.trim() : existing.customer_phone,
    notes: input.notes !== undefined ? input.notes.trim() : existing.notes,
    updated_at: now,
  };

  const auditEntry: AuditLog = {
    id: generateId('audit'),
    shop_id: existing.shop_id,
    user_id: input.userId,
    entity: 'job',
    entity_id: input.jobId,
    action: 'update',
    before_json: existing as unknown as Record<string, unknown>,
    after_json: updatedJob as unknown as Record<string, unknown>,
    at: now,
  };

  const existingPayments = await db.payments.where('job_id').equals(input.jobId).toArray();
  const paymentsToPut: Payment[] = [];
  const paymentIdsToDelete: string[] = [];

  if (paymentMethod !== 'split') {
    if (paymentMethod === 'unpaid' || finalPrice <= 0) {
      paymentIdsToDelete.push(...existingPayments.map((p) => p.id));
    } else if (existingPayments.length === 1) {
      paymentsToPut.push({
        ...existingPayments[0],
        amount_halalas: finalPrice,
        method: paymentMethod,
      });
    } else {
      paymentIdsToDelete.push(...existingPayments.map((p) => p.id));
      paymentsToPut.push({
        id: generateId('pay'),
        job_id: input.jobId,
        amount_halalas: finalPrice,
        method: paymentMethod,
        date: existing.date,
        created_at: now,
      });
    }
  }

  await db.transaction('rw', [db.jobs, db.payments, db.auditLogs], async () => {
    await db.jobs.put(updatedJob);
    if (paymentIdsToDelete.length > 0) {
      await db.payments.bulkDelete(paymentIdsToDelete);
    }
    if (paymentsToPut.length > 0) {
      await db.payments.bulkPut(paymentsToPut);
    }
    await db.auditLogs.put(auditEntry);
  });

  await syncEngine.enqueueChange('jobs', 'update', updatedJob as unknown as Record<string, unknown>);
  for (const pid of paymentIdsToDelete) {
    await syncEngine.enqueueChange('payments', 'delete', { id: pid });
  }
  for (const pay of paymentsToPut) {
    await syncEngine.enqueueChange('payments', 'insert', pay as unknown as Record<string, unknown>);
  }
  return updatedJob;
}

export async function deleteJob(jobId: string, userId: string): Promise<Job | null> {
  const existing = await db.jobs.get(jobId);
  if (!existing) return null;

  const existingPayments = await db.payments.where('job_id').equals(jobId).toArray();
  const paymentIds = existingPayments.map((p) => p.id);

  const now = new Date().toISOString();
  const auditEntry: AuditLog = {
    id: generateId('audit'),
    shop_id: existing.shop_id,
    user_id: userId,
    entity: 'job',
    entity_id: jobId,
    action: 'delete',
    before_json: existing as unknown as Record<string, unknown>,
    at: now,
  };

  await db.transaction('rw', [db.jobs, db.payments, db.auditLogs], async () => {
    await db.jobs.delete(jobId);
    if (paymentIds.length > 0) {
      await db.payments.bulkDelete(paymentIds);
    }
    await db.auditLogs.put(auditEntry);
  });

  // Enqueue for cloud sync
  await syncEngine.enqueueChange('jobs', 'delete', { id: jobId, shop_id: existing.shop_id });
  for (const pid of paymentIds) {
    await syncEngine.enqueueChange('payments', 'delete', { id: pid });
  }

  return existing;
}

export async function returnJob(jobId: string, reason: string, userId: string): Promise<Job | null> {
  const existing = await db.jobs.get(jobId);
  if (!existing) return null;

  const now = new Date().toISOString();
  
  // Calculate return reversals based on actual earned commission and recognized shop share (avoiding -0)
  const rawEarned = Math.max(0, existing.earned_commission_halalas);
  const rawShopShare = Math.max(0, existing.shop_share_halalas);
  const reversedEarned = rawEarned === 0 ? 0 : -rawEarned;
  const reversedShopShare = rawShopShare === 0 ? 0 : -rawShopShare;

  const updatedJob: Job = {
    ...existing,
    status: 'returned',
    return_reason: reason,
    returned_at: now,
    updated_at: now,
    commission_amount_halalas: 0,
    earned_commission_halalas: reversedEarned,
    pending_commission_halalas: 0,
    shop_share_halalas: reversedShopShare,
  };

  const auditEntry: AuditLog = {
    id: generateId('audit'),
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

export async function completePendingJob(jobId: string, userId: string): Promise<Job | null> {
  const existing = await db.jobs.get(jobId);
  if (!existing || existing.locked) return null;

  const now = new Date().toISOString();
  const updatedJob: Job = {
    ...existing,
    status: 'done',
    updated_at: now,
  };

  const auditEntry: AuditLog = {
    id: generateId('audit'),
    shop_id: existing.shop_id,
    user_id: userId,
    entity: 'job',
    entity_id: jobId,
    action: 'update',
    before_json: existing as unknown as Record<string, unknown>,
    after_json: updatedJob as unknown as Record<string, unknown>,
    reason: 'اكتمال تنفيذ العملية',
    at: now,
  };

  await db.transaction('rw', [db.jobs, db.auditLogs], async () => {
    await db.jobs.put(updatedJob);
    await db.auditLogs.put(auditEntry);
  });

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
  const collectionDate = getTodayDateString();
  const finalPrice = Math.max(0, existing.price_charged_halalas - existing.discount_halalas);
  const alreadyPaid = existing.payment_method === 'unpaid' ? 0 : (existing.amount_paid_halalas || 0);
  const remainingToCollect = Math.max(0, finalPrice - alreadyPaid);

  if (remainingToCollect <= 0 && existing.payment_method !== 'unpaid') {
    return existing;
  }

  const commResult = calculateCommission({
    priceChargedHalalas: existing.price_charged_halalas,
    discountHalalas: existing.discount_halalas,
    partsCostHalalas: existing.parts_cost_halalas,
    otherCostHalalas: existing.other_cost_halalas,
    serverCostHalalas: existing.server_cost_halalas || 0,
    serverCostPaidBy: existing.server_cost_paid_by || 'deduct_first',
    amountPaidHalalas: finalPrice,
    isReturned: false,
    rule: existing.commission_rule_snapshot,
  });

  const nextMethod: PaymentMethod = existing.payment_method === 'split' ? 'split' : method;

  const updatedJob: Job = {
    ...existing,
    payment_method: nextMethod,
    amount_paid_halalas: finalPrice,
    earned_commission_halalas: commResult.earnedCommissionHalalas,
    pending_commission_halalas: 0,
    shop_share_halalas: commResult.shopShareHalalas,
    updated_at: now,
  };

  const paymentEntry: Payment = {
    id: generateId('pay'),
    job_id: jobId,
    amount_halalas: remainingToCollect > 0 ? remainingToCollect : finalPrice,
    method,
    date: collectionDate,
    created_at: now,
  };

  const auditEntry: AuditLog = {
    id: generateId('audit'),
    shop_id: existing.shop_id,
    user_id: userId,
    entity: 'job',
    entity_id: jobId,
    action: 'update',
    before_json: existing as unknown as Record<string, unknown>,
    after_json: updatedJob as unknown as Record<string, unknown>,
    reason: `تسديد الحساب الآجل بواسطة ${method === 'cash' ? 'نقدي' : method === 'card' ? 'شبكة' : 'تحويل'} بتاريخ ${collectionDate}`,
    at: now,
  };

  await db.transaction('rw', [db.jobs, db.payments, db.auditLogs], async () => {
    await db.jobs.put(updatedJob);
    await db.payments.put(paymentEntry);
    await db.auditLogs.put(auditEntry);
  });

  // Enqueue both job update and payment record for cloud sync
  await syncEngine.enqueueChange('jobs', 'update', updatedJob as unknown as Record<string, unknown>);
  await syncEngine.enqueueChange('payments', 'insert', paymentEntry as unknown as Record<string, unknown>);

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

  const lockedJobs: Job[] = [];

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
        const updated = { ...job, locked: true, updated_at: now };
        await db.jobs.put(updated);
        lockedJobs.push(updated);
      }
    }

    await db.auditLogs.put({
      id: generateId('audit'),
      shop_id: closeData.shopId,
      user_id: closeData.closedBy,
      entity: 'daily_close',
      entity_id: closeId,
      action: 'lock',
      after_json: record as unknown as Record<string, unknown>,
      at: now,
    });
  });

  // Enqueue daily close and newly locked jobs for cloud sync
  await syncEngine.enqueueChange('daily_closes', 'insert', record as unknown as Record<string, unknown>);
  for (const job of lockedJobs) {
    await syncEngine.enqueueChange('jobs', 'update', job as unknown as Record<string, unknown>);
  }

  return record;
}

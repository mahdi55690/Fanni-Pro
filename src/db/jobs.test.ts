import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach } from 'vitest';
import { db } from './index';
import { createJob, settleUnpaidJob, completePendingJob, returnJob } from './jobs';
import { generateDailyReportData } from '../utils/reports';
import { getTodayDateString } from '../utils/date';
import { clearSupabaseCredentials } from '../lib/supabase';
import type { CommissionRuleSnapshot, Shop } from '../types';

const testRule: CommissionRuleSnapshot = {
  id: 'rule-test',
  name: '50% صافي',
  base: 'net_profit',
  calc_mode: 'on_collected',
  rule_type: 'percentage',
  percent: 50,
};

const testShop: Shop = {
  id: 'shop-test',
  name: 'محل اختبار',
  currency: 'SAR',
  owner_whatsapp: '966500000000',
  timezone: 'Asia/Riyadh',
  vat_enabled: false,
  vat_percentage: 15,
  hijri_enabled: false,
  numeral_system: 'western',
  created_at: new Date().toISOString(),
  updated_at: new Date().toISOString(),
};

describe('Jobs, Payments Ledger, Split & Pending Workflows', () => {
  beforeEach(async () => {
    clearSupabaseCredentials();
    await db.jobs.clear();
    await db.payments.clear();
    await db.auditLogs.clear();
    await db.syncQueue.clear();
    await db.shops.clear();
    await db.serviceTypes.clear();
    await db.shops.put(testShop);
  });

  it('records split payment chunks into db.payments and splits earned vs pending commission', async () => {
    const job = await createJob({
      shopId: testShop.id,
      technicianId: 'tech-1',
      date: '2026-11-28',
      serviceTypeId: 'srv-frp-bypass',
      deviceBrand: 'Samsung',
      deviceModel: 'S24 Ultra',
      priceChargedHalalas: 20000, // 200 SAR
      paymentMethod: 'split',
      splitPayments: [
        { method: 'cash', amountHalalas: 6000 }, // 60 SAR cash
        { method: 'card', amountHalalas: 4000 }, // 40 SAR card
      ], // Total paid: 100 SAR (50%), remaining 100 SAR unpaid
      ruleSnapshot: testRule,
    });

    expect(job.payment_method).toBe('split');
    expect(job.amount_paid_halalas).toBe(10000);
    expect(job.earned_commission_halalas).toBe(5000); // 50% of 100 paid * 50% rule = 50 SAR
    expect(job.pending_commission_halalas).toBe(5000);

    const payments = await db.payments.where('job_id').equals(job.id).toArray();
    expect(payments).toHaveLength(2);
    expect(payments.find((p) => p.method === 'cash')?.amount_halalas).toBe(6000);
    expect(payments.find((p) => p.method === 'card')?.amount_halalas).toBe(4000);

    const report = await generateDailyReportData(testShop, '2026-11-28');
    expect(report.cashHalalas).toBe(6000);
    expect(report.cardHalalas).toBe(4000);
    expect(report.unpaidHalalas).toBe(10000);
  });

  it('credits deferred unpaid debt collection to the actual collection date drawer', async () => {
    const pastDate = '2026-11-20';
    const todayDate = getTodayDateString();

    const unpaidJob = await createJob({
      shopId: testShop.id,
      technicianId: 'tech-1',
      date: pastDate,
      serviceTypeId: 'srv-icloud-bypass',
      deviceBrand: 'Apple',
      deviceModel: 'iPhone 15',
      priceChargedHalalas: 15000,
      paymentMethod: 'unpaid',
      ruleSnapshot: testRule,
    });

    expect(unpaidJob.earned_commission_halalas).toBe(0);
    expect(unpaidJob.pending_commission_halalas).toBe(7500);

    const settled = await settleUnpaidJob(unpaidJob.id, 'cash', 'tech-1');
    expect(settled?.payment_method).toBe('cash');
    expect(settled?.earned_commission_halalas).toBe(7500);
    expect(settled?.pending_commission_halalas).toBe(0);

    const payments = await db.payments.where('job_id').equals(unpaidJob.id).toArray();
    expect(payments).toHaveLength(1);
    expect(payments[0].date).toBe(todayDate);
    expect(payments[0].amount_halalas).toBe(15000);

    // Past date drawer should remain 0 cash; today's report should include the 150 SAR cash collected today
    const pastReport = await generateDailyReportData(testShop, pastDate);
    expect(pastReport.cashHalalas).toBe(0);
    expect(pastReport.unpaidHalalas).toBe(0);

    if (todayDate !== pastDate) {
      const todayReport = await generateDailyReportData(testShop, todayDate);
      expect(todayReport.cashHalalas).toBe(15000);
    }
  });

  it('creates pending server jobs and transitions them cleanly to done', async () => {
    const pendingJob = await createJob({
      shopId: testShop.id,
      technicianId: 'tech-1',
      date: '2026-11-28',
      serviceTypeId: 'srv-carrier-unlock',
      deviceBrand: 'Apple',
      deviceModel: 'iPhone 14 Pro',
      priceChargedHalalas: 12000,
      paymentMethod: 'unpaid',
      status: 'pending',
      ruleSnapshot: testRule,
    });

    expect(pendingJob.status).toBe('pending');
    const completed = await completePendingJob(pendingJob.id, 'tech-1');
    expect(completed?.status).toBe('done');
  });

  it('does not create phantom negative earned commission when returning an unpaid job', async () => {
    const unpaidJob = await createJob({
      shopId: testShop.id,
      technicianId: 'tech-1',
      date: '2026-11-28',
      serviceTypeId: 'srv-frp-bypass',
      deviceBrand: 'Samsung',
      deviceModel: 'A54',
      priceChargedHalalas: 10000,
      paymentMethod: 'unpaid',
      ruleSnapshot: testRule,
    });

    const returned = await returnJob(unpaidJob.id, 'تعذر الفك', 'tech-1');
    expect(returned?.status).toBe('returned');
    expect(returned?.earned_commission_halalas).toBe(0);
    expect(returned?.pending_commission_halalas).toBe(0);
  });
});

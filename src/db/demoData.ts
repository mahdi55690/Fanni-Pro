// Realistic 30-Day Arabic Demo Data Generator for Saudi Phone Repair Shops

import { db } from './index';
import type { Job, DailyClose, Advance, Expense, CommissionRuleSnapshot, JobStatus, PaymentMethod } from '../types';
import { calculateCommission } from '../utils/commission';

const SAUDI_CUSTOMERS = [
  { name: 'أبو فهد الشمري', phone: '0501122334' },
  { name: 'محمد القحطاني', phone: '0559988776' },
  { name: 'عبدالله العتيبي', phone: '0543322110' },
  { name: 'سلطان الدوسري', phone: '0567788990' },
  { name: 'فيصل المطيري', phone: '0534455667' },
  { name: 'سعود الحربي', phone: '0581122445' },
  { name: 'خالد الغامدي', phone: '0509988112' },
  { name: 'تركي الشهري', phone: '0553344221' },
];

const DEVICE_CATALOG = [
  { brand: 'Apple', model: 'iPhone 15 Pro Max' },
  { brand: 'Apple', model: 'iPhone 14' },
  { brand: 'Apple', model: 'iPhone 13' },
  { brand: 'Apple', model: 'iPhone 11' },
  { brand: 'Samsung', model: 'Galaxy S23 Ultra' },
  { brand: 'Samsung', model: 'Galaxy A54 5G' },
  { brand: 'Samsung', model: 'Galaxy A14' },
  { brand: 'Xiaomi', model: 'Redmi Note 12' },
  { brand: 'Xiaomi', model: 'Poco X5 Pro' },
  { brand: 'Huawei', model: 'Nova 11' },
  { brand: 'Honor', model: 'Honor 90' },
];

export async function loadDemoData(
  shopId: string,
  technicianId: string,
  ruleSnapshot: CommissionRuleSnapshot
): Promise<void> {
  const serviceTypes = await db.serviceTypes.where('shop_id').equals(shopId).toArray();
  if (serviceTypes.length === 0) return;

  const now = new Date();
  const jobsToInsert: Job[] = [];
  const closesToInsert: DailyClose[] = [];
  const advancesToInsert: Advance[] = [];
  const expensesToInsert: Expense[] = [];

  for (let dayOffset = 29; dayOffset >= 0; dayOffset--) {
    const targetDate = new Date(now);
    targetDate.setDate(targetDate.getDate() - dayOffset);
    const dateStr = targetDate.toISOString().split('T')[0];

    const jobCount = 2 + Math.floor(Math.random() * 4);
    let dailyExpectedCash = 0;

    for (let dailyNum = 1; dailyNum <= jobCount; dailyNum++) {
      const srv = serviceTypes[Math.floor(Math.random() * serviceTypes.length)];
      const dev = DEVICE_CATALOG[Math.floor(Math.random() * DEVICE_CATALOG.length)];
      const cust = Math.random() > 0.3 ? SAUDI_CUSTOMERS[Math.floor(Math.random() * SAUDI_CUSTOMERS.length)] : undefined;

      const priceCharged = srv.default_price_halalas || 8000;
      const discount = Math.random() > 0.8 ? 1000 : 0;
      const partsCost = srv.default_parts_cost_halalas || 0;
      const otherCost = Math.random() > 0.9 ? 1000 : 0;

      // Realistic server credit costs for software unlocks / bypasses / flashing
      const isSoftwareService = (srv.name_ar || '').includes('سوفتوير') || (srv.name_ar || '').includes('حماية') || (srv.name_ar || '').includes('تخطي') || (srv.name_ar || '').includes('فلاش');
      const hasServerCost = isSoftwareService ? Math.random() < 0.65 : Math.random() < 0.15;
      const serverCost = hasServerCost ? [1500, 2000, 2500, 3000, 4000, 5000][Math.floor(Math.random() * 6)] : 0;
      const serverPaidBy = 'deduct_first';

      let status: JobStatus = 'done';
      let paymentMethod: PaymentMethod = 'cash';
      const r = Math.random();
      if (r < 0.45) {
        paymentMethod = 'cash';
      } else if (r < 0.80) {
        paymentMethod = 'card';
      } else if (r < 0.92) {
        paymentMethod = 'transfer';
      } else {
        paymentMethod = 'unpaid';
      }

      const isReturned = dayOffset > 0 && Math.random() < 0.03;
      if (isReturned) {
        status = 'returned';
      }

      const finalPrice = Math.max(0, priceCharged - discount);
      const amountPaid = paymentMethod === 'unpaid' ? 0 : finalPrice;

      const commResult = calculateCommission({
        priceChargedHalalas: priceCharged,
        discountHalalas: discount,
        partsCostHalalas: partsCost,
        otherCostHalalas: otherCost,
        serverCostHalalas: serverCost,
        serverCostPaidBy: serverPaidBy,
        amountPaidHalalas: amountPaid,
        isReturned,
        rule: ruleSnapshot,
      });

      if (paymentMethod === 'cash' && !isReturned) {
        dailyExpectedCash += amountPaid;
      }

      const jobId = `demo-job-${dateStr}-${dailyNum}`;
      jobsToInsert.push({
        id: jobId,
        shop_id: shopId,
        technician_id: technicianId,
        daily_number: dailyNum,
        date: dateStr,
        created_at: new Date(targetDate.getTime() + dailyNum * 3600000).toISOString(),
        updated_at: new Date(targetDate.getTime() + dailyNum * 3600000).toISOString(),
        customer_name: cust?.name,
        customer_phone: cust?.phone,
        device_brand: dev.brand,
        device_model: dev.model,
        imei_or_serial: Math.random() > 0.5 ? `35${Math.floor(1000000000000 + Math.random() * 9000000000000)}` : undefined,
        service_type_id: srv.id,
        notes: isReturned ? 'الزبون أفاد بعدم اكتمال السوفتوير واسترجع المبلغ' : undefined,
        price_charged_halalas: priceCharged,
        discount_halalas: discount,
        parts_cost_halalas: partsCost,
        other_cost_halalas: otherCost,
        server_cost_halalas: serverCost,
        server_cost_paid_by: serverPaidBy,
        amount_paid_halalas: amountPaid,
        payment_method: paymentMethod,
        status,
        commission_rule_snapshot: ruleSnapshot,
        commission_amount_halalas: commResult.nominalCommissionHalalas,
        earned_commission_halalas: commResult.earnedCommissionHalalas,
        pending_commission_halalas: commResult.pendingCommissionHalalas,
        shop_share_halalas: commResult.shopShareHalalas,
        locked: dayOffset > 0,
        return_reason: isReturned ? 'استرجاع من العميل' : undefined,
        returned_at: isReturned ? targetDate.toISOString() : undefined,
      });
    }

    const dailyExpHalalas = (dayOffset % 5 === 0) ? 2500 : 0;
    const dailyAdvHalalas = (dayOffset === 22) ? 50000 : (dayOffset === 7 ? 30000 : 0);
    const expectedDrawerCash = Math.max(0, dailyExpectedCash - dailyExpHalalas - dailyAdvHalalas);

    if (dayOffset > 0) {
      const countedDiff = Math.random() > 0.8 ? (Math.random() > 0.5 ? 500 : -500) : 0;
      closesToInsert.push({
        id: `demo-close-${dateStr}`,
        shop_id: shopId,
        date: dateStr,
        expected_cash_halalas: expectedDrawerCash,
        counted_cash_halalas: Math.max(0, expectedDrawerCash + countedDiff),
        difference_halalas: countedDiff,
        notes: countedDiff === 0 ? 'مطابقة ممتازة للصندوق' : 'فرق بسيط في الصرف',
        closed_by: technicianId,
        closed_at: new Date(targetDate.getTime() + 10 * 3600000).toISOString(),
        report_shared_at: new Date(targetDate.getTime() + 10 * 3600000 + 300000).toISOString(),
      });
    }

    if (dayOffset % 5 === 0) {
      expensesToInsert.push({
        id: `demo-exp-${dateStr}`,
        shop_id: shopId,
        technician_id: technicianId,
        date: dateStr,
        category: 'tea_coffee',
        amount_halalas: 2500,
        note: 'ضيافة وشاي للزبائن',
        paid_by: 'shop',
        deduct_from_commission: false,
        created_at: targetDate.toISOString(),
      });
    }

    if (dayOffset === 22) {
      advancesToInsert.push({
        id: `demo-adv-1`,
        shop_id: shopId,
        technician_id: technicianId,
        date: dateStr,
        amount_halalas: 50000,
        note: 'سلفة نقداً من المالك',
        settled: true,
        created_at: targetDate.toISOString(),
      });
    }
    if (dayOffset === 7) {
      advancesToInsert.push({
        id: `demo-adv-2`,
        shop_id: shopId,
        technician_id: technicianId,
        date: dateStr,
        amount_halalas: 30000,
        note: 'سلفة مصاريف شخصية',
        settled: false,
        created_at: targetDate.toISOString(),
      });
    }
  }

  await db.transaction('rw', [db.jobs, db.dailyCloses, db.advances, db.expenses], async () => {
    await db.jobs.bulkPut(jobsToInsert);
    await db.dailyCloses.bulkPut(closesToInsert);
    await db.advances.bulkPut(advancesToInsert);
    await db.expenses.bulkPut(expensesToInsert);
  });
}

export async function clearDemoData(shopId: string): Promise<void> {
  await db.transaction('rw', [db.jobs, db.dailyCloses, db.advances, db.expenses], async () => {
    await db.jobs.where('shop_id').equals(shopId).delete();
    await db.dailyCloses.where('shop_id').equals(shopId).delete();
    await db.advances.where('shop_id').equals(shopId).delete();
    await db.expenses.where('shop_id').equals(shopId).delete();
  });
}

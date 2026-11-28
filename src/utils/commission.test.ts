import { describe, it, expect } from 'vitest';
import { calculateCommission, snapshotRule } from './commission';
import type { CommissionRule, CommissionRuleSnapshot } from '../types';

describe('Commission Engine Unit Tests', () => {
  const defaultRule: CommissionRule = {
    id: 'rule-default-1',
    shop_id: 'shop-1',
    name: '50% Net Profit (On Collected)',
    base: 'net_profit',
    calc_mode: 'on_collected',
    rule_type: 'percentage',
    percent: 50,
    is_default: true,
  };

  const defaultRuleSnapshot: CommissionRuleSnapshot = snapshotRule(defaultRule);

  describe('Prompt Worked Example (Exact Numbers Verification)', () => {
    // Job A: price 200, discount 0, parts 0, paid cash. Net 200. Commission 100. Shop 100.
    const jobA = calculateCommission({
      priceChargedHalalas: 20000, // 200 SAR
      discountHalalas: 0,
      partsCostHalalas: 0,
      otherCostHalalas: 0,
      amountPaidHalalas: 20000,
      rule: defaultRuleSnapshot,
    });

    // Job B: price 350, discount 50, parts 120, other cost 10, paid by card. Net 170. Commission 85. Shop 85.
    const jobB = calculateCommission({
      priceChargedHalalas: 35000, // 350 SAR
      discountHalalas: 5000,      // 50 SAR discount
      partsCostHalalas: 12000,    // 120 SAR parts
      otherCostHalalas: 1000,     // 10 SAR other cost
      amountPaidHalalas: 30000,   // 300 SAR paid
      rule: defaultRuleSnapshot,
    });

    // Job C: price 80, unpaid. Net 80. Commission 40 (pending).
    const jobC = calculateCommission({
      priceChargedHalalas: 8000, // 80 SAR
      discountHalalas: 0,
      partsCostHalalas: 0,
      otherCostHalalas: 0,
      amountPaidHalalas: 0,      // Unpaid
      rule: defaultRuleSnapshot,
    });

    it('verifies Job A values: Net 200, Commission 100, Shop 100', () => {
      expect(jobA.netProfitHalalas).toBe(20000); // 200 SAR
      expect(jobA.nominalCommissionHalalas).toBe(10000); // 100 SAR
      expect(jobA.earnedCommissionHalalas).toBe(10000); // 100 SAR
      expect(jobA.pendingCommissionHalalas).toBe(0);
      expect(jobA.shopShareHalalas).toBe(10000); // 100 SAR
    });

    it('verifies Job B values: Net 170, Commission 85, Shop 85', () => {
      expect(jobB.finalPriceHalalas).toBe(30000); // 300 SAR
      expect(jobB.totalCostsHalalas).toBe(13000); // 130 SAR (120 + 10)
      expect(jobB.netProfitHalalas).toBe(17000);  // 170 SAR
      expect(jobB.nominalCommissionHalalas).toBe(8500); // 85 SAR
      expect(jobB.earnedCommissionHalalas).toBe(8500);  // 85 SAR
      expect(jobB.pendingCommissionHalalas).toBe(0);
      expect(jobB.shopShareHalalas).toBe(8500);   // 85 SAR
    });

    it('verifies Job C values: Net 80, Commission 40 (pending on_collected)', () => {
      expect(jobC.netProfitHalalas).toBe(8000); // 80 SAR
      expect(jobC.nominalCommissionHalalas).toBe(4000); // 40 SAR
      expect(jobC.earnedCommissionHalalas).toBe(0); // 0 earned immediately
      expect(jobC.pendingCommissionHalalas).toBe(4000); // 40 SAR pending
      expect(jobC.shopShareHalalas).toBe(4000); // 40 SAR
    });

    it('verifies Day Totals for collected jobs A+B: revenue 500, costs 130, net profit 370, technician commission 185, shop share 185. Unpaid: 80, pending commission: 40', () => {
      const revenueAB = (jobA.finalPriceHalalas + jobB.finalPriceHalalas) / 100;
      const costsAB = (jobA.totalCostsHalalas + jobB.totalCostsHalalas) / 100;
      const netProfitAB = (jobA.netProfitHalalas + jobB.netProfitHalalas) / 100;
      const techCommissionAB = (jobA.earnedCommissionHalalas + jobB.earnedCommissionHalalas) / 100;
      const shopShareAB = (jobA.shopShareHalalas + jobB.shopShareHalalas) / 100;

      const unpaidTotal = jobC.finalPriceHalalas / 100;
      const pendingCommissionTotal = jobC.pendingCommissionHalalas / 100;

      expect(revenueAB).toBe(500);
      expect(costsAB).toBe(130);
      expect(netProfitAB).toBe(370);
      expect(techCommissionAB).toBe(185);
      expect(shopShareAB).toBe(185);
      expect(unpaidTotal).toBe(80);
      expect(pendingCommissionTotal).toBe(40);
    });

    it('verifies that with calc_mode = on_invoice, Job C commission of 40 is immediately included in earned commission', () => {
      const onInvoiceRuleSnapshot: CommissionRuleSnapshot = {
        ...defaultRuleSnapshot,
        calc_mode: 'on_invoice',
      };

      const jobCOnInvoice = calculateCommission({
        priceChargedHalalas: 8000,
        discountHalalas: 0,
        partsCostHalalas: 0,
        otherCostHalalas: 0,
        amountPaidHalalas: 0, // Unpaid
        rule: onInvoiceRuleSnapshot,
      });

      expect(jobCOnInvoice.nominalCommissionHalalas).toBe(4000);
      expect(jobCOnInvoice.earnedCommissionHalalas).toBe(4000); // 40 SAR immediately earned
      expect(jobCOnInvoice.pendingCommissionHalalas).toBe(0);

      const totalEarnedCommission = (jobA.earnedCommissionHalalas + jobB.earnedCommissionHalalas + jobCOnInvoice.earnedCommissionHalalas) / 100;
      expect(totalEarnedCommission).toBe(225); // 100 + 85 + 40 = 225 SAR
    });
  });

  describe('Edge Cases and Additional Rules', () => {
    it('handles returned / refunded jobs by producing exact negative entries', () => {
      const returnedJob = calculateCommission({
        priceChargedHalalas: 20000, // 200 SAR
        discountHalalas: 0,
        partsCostHalalas: 0,
        otherCostHalalas: 0,
        amountPaidHalalas: 20000,
        isReturned: true,
        rule: defaultRuleSnapshot,
      });

      expect(returnedJob.finalPriceHalalas).toBe(-20000);
      expect(returnedJob.netProfitHalalas).toBe(-20000);
      expect(returnedJob.earnedCommissionHalalas).toBe(-10000);
      expect(returnedJob.shopShareHalalas).toBe(-10000);
    });

    it('handles gross_price commission base correctly', () => {
      const grossRuleSnapshot: CommissionRuleSnapshot = {
        ...defaultRuleSnapshot,
        base: 'gross_price',
        percent: 20, // 20% of gross
      };

      const job = calculateCommission({
        priceChargedHalalas: 50000, // 500 SAR
        discountHalalas: 5000,      // 50 SAR discount -> Gross 450 SAR
        partsCostHalalas: 15000,    // 150 SAR parts
        rule: grossRuleSnapshot,
      });

      expect(job.baseHalalas).toBe(45000); // 450 SAR gross
      expect(job.nominalCommissionHalalas).toBe(9000); // 20% of 450 = 90 SAR
    });

    it('handles fixed amount commission rule', () => {
      const fixedRuleSnapshot: CommissionRuleSnapshot = {
        ...defaultRuleSnapshot,
        rule_type: 'fixed',
        fixed_amount_halalas: 3000, // 30 SAR fixed
      };

      const job = calculateCommission({
        priceChargedHalalas: 20000,
        rule: fixedRuleSnapshot,
      });

      expect(job.nominalCommissionHalalas).toBe(3000); // 30 SAR
      expect(job.earnedCommissionHalalas).toBe(3000);
    });

    it('clamps commission with min_amount and max_amount per job', () => {
      const clampedRuleSnapshot: CommissionRuleSnapshot = {
        ...defaultRuleSnapshot,
        min_amount_halalas: 2000,  // Min 20 SAR
        max_amount_halalas: 10000, // Max 100 SAR
      };

      const lowJob = calculateCommission({
        priceChargedHalalas: 2000,
        rule: clampedRuleSnapshot,
      });
      expect(lowJob.nominalCommissionHalalas).toBe(2000);

      const highJob = calculateCommission({
        priceChargedHalalas: 50000,
        rule: clampedRuleSnapshot,
      });
      expect(highJob.nominalCommissionHalalas).toBe(10000);
    });

    it('calculates tiered monthly commission correctly', () => {
      const tieredRuleSnapshot: CommissionRuleSnapshot = {
        ...defaultRuleSnapshot,
        rule_type: 'tiered',
        tiers: [
          { upToHalalas: 300000, percent: 40 },
          { upToHalalas: null, percent: 50 },
        ],
      };

      const job1 = calculateCommission({
        priceChargedHalalas: 100000,
        cumulativeMonthlyBaseHalalas: 0,
        rule: tieredRuleSnapshot,
      });
      expect(job1.nominalCommissionHalalas).toBe(40000);

      const job2 = calculateCommission({
        priceChargedHalalas: 100000,
        cumulativeMonthlyBaseHalalas: 250000,
        rule: tieredRuleSnapshot,
      });
      expect(job2.nominalCommissionHalalas).toBe(45000);
    });

    it('calculates proportional commission on partial payments in on_collected mode', () => {
      const partialJob = calculateCommission({
        priceChargedHalalas: 20000,
        amountPaidHalalas: 10000,
        rule: defaultRuleSnapshot,
      });

      expect(partialJob.nominalCommissionHalalas).toBe(10000);
      expect(partialJob.earnedCommissionHalalas).toBe(5000);
      expect(partialJob.pendingCommissionHalalas).toBe(5000);
    });

    it('calculates commission percentage after deducting server cost (deduct_first)', () => {
      // 100 SAR job, 20 SAR server cost, 50% commission
      const jobDeductFirst50 = calculateCommission({
        priceChargedHalalas: 10000,
        serverCostHalalas: 2000,
        serverCostPaidBy: 'deduct_first',
        rule: defaultRuleSnapshot,
      });

      expect(jobDeductFirst50.baseHalalas).toBe(8000); // 80 SAR net after server deduction
      expect(jobDeductFirst50.nominalCommissionHalalas).toBe(4000); // 40 SAR (50% of 80 SAR)
      expect(jobDeductFirst50.shopShareHalalas).toBe(4000); // 40 SAR shop share
      expect(jobDeductFirst50.totalCostsHalalas).toBe(2000); // 20 SAR server cost

      // 100 SAR job, 20 SAR server cost, 40% commission on gross_price rule
      const gross40RuleSnapshot: CommissionRuleSnapshot = {
        ...defaultRuleSnapshot,
        base: 'gross_price',
        percent: 40,
      };

      const jobDeductFirst40 = calculateCommission({
        priceChargedHalalas: 10000,
        serverCostHalalas: 2000,
        serverCostPaidBy: 'deduct_first',
        rule: gross40RuleSnapshot,
      });

      expect(jobDeductFirst40.baseHalalas).toBe(8000); // Server cost is deducted from base
      expect(jobDeductFirst40.nominalCommissionHalalas).toBe(3200); // 32 SAR (40% of 80 SAR)
      expect(jobDeductFirst40.shopShareHalalas).toBe(4800); // 48 SAR (60% of 80 SAR)
      expect(jobDeductFirst40.totalCostsHalalas).toBe(2000); // 20 SAR server cost
    });

    it('does not create negative earned commission when returning an unpaid on_collected job', () => {
      const returnedUnpaid = calculateCommission({
        priceChargedHalalas: 10000,
        amountPaidHalalas: 0,
        isReturned: true,
        rule: defaultRuleSnapshot,
      });

      expect(returnedUnpaid.earnedCommissionHalalas).toBe(0);
      expect(returnedUnpaid.pendingCommissionHalalas).toBe(0);
    });

    it('preserves negative shop share when gross_price commission exceeds net profit', () => {
      const gross50Rule: CommissionRuleSnapshot = {
        ...defaultRuleSnapshot,
        base: 'gross_price',
        percent: 50,
      };
      const lossJob = calculateCommission({
        priceChargedHalalas: 10000, // 100 SAR
        partsCostHalalas: 8000,     // 80 SAR parts -> 20 SAR net
        rule: gross50Rule,          // 50 SAR commission on gross -> -30 SAR shop share
      });

      expect(lossJob.nominalCommissionHalalas).toBe(5000);
      expect(lossJob.shopShareHalalas).toBe(-3000);
    });
  });
});

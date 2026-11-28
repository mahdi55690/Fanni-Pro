// Pure Commission Engine for Fanni Pro
// All calculations are done in integer Halalas (1 SAR = 100 Halalas) to guarantee zero floating-point drift.

import type { CommissionRule, CommissionRuleSnapshot, ServerCostPaidBy } from '../types';

export interface CommissionCalculationInput {
  priceChargedHalalas: number;
  discountHalalas?: number;
  partsCostHalalas?: number;
  otherCostHalalas?: number;
  serverCostHalalas?: number;
  serverCostPaidBy?: ServerCostPaidBy;
  amountPaidHalalas?: number;
  isReturned?: boolean;
  rule: CommissionRuleSnapshot;
  // For monthly tiered calculations:
  cumulativeMonthlyBaseHalalas?: number;
}

export interface CommissionCalculationResult {
  baseHalalas: number;
  nominalCommissionHalalas: number;
  earnedCommissionHalalas: number;
  pendingCommissionHalalas: number;
  shopShareHalalas: number;
  finalPriceHalalas: number;
  netProfitHalalas: number;
  totalCostsHalalas: number;
}

/**
 * Creates an immutable snapshot of the active commission rule.
 */
export function snapshotRule(rule: CommissionRule): CommissionRuleSnapshot {
  return {
    id: rule.id,
    name: rule.name,
    base: rule.base,
    calc_mode: rule.calc_mode,
    rule_type: rule.rule_type,
    percent: rule.percent,
    fixed_amount_halalas: rule.fixed_amount_halalas,
    min_amount_halalas: rule.min_amount_halalas,
    max_amount_halalas: rule.max_amount_halalas,
    tiers: rule.tiers ? JSON.parse(JSON.stringify(rule.tiers)) : undefined,
  };
}

/**
 * Calculates tiered commission across monthly bracket thresholds.
 */
function calculateTieredCommission(
  base: number,
  cumulativeMonthlyBase: number,
  tiers: { upToHalalas: number | null; percent: number }[]
): number {
  if (!tiers || tiers.length === 0) return 0;
  
  let remainingBase = base;
  let currentAccumulated = cumulativeMonthlyBase;
  let totalCommission = 0;

  for (const tier of tiers) {
    if (remainingBase <= 0) break;

    if (tier.upToHalalas === null) {
      // Top bracket with no ceiling
      const chunk = remainingBase;
      totalCommission += Math.round((chunk * tier.percent) / 100);
      remainingBase = 0;
    } else {
      if (currentAccumulated < tier.upToHalalas) {
        const capacityInThisTier = tier.upToHalalas - currentAccumulated;
        const chunk = Math.min(remainingBase, capacityInThisTier);
        totalCommission += Math.round((chunk * tier.percent) / 100);
        remainingBase -= chunk;
        currentAccumulated += chunk;
      }
    }
  }

  return totalCommission;
}

/**
 * Pure calculation function for job commission.
 */
export function calculateCommission(input: CommissionCalculationInput): CommissionCalculationResult {
  const {
    priceChargedHalalas,
    discountHalalas = 0,
    partsCostHalalas = 0,
    otherCostHalalas = 0,
    serverCostHalalas = 0,
    serverCostPaidBy = 'shop',
    amountPaidHalalas,
    isReturned = false,
    rule,
    cumulativeMonthlyBaseHalalas = 0,
  } = input;

  const finalPriceHalalas = Math.max(0, priceChargedHalalas - discountHalalas);

  let effectiveShopCosts = partsCostHalalas + otherCostHalalas;
  let techCostDeduction = 0;

  if (serverCostHalalas > 0) {
    if (serverCostPaidBy === 'deduct_first') {
      // Deduct server cost from price first, then calculate commission on remainder
      effectiveShopCosts += serverCostHalalas;
    } else if (serverCostPaidBy === 'technician') {
      techCostDeduction = serverCostHalalas;
    } else if (serverCostPaidBy === 'split') {
      const half = Math.round(serverCostHalalas / 2);
      techCostDeduction = half;
      effectiveShopCosts += (serverCostHalalas - half);
    } else {
      // 'shop'
      effectiveShopCosts += serverCostHalalas;
    }
  }

  const totalCostsHalalas = effectiveShopCosts + techCostDeduction;
  const netProfitHalalas = Math.max(0, finalPriceHalalas - effectiveShopCosts);

  // 1. Determine base according to rule.base and server deduction choice
  let baseHalalas = 0;
  if (serverCostPaidBy === 'deduct_first' && serverCostHalalas > 0) {
    // Specifically calculate percentage after deducting server cost (and other parts/costs)
    baseHalalas = Math.max(0, finalPriceHalalas - serverCostHalalas - partsCostHalalas - otherCostHalalas);
  } else if (rule.base === 'gross_price') {
    baseHalalas = finalPriceHalalas;
  } else {
    // 'net_profit' (default)
    baseHalalas = netProfitHalalas;
  }

  // 2. Calculate nominal commission
  let nominalCommissionHalalas = 0;

  if (rule.rule_type === 'fixed') {
    nominalCommissionHalalas = rule.fixed_amount_halalas || 0;
  } else if (rule.rule_type === 'tiered' && rule.tiers && rule.tiers.length > 0) {
    nominalCommissionHalalas = calculateTieredCommission(
      baseHalalas,
      cumulativeMonthlyBaseHalalas,
      rule.tiers
    );
  } else {
    // 'percentage' (default)
    nominalCommissionHalalas = Math.round((baseHalalas * rule.percent) / 100);
  }

  // Deduct technician's share of server cost if paid by tech
  if (techCostDeduction > 0) {
    nominalCommissionHalalas = Math.max(0, nominalCommissionHalalas - techCostDeduction);
  }

  // Apply min / max clamps if defined
  if (rule.min_amount_halalas !== undefined && rule.min_amount_halalas !== null) {
    nominalCommissionHalalas = Math.max(nominalCommissionHalalas, rule.min_amount_halalas);
  }
  if (rule.max_amount_halalas !== undefined && rule.max_amount_halalas !== null) {
    nominalCommissionHalalas = Math.min(nominalCommissionHalalas, rule.max_amount_halalas);
  }

  // 3. Determine timing and earned vs pending
  let earnedCommissionHalalas = 0;
  let pendingCommissionHalalas = 0;

  const paidAmount = amountPaidHalalas !== undefined ? amountPaidHalalas : finalPriceHalalas;

  if (rule.calc_mode === 'on_invoice') {
    // On invoice: commission is earned immediately upon completion
    earnedCommissionHalalas = nominalCommissionHalalas;
    pendingCommissionHalalas = 0;
  } else {
    // 'on_collected': commission is earned proportionally to actual collected payment
    if (finalPriceHalalas === 0) {
      earnedCommissionHalalas = nominalCommissionHalalas;
      pendingCommissionHalalas = 0;
    } else if (paidAmount >= finalPriceHalalas) {
      earnedCommissionHalalas = nominalCommissionHalalas;
      pendingCommissionHalalas = 0;
    } else if (paidAmount <= 0) {
      earnedCommissionHalalas = 0;
      pendingCommissionHalalas = nominalCommissionHalalas;
    } else {
      // Partial payment
      earnedCommissionHalalas = Math.round((nominalCommissionHalalas * paidAmount) / finalPriceHalalas);
      pendingCommissionHalalas = nominalCommissionHalalas - earnedCommissionHalalas;
    }
  }

  // 4. Calculate shop share
  const shopShareHalalas = rule.base === 'gross_price'
    ? (netProfitHalalas - nominalCommissionHalalas)
    : Math.max(0, netProfitHalalas - nominalCommissionHalalas);

  // 5. Handle returns / cancellations (normalize -0 to 0)
  const neg = (n: number) => (n === 0 ? 0 : -n);
  if (isReturned) {
    return {
      baseHalalas: neg(baseHalalas),
      nominalCommissionHalalas: neg(nominalCommissionHalalas),
      earnedCommissionHalalas: neg(earnedCommissionHalalas),
      pendingCommissionHalalas: 0,
      shopShareHalalas: neg(shopShareHalalas),
      finalPriceHalalas: neg(finalPriceHalalas),
      netProfitHalalas: neg(netProfitHalalas),
      totalCostsHalalas: neg(totalCostsHalalas),
    };
  }

  return {
    baseHalalas,
    nominalCommissionHalalas,
    earnedCommissionHalalas,
    pendingCommissionHalalas,
    shopShareHalalas,
    finalPriceHalalas,
    netProfitHalalas,
    totalCostsHalalas,
  };
}

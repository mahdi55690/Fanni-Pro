// Report Generation and Dynamic Template Engine for Fanni Pro
// All sharing is strictly manual via WhatsApp Click-to-Chat, Clipboard, or Web Share.

import { db } from '../db';
import { halalasToSar } from './currency';
import type { Shop } from '../types';

export const DEFAULT_DAILY_TEMPLATE = `📊 تقرير يوم {date} — {shop}
عدد الأعمال: {count}
الإيراد: {revenue} ر.س
المصروفات: {costs} ر.س
صافي الربح: {net} ر.س
حصة الفني: {commission} ر.س
حصة المحل: {shop_share} ر.س
نقدي: {cash} | شبكة: {card} | تحويل: {transfer}
غير مدفوع: {unpaid} ر.س
فرق الصندوق: {diff} ر.س
أكثر الخدمات: {top_services}`;

export const DEFAULT_MONTHLY_TEMPLATE = `📈 تقرير شهر {month} — {shop}
إجمالي عدد الأعمال: {count}
إجمالي الإيرادات: {revenue} ر.س
تكاليف وقطع غيار: {costs} ر.س
صافي الربح الكلي: {net} ر.س
عمولة الفني المستحقة: {commission} ر.س
السلفيات المسحوبة: {advances} ر.س
صافي المستحق النهائي للفني: {net_due} ر.س
حصة المحل الإجمالية: {shop_share} ر.س
المبالغ المعلقة غير المدفوعة: {unpaid} ر.س`;

export interface DailyReportData {
  date: string;
  shopName: string;
  count: number;
  revenueHalalas: number;
  costsHalalas: number;
  netHalalas: number;
  commissionHalalas: number;
  shopShareHalalas: number;
  cashHalalas: number;
  cardHalalas: number;
  transferHalalas: number;
  unpaidHalalas: number;
  diffHalalas: number;
  topServices: string;
}

export async function generateDailyReportData(shop: Shop, date: string): Promise<DailyReportData> {
  const jobs = await db.jobs
    .where('shop_id')
    .equals(shop.id)
    .filter((j) => j.date === date)
    .toArray();

  const dailyClose = await db.dailyCloses
    .where('[shop_id+date]')
    .equals([shop.id, date])
    .first();

  const serviceTypes = await db.serviceTypes.where('shop_id').equals(shop.id).toArray();
  const serviceMap = new Map(serviceTypes.map((s) => [s.id, s.name_ar]));

  const allShopJobs = await db.jobs.where('shop_id').equals(shop.id).toArray();
  const jobsById = new Map(allShopJobs.map((j) => [j.id, j]));
  const allPayments = await db.payments.toArray();
  const paymentsByJobId = new Map<string, typeof allPayments>();
  for (const pay of allPayments) {
    const arr = paymentsByJobId.get(pay.job_id) || [];
    arr.push(pay);
    paymentsByJobId.set(pay.job_id, arr);
  }

  let count = 0;
  let revenueHalalas = 0;
  let costsHalalas = 0;
  let netHalalas = 0;
  let commissionHalalas = 0;
  let shopShareHalalas = 0;
  let cashHalalas = 0;
  let cardHalalas = 0;
  let transferHalalas = 0;
  let unpaidHalalas = 0;

  const serviceCounts = new Map<string, number>();

  for (const job of jobs) {
    if (job.status === 'returned') {
      commissionHalalas += job.earned_commission_halalas;
      shopShareHalalas += job.shop_share_halalas;
      continue;
    }

    count++;
    const finalPrice = Math.max(0, job.price_charged_halalas - job.discount_halalas);
    const costs = Math.max(0, job.parts_cost_halalas + job.other_cost_halalas + (job.server_cost_halalas || 0));
    const net = Math.max(0, finalPrice - costs);

    revenueHalalas += finalPrice;
    costsHalalas += costs;
    netHalalas += net;
    commissionHalalas += job.earned_commission_halalas;
    shopShareHalalas += job.shop_share_halalas;

    const jobPayments = paymentsByJobId.get(job.id) || [];
    if (jobPayments.length === 0) {
      if (job.payment_method === 'cash') cashHalalas += finalPrice;
      else if (job.payment_method === 'card') cardHalalas += finalPrice;
      else if (job.payment_method === 'transfer') transferHalalas += finalPrice;
      else if (job.payment_method === 'unpaid') unpaidHalalas += finalPrice;
    } else {
      const paidForJob = jobPayments.reduce((s, p) => s + p.amount_halalas, 0);
      unpaidHalalas += Math.max(0, finalPrice - paidForJob);
    }

    const srvName = serviceMap.get(job.service_type_id) || 'صيانة عامة';
    serviceCounts.set(srvName, (serviceCounts.get(srvName) || 0) + 1);
  }

  // Add all payments received on `date` (handles split and deferred collections on their actual date)
  for (const pay of allPayments) {
    if (!pay.date.startsWith(date)) continue;
    const parentJob = jobsById.get(pay.job_id);
    if (!parentJob || parentJob.status === 'returned') continue;

    if (pay.method === 'cash') cashHalalas += pay.amount_halalas;
    else if (pay.method === 'card') cardHalalas += pay.amount_halalas;
    else if (pay.method === 'transfer') transferHalalas += pay.amount_halalas;
  }

  // Top 3 services
  const topServicesArr = Array.from(serviceCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name, qty]) => `${name} (${qty})`);

  const topServices = topServicesArr.length > 0 ? topServicesArr.join('، ') : 'لا يوجد';
  const diffHalalas = dailyClose ? dailyClose.difference_halalas : 0;

  return {
    date,
    shopName: shop.name,
    count,
    revenueHalalas,
    costsHalalas,
    netHalalas,
    commissionHalalas,
    shopShareHalalas,
    cashHalalas,
    cardHalalas,
    transferHalalas,
    unpaidHalalas,
    diffHalalas,
    topServices,
  };
}

/**
 * Replaces tokens in template string.
 */
export function renderTemplate(template: string, data: DailyReportData): string {
  const diffSign = data.diffHalalas > 0 ? '+' : '';
  const diffStr = `${diffSign}${halalasToSar(data.diffHalalas)}`;

  return template
    .replace(/{date}/g, data.date)
    .replace(/{shop}/g, data.shopName)
    .replace(/{count}/g, String(data.count))
    .replace(/{revenue}/g, halalasToSar(data.revenueHalalas))
    .replace(/{costs}/g, halalasToSar(data.costsHalalas))
    .replace(/{net}/g, halalasToSar(data.netHalalas))
    .replace(/{commission}/g, halalasToSar(data.commissionHalalas))
    .replace(/{shop_share}/g, halalasToSar(data.shopShareHalalas))
    .replace(/{cash}/g, halalasToSar(data.cashHalalas))
    .replace(/{card}/g, halalasToSar(data.cardHalalas))
    .replace(/{transfer}/g, halalasToSar(data.transferHalalas))
    .replace(/{unpaid}/g, halalasToSar(data.unpaidHalalas))
    .replace(/{diff}/g, diffStr)
    .replace(/{top_services}/g, data.topServices);
}

/**
 * Builds the WhatsApp click-to-chat URL.
 */
export function buildWhatsAppLink(phone: string, text: string): string {
  const cleanPhone = phone.replace(/\D/g, '');
  const encodedText = encodeURIComponent(text);
  return `https://wa.me/${cleanPhone}?text=${encodedText}`;
}

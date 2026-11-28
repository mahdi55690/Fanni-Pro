import React from 'react';
import { useApp } from '../context/AppContext';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { formatCurrency } from '../utils/currency';
import { formatArabicDate, formatHijriDate } from '../utils/date';

interface PrintableReportProps {
  date: string;
}

export const PrintableReport: React.FC<PrintableReportProps> = ({ date }) => {
  const { shop, currentUser } = useApp();

  const jobs = useLiveQuery(
    () =>
      db.jobs
        .where('shop_id')
        .equals(shop?.id || '')
        .filter((j) => j.date === date)
        .sortBy('daily_number'),
    [shop?.id, date]
  ) || [];

  const dailyClose = useLiveQuery(
    () =>
      db.dailyCloses
        .where('[shop_id+date]')
        .equals([shop?.id || '', date])
        .first(),
    [shop?.id, date]
  );

  const serviceTypes = useLiveQuery(() => db.serviceTypes.where('shop_id').equals(shop?.id || '').toArray()) || [];
  const serviceMap = new Map(serviceTypes.map((s) => [s.id, s.name_ar]));

  let totalRevenueHalalas = 0;
  let totalCostsHalalas = 0;
  let totalCommissionHalalas = 0;
  let totalShopShareHalalas = 0;

  jobs.forEach((j) => {
    if (j.status === 'returned') {
      totalCommissionHalalas += j.earned_commission_halalas;
      totalShopShareHalalas += j.shop_share_halalas;
      return;
    }
    const finalPrice = Math.max(0, j.price_charged_halalas - j.discount_halalas);
    const costs = Math.max(0, j.parts_cost_halalas + j.other_cost_halalas + (j.server_cost_halalas || 0));
    totalRevenueHalalas += finalPrice;
    totalCostsHalalas += costs;
    totalCommissionHalalas += j.earned_commission_halalas;
    totalShopShareHalalas += j.shop_share_halalas;
  });

  const numSys = shop?.numeral_system;

  return (
    <div className="hidden print:block p-8 bg-white text-black font-sans text-right" dir="rtl">
      {/* Official Header */}
      <div className="flex justify-between items-center border-b-2 border-black pb-4 mb-6">
        <div>
          <h1 className="text-2xl font-black">{shop?.name || 'مركز صيانة الجوال'}</h1>
          <p className="text-sm text-gray-700 mt-1">تقرير إقفال اليومية ومستحقات الصيانة</p>
        </div>
        <div className="text-left font-mono text-xs text-gray-600">
          <div>التاريخ: {formatArabicDate(date)}</div>
          {shop?.hijri_enabled && <div>الموافق: {formatHijriDate(date)}</div>}
          <div>الفني: {currentUser?.name}</div>
        </div>
      </div>

      {/* Summary KPI Table */}
      <table className="w-full border-collapse border border-gray-400 mb-6 text-sm">
        <thead>
          <tr className="bg-gray-100 font-bold">
            <th className="border border-gray-400 p-2 text-center">عدد الأعمال</th>
            <th className="border border-gray-400 p-2 text-center">إجمالي الإيراد</th>
            <th className="border border-gray-400 p-2 text-center">التكاليف والقطع</th>
            <th className="border border-gray-400 p-2 text-center">صافي الربح</th>
            <th className="border border-gray-400 p-2 text-center">حصة الفني</th>
            <th className="border border-gray-400 p-2 text-center">حصة المحل</th>
          </tr>
        </thead>
        <tbody>
          <tr className="font-mono text-center font-bold">
            <td className="border border-gray-400 p-2">{jobs.length}</td>
            <td className="border border-gray-400 p-2">{formatCurrency(totalRevenueHalalas, { numeralSystem: numSys })}</td>
            <td className="border border-gray-400 p-2">{formatCurrency(totalCostsHalalas, { numeralSystem: numSys })}</td>
            <td className="border border-gray-400 p-2">{formatCurrency(totalRevenueHalalas - totalCostsHalalas, { numeralSystem: numSys })}</td>
            <td className="border border-gray-400 p-2 text-emerald-700">{formatCurrency(totalCommissionHalalas, { numeralSystem: numSys })}</td>
            <td className="border border-gray-400 p-2">{formatCurrency(totalShopShareHalalas, { numeralSystem: numSys })}</td>
          </tr>
        </tbody>
      </table>

      {/* Cash Drawer Reconciliation */}
      {dailyClose && (
        <div className="mb-6 p-4 border border-gray-300 rounded-lg bg-gray-50 text-xs">
          <h3 className="font-bold text-sm mb-2">مطابقة الصندوق (الكاش):</h3>
          <div className="grid grid-cols-3 gap-4 font-mono">
            <div>المتوقع: {formatCurrency(dailyClose.expected_cash_halalas, { numeralSystem: numSys })}</div>
            <div>المعدود الفعلي: {formatCurrency(dailyClose.counted_cash_halalas, { numeralSystem: numSys })}</div>
            <div>الفرق: {formatCurrency(dailyClose.difference_halalas, { numeralSystem: numSys })}</div>
          </div>
          {dailyClose.notes && <p className="mt-2 text-gray-600">ملاحظات: {dailyClose.notes}</p>}
        </div>
      )}

      {/* Itemized Job List */}
      <h3 className="font-bold text-base mb-3 border-b pb-1">تفاصيل سجل الأعمال المنجزة:</h3>
      <table className="w-full border-collapse border border-gray-300 text-xs">
        <thead>
          <tr className="bg-gray-100 font-bold">
            <th className="border border-gray-300 p-1.5 text-center">#</th>
            <th className="border border-gray-300 p-1.5 text-right">الجهاز والموديل</th>
            <th className="border border-gray-300 p-1.5 text-right">الخدمة</th>
            <th className="border border-gray-300 p-1.5 text-center">الدفع</th>
            <th className="border border-gray-300 p-1.5 text-center">السعر</th>
            <th className="border border-gray-300 p-1.5 text-center">القطع والسيرفر</th>
            <th className="border border-gray-300 p-1.5 text-center">عمولة الفني</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((j) => {
            const isReturned = j.status === 'returned';
            return (
              <tr key={j.id} className={`border-b border-gray-200 ${isReturned ? 'bg-red-50 text-gray-500' : ''}`}>
                <td className="border border-gray-300 p-1.5 text-center font-mono">#{j.daily_number}</td>
                <td className="border border-gray-300 p-1.5">
                  <span className={isReturned ? 'line-through' : ''}>{j.device_brand} {j.device_model}</span>
                  {isReturned && <span className="mr-1 text-[10px] font-bold text-red-600">(مسترجع)</span>}
                </td>
                <td className="border border-gray-300 p-1.5">{serviceMap.get(j.service_type_id) || 'صيانة'}</td>
                <td className="border border-gray-300 p-1.5 text-center">
                  {isReturned ? 'مسترجع' : j.payment_method === 'cash' ? 'نقدي' : j.payment_method === 'card' ? 'شبكة' : j.payment_method === 'transfer' ? 'تحويل' : j.payment_method === 'split' ? 'دفع مجزأ' : 'آجل'}
                </td>
                <td className="border border-gray-300 p-1.5 text-center font-mono">
                  {formatCurrency(isReturned ? 0 : j.price_charged_halalas - j.discount_halalas, { numeralSystem: numSys })}
                </td>
                <td className="border border-gray-300 p-1.5 text-center font-mono">
                  {formatCurrency(j.parts_cost_halalas + j.other_cost_halalas + (j.server_cost_halalas || 0), { numeralSystem: numSys })}
                </td>
                <td className={`border border-gray-300 p-1.5 text-center font-mono font-bold ${isReturned ? 'text-red-700' : 'text-emerald-700'}`}>
                  {formatCurrency(j.earned_commission_halalas, { numeralSystem: numSys })}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Signature Sign-off */}
      <div className="mt-12 pt-6 flex justify-between text-xs font-bold text-gray-700">
        <div>توقيع الفني: ___________________</div>
        <div>توقيع المالك / المشرف: ___________________</div>
      </div>
    </div>
  );
};

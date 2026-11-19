import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { formatCurrency } from '../utils/currency';
import { getTodayDateString } from '../utils/date';
import {
  Eye,
  Smartphone,
} from 'lucide-react';

export const OwnerReadOnlyView: React.FC = () => {
  const { shop, currentUser, serviceTypes } = useApp();
  const todayStr = getTodayDateString();
  const [selectedDate, setSelectedDate] = useState(todayStr);

  const jobs = useLiveQuery(
    () =>
      db.jobs
        .where('shop_id')
        .equals(shop?.id || '')
        .filter((j) => j.date === selectedDate)
        .sortBy('daily_number'),
    [shop?.id, selectedDate]
  ) || [];

  const dailyClose = useLiveQuery(
    () =>
      db.dailyCloses
        .where('[shop_id+date]')
        .equals([shop?.id || '', selectedDate])
        .first(),
    [shop?.id, selectedDate]
  );

  let totalRevenueHalalas = 0;
  let totalCostsHalalas = 0;
  let totalTechCommissionHalalas = 0;
  let totalShopShareHalalas = 0;

  jobs.forEach((j) => {
    if (j.status !== 'returned') {
      const finalPrice = Math.max(0, j.price_charged_halalas - j.discount_halalas);
      const costs = Math.max(0, j.parts_cost_halalas + j.other_cost_halalas);
      totalRevenueHalalas += finalPrice;
      totalCostsHalalas += costs;
      totalTechCommissionHalalas += j.earned_commission_halalas;
      totalShopShareHalalas += j.shop_share_halalas;
    }
  });

  const serviceMap = new Map(serviceTypes.map((s) => [s.id, s.name_ar]));

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col max-w-md mx-auto select-none pb-12">
      {/* Read-Only Banner */}
      <div className="bg-amber-500/20 border-b border-amber-500/30 p-2.5 text-center text-xs text-amber-300 font-bold flex items-center justify-center gap-1.5">
        <Eye className="w-4 h-4" />
        واجهة المالك (للقراءة والاطلاع فقط — صلاحيات العرض مفعلة)
      </div>

      {/* Header */}
      <header className="p-4 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h1 className="text-base font-black text-white">{shop?.name || 'مركز صيانة الجوال'}</h1>
          <p className="text-[11px] text-slate-400">الفني المسؤول: {currentUser?.name}</p>
        </div>

        <input
          type="date"
          value={selectedDate}
          onChange={(e) => setSelectedDate(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-1 text-xs text-slate-200 font-mono"
        />
      </header>

      <main className="p-4 space-y-4">
        {/* Shop Share Hero Card */}
        <div className="bg-gradient-to-br from-slate-800 to-slate-850 border border-slate-700 rounded-3xl p-4 shadow-xl">
          <div className="flex justify-between items-center text-xs text-slate-400 mb-1">
            <span>حصة المحل الصافية ليوم {selectedDate}</span>
            {dailyClose && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold">
                اليومية مقفلة ومطابقة
              </span>
            )}
          </div>
          <div className="text-3xl font-black text-white font-mono my-1">
            {formatCurrency(totalShopShareHalalas, { numeralSystem: shop?.numeral_system })}
          </div>
          <div className="flex justify-between text-xs text-slate-400 pt-2 border-t border-slate-700/60 mt-2">
            <span>الإيراد الكلي: <strong className="text-slate-200 font-mono">{formatCurrency(totalRevenueHalalas)}</strong></span>
            <span>عمولة الفني: <strong className="text-emerald-400 font-mono">{formatCurrency(totalTechCommissionHalalas)}</strong></span>
          </div>
        </div>

        {/* Cash Drawer Status */}
        {dailyClose && (
          <div className="p-3.5 rounded-2xl bg-slate-800/60 border border-slate-700/80 text-xs space-y-1">
            <div className="font-bold text-slate-200">مطابقة الصندوق للكاش:</div>
            <div className="flex justify-between font-mono text-slate-300">
              <span>المعدود بالصندوق: {formatCurrency(dailyClose.counted_cash_halalas)}</span>
              <span>الفرق: {formatCurrency(dailyClose.difference_halalas)}</span>
            </div>
          </div>
        )}

        {/* Jobs List */}
        <div className="space-y-2">
          <h2 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-emerald-400" />
            سجل العمليات ({jobs.length})
          </h2>

          {jobs.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">لا توجد عمليات مسجلة في هذا اليوم</p>
          ) : (
            jobs.map((j) => (
              <div key={j.id} className="p-3 rounded-xl bg-slate-800/60 border border-slate-750 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-white">
                    #{j.daily_number} {j.device_brand} {j.device_model}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {serviceMap.get(j.service_type_id) || 'صيانة'} •{' '}
                    {j.payment_method === 'cash' ? 'نقدي' : j.payment_method === 'card' ? 'شبكة' : j.payment_method === 'transfer' ? 'تحويل' : 'آجل'}
                  </div>
                </div>
                <div className="text-left font-mono">
                  <span className="font-bold text-white block">
                    {formatCurrency(j.price_charged_halalas - j.discount_halalas)}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    حصة المحل: {formatCurrency(j.shop_share_halalas)}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      </main>
    </div>
  );
};

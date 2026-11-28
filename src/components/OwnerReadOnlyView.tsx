import React, { useCallback, useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { formatCurrency } from '../utils/currency';
import { getTodayDateString } from '../utils/date';
import { syncEngine } from '../services/syncEngine';
import { isSupabaseConfigured } from '../lib/supabase';
import {
  Eye,
  Smartphone,
  Calendar,
  Lock,
  RefreshCw,
} from 'lucide-react';

export const OwnerReadOnlyView: React.FC = () => {
  const { shop, currentUser, serviceTypes } = useApp();
  const todayStr = getTodayDateString();
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefreshFromCloud = useCallback(async () => {
    if (!isSupabaseConfigured()) return;
    setIsRefreshing(true);
    try {
      if (shop?.id) {
        await syncEngine.pullRemoteChanges(shop.id);
      } else {
        await syncEngine.pullRemoteShop();
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [shop?.id]);

  useEffect(() => {
    void handleRefreshFromCloud();
  }, [handleRefreshFromCloud, selectedDate]);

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
  let totalNetHalalas = 0;
  let totalTechCommissionHalalas = 0;
  let totalShopShareHalalas = 0;

  jobs.forEach((j) => {
    if (j.status === 'returned') {
      totalTechCommissionHalalas += j.earned_commission_halalas;
      totalShopShareHalalas += j.shop_share_halalas;
      totalNetHalalas += (j.earned_commission_halalas + j.shop_share_halalas);
      return;
    }
    const finalPrice = Math.max(0, j.price_charged_halalas - j.discount_halalas);
    const serverCost = j.server_cost_halalas || 0;
    const costs = Math.max(0, j.parts_cost_halalas + j.other_cost_halalas + serverCost);
    totalRevenueHalalas += finalPrice;
    totalCostsHalalas += costs;
    totalNetHalalas += Math.max(0, finalPrice - costs);
    totalTechCommissionHalalas += j.earned_commission_halalas;
    totalShopShareHalalas += j.shop_share_halalas;
  });

  const serviceMap = new Map(serviceTypes.map((s) => [s.id, s.name_ar]));

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col w-full max-w-6xl mx-auto select-none p-4 sm:p-6 pb-12">
      {/* Read-Only Notice Banner */}
      <div className="bg-amber-500/15 border border-amber-500/30 rounded-2xl p-3 text-center text-xs text-amber-300 font-bold flex items-center justify-center gap-2 mb-4 shadow-sm">
        <Eye className="w-4 h-4" />
        لوحة متابعة المالك (للقراءة والاطلاع فقط — صلاحيات العرض مفعلة بدون حق التعديل)
      </div>

      {/* Header */}
      <header className="p-4 bg-slate-950/70 border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-3 mb-4 shadow-sm">
        <div>
          <h1 className="text-base sm:text-lg font-black text-white">{shop?.name || 'مركز صيانة الجوال'}</h1>
          <p className="text-xs text-slate-400">الفني المسؤول: {currentUser?.name}</p>
        </div>

        <div className="flex items-center gap-2">
          {isSupabaseConfigured() && (
            <button
              type="button"
              onClick={handleRefreshFromCloud}
              disabled={isRefreshing}
              className="py-1.5 px-3 rounded-xl bg-slate-850 border border-slate-700 hover:bg-slate-800 text-xs text-emerald-400 font-bold flex items-center gap-1.5 transition-colors disabled:opacity-60"
              title="تحديث البيانات مباشرة من السحابة"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{isRefreshing ? 'جاري التحديث...' : 'تحديث'}</span>
            </button>
          )}
          <Calendar className="w-4 h-4 text-emerald-400" />
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="bg-slate-850 border border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-200 font-mono"
          />
        </div>
      </header>

      <main className="space-y-4">
        {/* KPI Cards on Desktop (3 columns) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-gradient-to-br from-slate-800 to-slate-850 border border-slate-700 rounded-2xl p-4 shadow-lg">
            <div className="flex justify-between items-center text-xs text-slate-400 mb-1">
              <span>حصة المحل الصافية</span>
              {dailyClose && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-bold flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  مقفلة ومطابقة
                </span>
              )}
            </div>
            <div className="text-2xl sm:text-3xl font-black text-white font-mono my-1">
              {formatCurrency(totalShopShareHalalas, { numeralSystem: shop?.numeral_system })}
            </div>
            <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-700/60">
              صافي أرباح المحل لليوم
            </div>
          </div>

          <div className="bg-slate-800/70 border border-slate-700 rounded-2xl p-4 flex flex-col justify-between">
            <span className="text-xs text-slate-400 font-semibold mb-1">إجمالي الإيرادات لليوم</span>
            <div className="text-2xl font-black text-white font-mono my-1">
              {formatCurrency(totalRevenueHalalas, { numeralSystem: shop?.numeral_system })}
            </div>
            <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-700/60">
              التكاليف: <strong className="text-slate-300 font-mono">{formatCurrency(totalCostsHalalas, { numeralSystem: shop?.numeral_system })}</strong>
            </div>
          </div>

          <div className="bg-slate-800/70 border border-slate-700 rounded-2xl p-4 flex flex-col justify-between">
            <span className="text-xs text-slate-400 font-semibold mb-1">عمولة الفني المستحقة</span>
            <div className="text-2xl font-black text-emerald-400 font-mono my-1">
              {formatCurrency(totalTechCommissionHalalas, { numeralSystem: shop?.numeral_system })}
            </div>
            <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-700/60">
              صافي الأرباح: <strong className="text-slate-200 font-mono">{formatCurrency(totalNetHalalas, { numeralSystem: shop?.numeral_system })}</strong>
            </div>
          </div>
        </div>

        {/* Cash Drawer Status */}
        {dailyClose && (
          <div className="p-4 rounded-2xl bg-slate-800/60 border border-slate-700/80 text-xs flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-400" />
              <span className="font-bold text-slate-200">مطابقة الصندوق للكاش:</span>
            </div>
            <div className="flex items-center gap-4 font-mono text-slate-300 text-sm">
              <span>المعدود: <strong className="text-white">{formatCurrency(dailyClose.counted_cash_halalas, { numeralSystem: shop?.numeral_system })}</strong></span>
              <span>الفرق: <strong className={dailyClose.difference_halalas === 0 ? 'text-emerald-400' : 'text-rose-400'}>{formatCurrency(dailyClose.difference_halalas, { numeralSystem: shop?.numeral_system })}</strong></span>
            </div>
          </div>
        )}

        {/* Jobs List (Desktop Table) */}
        <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-700/60">
            <h2 className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-emerald-400" />
              سجل العمليات لليوم ({jobs.length})
            </h2>
            <span className="text-[11px] text-slate-400">قراءة فقط</span>
          </div>

          {jobs.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-8">لا توجد عمليات مسجلة في هذا اليوم</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-700 text-slate-400 font-semibold bg-slate-900/60">
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">الجهاز والموديل</th>
                    <th className="py-2.5 px-3">الخدمة</th>
                    <th className="py-2.5 px-3 text-center">طريقة الدفع</th>
                    <th className="py-2.5 px-3 text-left">السعر</th>
                    <th className="py-2.5 px-3 text-left">حصة المحل</th>
                    <th className="py-2.5 px-3 text-left">عمولة الفني</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {jobs.map((j) => (
                    <tr key={j.id} className={j.status === 'returned' ? 'opacity-70 bg-rose-950/20' : 'hover:bg-slate-800/60 transition-colors'}>
                      <td className="py-2.5 px-3 font-mono font-bold text-slate-400">#{j.daily_number}</td>
                      <td className="py-2.5 px-3 text-white font-medium">
                        <span className={j.status === 'returned' ? 'line-through text-slate-400' : ''}>
                          {j.device_brand} {j.device_model}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-300">{serviceMap.get(j.service_type_id) || 'صيانة'}</td>
                      <td className="py-2.5 px-3 text-center">
                        {j.status === 'returned' ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-400 border border-rose-500/30">
                            مسترجع
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 border border-slate-700 text-slate-300">
                            {j.payment_method === 'cash' ? 'نقدي' : j.payment_method === 'card' ? 'شبكة' : j.payment_method === 'transfer' ? 'تحويل' : j.payment_method === 'split' ? 'دفع مجزأ' : 'آجل'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-left font-mono font-bold text-slate-200">
                        {formatCurrency(j.price_charged_halalas - j.discount_halalas, { numeralSystem: shop?.numeral_system })}
                      </td>
                      <td className="py-2.5 px-3 text-left font-mono font-bold text-white">
                        {formatCurrency(j.shop_share_halalas, { numeralSystem: shop?.numeral_system })}
                      </td>
                      <td className="py-2.5 px-3 text-left font-mono text-emerald-400">
                        {formatCurrency(j.earned_commission_halalas, { numeralSystem: shop?.numeral_system })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

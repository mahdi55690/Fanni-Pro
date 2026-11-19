import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { formatCurrency } from '../utils/currency';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import {
  TrendingUp,
  PieChart,
  Sparkles,
} from 'lucide-react';

export const MonthAnalytics: React.FC = () => {
  const { shop } = useApp();

  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = String(now.getMonth() + 1).padStart(2, '0');

  const [selectedMonth, setSelectedMonth] = useState(`${currentYear}-${currentMonth}`);

  const jobs = useLiveQuery(
    () =>
      db.jobs
        .where('shop_id')
        .equals(shop?.id || '')
        .filter((j) => j.date.startsWith(selectedMonth))
        .toArray(),
    [shop?.id, selectedMonth]
  ) || [];

  const serviceTypes = useLiveQuery(() => db.serviceTypes.where('shop_id').equals(shop?.id || '').toArray()) || [];
  const serviceMap = new Map(serviceTypes.map((s) => [s.id, s.name_ar]));

  const dailyMap = new Map<string, { date: string; day: string; revenue: number; commission: number }>();

  let totalGrossHalalas = 0;
  let totalCostsHalalas = 0;
  let totalNetHalalas = 0;
  let totalCommissionHalalas = 0;
  let totalShopShareHalalas = 0;

  const serviceBreakdown = new Map<string, { count: number; revenueHalalas: number }>();

  jobs.forEach((j) => {
    if (j.status === 'returned') return;

    const finalPrice = Math.max(0, j.price_charged_halalas - j.discount_halalas);
    const costs = Math.max(0, j.parts_cost_halalas + j.other_cost_halalas);
    const net = Math.max(0, finalPrice - costs);

    totalGrossHalalas += finalPrice;
    totalCostsHalalas += costs;
    totalNetHalalas += net;
    totalCommissionHalalas += j.earned_commission_halalas;
    totalShopShareHalalas += j.shop_share_halalas;

    const dayNum = j.date.split('-')[2];
    const prev = dailyMap.get(dayNum) || {
      date: j.date,
      day: dayNum,
      revenue: 0,
      commission: 0,
    };
    prev.revenue += finalPrice / 100;
    prev.commission += j.earned_commission_halalas / 100;
    dailyMap.set(dayNum, prev);

    const srvName = serviceMap.get(j.service_type_id) || 'خدمة عامة';
    const srvData = serviceBreakdown.get(srvName) || { count: 0, revenueHalalas: 0 };
    srvData.count += 1;
    srvData.revenueHalalas += finalPrice;
    serviceBreakdown.set(srvName, srvData);
  });

  const chartData = Array.from(dailyMap.values()).sort((a, b) => parseInt(a.day, 10) - parseInt(b.day, 10));

  const sortedServices = Array.from(serviceBreakdown.entries())
    .sort((a, b) => b[1].revenueHalalas - a[1].revenueHalalas)
    .slice(0, 5);

  return (
    <div className="flex-1 flex flex-col bg-slate-900 text-slate-100 max-w-md mx-auto w-full select-none pb-20">
      {/* Header with Month Switcher */}
      <header className="p-4 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h1 className="text-base font-black text-white flex items-center gap-1.5">
            <TrendingUp className="w-5 h-5 text-emerald-400" />
            تحليلات الشهر
          </h1>
          <p className="text-[11px] text-slate-400">إحصائيات الإيرادات والأرباح اليومية</p>
        </div>

        <input
          type="month"
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-500"
        />
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar">
        {/* Month KPI Summary Cards */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="col-span-2 bg-gradient-to-br from-emerald-950/60 via-slate-850 to-slate-900 border border-emerald-500/40 rounded-2xl p-4 shadow-xl">
            <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5 mb-1">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              عمولة الفني التراكمية للشهر
            </span>
            <div className="text-3xl font-black text-emerald-400 font-mono">
              {formatCurrency(totalCommissionHalalas, { numeralSystem: shop?.numeral_system })}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 pt-2 border-t border-slate-700/50">
              <span>حصة المحل: <strong className="text-slate-200 font-mono">{formatCurrency(totalShopShareHalalas, { numeralSystem: shop?.numeral_system })}</strong></span>
              <span>صافي الأرباح: <strong className="text-slate-200 font-mono">{formatCurrency(totalNetHalalas, { numeralSystem: shop?.numeral_system })}</strong></span>
            </div>
          </div>

          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-3">
            <span className="block text-[11px] text-slate-400 font-medium mb-0.5">إجمالي الإيرادات</span>
            <span className="text-lg font-black text-white font-mono">
              {formatCurrency(totalGrossHalalas, { numeralSystem: shop?.numeral_system })}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">{jobs.length} عملية صيانة</span>
          </div>

          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-3">
            <span className="block text-[11px] text-slate-400 font-medium mb-0.5">قطع الغيار والتكاليف</span>
            <span className="text-lg font-black text-slate-300 font-mono">
              {formatCurrency(totalCostsHalalas, { numeralSystem: shop?.numeral_system })}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">
              مخصومة من الأرباح
            </span>
          </div>
        </div>

        {/* Daily Bar Chart */}
        <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-200 mb-2">
            <span>مخطط الإيراد والعمولة اليومي (ر.س)</span>
            <div className="flex items-center gap-2 text-[10px]">
              <span className="flex items-center gap-1 text-emerald-400">
                <span className="w-2 h-2 rounded-full bg-emerald-400" />
                عمولة الفني
              </span>
              <span className="flex items-center gap-1 text-slate-400">
                <span className="w-2 h-2 rounded-full bg-slate-500" />
                الإيراد
              </span>
            </div>
          </div>

          {chartData.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-xs text-slate-500">
              لا توجد بيانات لهذا الشهر
            </div>
          ) : (
            <div className="h-44 w-full" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                  <XAxis dataKey="day" stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={10} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '8px',
                      fontSize: '11px',
                    }}
                  />
                  <Bar dataKey="revenue" fill="#64748b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="commission" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Top Profitable Services */}
        <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-3.5 space-y-2.5">
          <h2 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
            <PieChart className="w-4 h-4 text-emerald-400" />
            أكثر الخدمات طلباً وربحية في الشهر
          </h2>

          {sortedServices.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">لا توجد خدمات مسجلة</p>
          ) : (
            <div className="space-y-2">
              {sortedServices.map(([name, srv]) => (
                <div key={name} className="flex items-center justify-between p-2 rounded-xl bg-slate-900/60 border border-slate-750">
                  <div>
                    <div className="text-xs font-bold text-white">{name}</div>
                    <div className="text-[10px] text-slate-400">{srv.count} عمليات</div>
                  </div>
                  <div className="text-left font-mono font-bold text-xs text-emerald-400">
                    {formatCurrency(srv.revenueHalalas, { numeralSystem: shop?.numeral_system })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

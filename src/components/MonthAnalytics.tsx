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
  Calendar,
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

    const finalPrice = Math.max(0, jobPrice(j));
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

  function jobPrice(j: { price_charged_halalas: number; discount_halalas: number }) {
    return j.price_charged_halalas - j.discount_halalas;
  }

  const chartData = Array.from(dailyMap.values()).sort((a, b) => parseInt(a.day, 10) - parseInt(b.day, 10));

  const sortedServices = Array.from(serviceBreakdown.entries())
    .sort((a, b) => b[1].revenueHalalas - a[1].revenueHalalas)
    .slice(0, 6);

  return (
    <div className="flex-1 flex flex-col bg-slate-900 text-slate-100 w-full max-w-6xl mx-auto select-none">
      {/* Header with Month Switcher */}
      <header className="p-4 bg-slate-950/70 border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-3 mb-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-black text-white">تحليلات الأداء الشهري</h1>
            <p className="text-xs text-slate-400">إحصائيات الإيرادات والأرباح اليومية لجميع الأجهزة</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 font-bold flex items-center gap-1">
            <Calendar className="w-4 h-4 text-emerald-400" />
            الشهر:
          </span>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="bg-slate-850 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-500"
          />
        </div>
      </header>

      {/* Month KPI Summary Cards (2 cols mobile, 4 cols desktop) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        {/* 1. Tech Commission Card */}
        <div className="col-span-2 md:col-span-1 bg-gradient-to-br from-emerald-950/70 via-slate-850 to-slate-900 border border-emerald-500/40 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
          <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5 mb-1">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            عمولة الفني التراكمية
          </span>
          <div className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono my-1">
            {formatCurrency(totalCommissionHalalas, { numeralSystem: shop?.numeral_system })}
          </div>
          <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-700/50">
            صافي الأرباح: <strong className="text-white font-mono">{formatCurrency(totalNetHalalas, { numeralSystem: shop?.numeral_system })}</strong>
          </div>
        </div>

        {/* 2. Shop Share */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex flex-col justify-between shadow-sm">
          <span className="block text-xs text-slate-400 font-semibold mb-1">حصة المحل الإجمالية</span>
          <div className="text-xl sm:text-2xl font-black text-white font-mono my-1">
            {formatCurrency(totalShopShareHalalas, { numeralSystem: shop?.numeral_system })}
          </div>
          <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-700/50">
            أرباح المحل من صيانة الشهر
          </div>
        </div>

        {/* 3. Total Gross Revenue */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex flex-col justify-between shadow-sm">
          <span className="block text-xs text-slate-400 font-semibold mb-1">إجمالي الإيرادات</span>
          <div className="text-xl sm:text-2xl font-black text-white font-mono my-1">
            {formatCurrency(totalGrossHalalas, { numeralSystem: shop?.numeral_system })}
          </div>
          <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-700/50">
            إجمالي عدد العمليات: <strong className="text-emerald-400 font-mono">{jobs.length}</strong>
          </div>
        </div>

        {/* 4. Costs & Parts */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex flex-col justify-between shadow-sm">
          <span className="block text-xs text-slate-400 font-semibold mb-1">قطع الغيار والتكاليف</span>
          <div className="text-xl sm:text-2xl font-black text-slate-300 font-mono my-1">
            {formatCurrency(totalCostsHalalas, { numeralSystem: shop?.numeral_system })}
          </div>
          <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-700/50">
            مخصومة تلقائياً من الأرباح
          </div>
        </div>
      </div>

      {/* Main Grid: Chart on Left (8 cols) & Top Services on Right (4 cols) on Desktop */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Daily Bar Chart */}
        <div className="md:col-span-8 bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-200 pb-2 border-b border-slate-700/60">
            <span>مخطط الإيراد والعمولة اليومي (ر.س)</span>
            <div className="flex items-center gap-3 text-xs">
              <span className="flex items-center gap-1.5 text-emerald-400">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                عمولة الفني
              </span>
              <span className="flex items-center gap-1.5 text-slate-400">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-500" />
                الإيراد الكلي
              </span>
            </div>
          </div>

          {chartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-slate-500">
              لا توجد بيانات مسجلة لهذا الشهر
            </div>
          ) : (
            <div className="h-72 w-full pt-2" dir="ltr">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" vertical={false} />
                  <XAxis dataKey="day" stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <YAxis stroke="#94a3b8" fontSize={11} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#334155',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#fff',
                    }}
                  />
                  <Bar dataKey="revenue" fill="#64748b" radius={[4, 4, 0, 0]} name="الإيراد" />
                  <Bar dataKey="commission" fill="#10b981" radius={[4, 4, 0, 0]} name="عمولة الفني" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Top Profitable Services */}
        <div className="md:col-span-4 bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-700/60">
            <h2 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <PieChart className="w-4 h-4 text-emerald-400" />
              الخدمات الأكثر طلباً وربحية
            </h2>
            <span className="text-[10px] text-slate-400">أعلى 6 خدمات</span>
          </div>

          {sortedServices.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">لا توجد خدمات مسجلة</p>
          ) : (
            <div className="space-y-2">
              {sortedServices.map(([name, srv]) => (
                <div key={name} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-900/60 border border-slate-750">
                  <div className="min-w-0 pr-2">
                    <div className="text-xs font-bold text-white truncate">{name}</div>
                    <div className="text-[10px] text-slate-400 font-medium">{srv.count} عمليات صيانة</div>
                  </div>
                  <div className="text-left font-mono font-bold text-xs text-emerald-400 shrink-0">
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

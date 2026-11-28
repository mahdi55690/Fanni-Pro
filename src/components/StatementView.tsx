import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { formatCurrency, halalasToSar } from '../utils/currency';
import { buildWhatsAppLink } from '../utils/reports';
import * as XLSX from 'xlsx';
import {
  FileText,
  Printer,
  Download,
  MinusCircle,
  PlusCircle,
  CheckCircle2,
  MessageCircle,
  Calendar,
} from 'lucide-react';

export const StatementView: React.FC = () => {
  const { shop, currentUser, updateShop } = useApp();

  const [selectedMonth, setSelectedMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  });

  const jobs = useLiveQuery(
    () =>
      db.jobs
        .where('shop_id')
        .equals(shop?.id || '')
        .filter((j) => j.date.startsWith(selectedMonth))
        .sortBy('date'),
    [shop?.id, selectedMonth]
  ) || [];

  const advances = useLiveQuery(
    () =>
      db.advances
        .where('shop_id')
        .equals(shop?.id || '')
        .filter((a) => a.date.startsWith(selectedMonth))
        .toArray(),
    [shop?.id, selectedMonth]
  ) || [];

  const expenses = useLiveQuery(
    () =>
      db.expenses
        .where('shop_id')
        .equals(shop?.id || '')
        .filter((e) => e.date.startsWith(selectedMonth) && e.deduct_from_commission)
        .toArray(),
    [shop?.id, selectedMonth]
  ) || [];

  const serviceTypes = useLiveQuery(() => db.serviceTypes.where('shop_id').equals(shop?.id || '').toArray()) || [];
  const serviceMap = new Map(serviceTypes.map((s) => [s.id, s.name_ar]));

  let totalCommissionEarnedHalalas = 0;
  let totalPendingCommissionHalalas = 0;
  let totalRevenueHalalas = 0;

  jobs.forEach((j) => {
    totalCommissionEarnedHalalas += j.earned_commission_halalas;
    totalPendingCommissionHalalas += j.pending_commission_halalas;
    if (j.status !== 'returned') {
      totalRevenueHalalas += j.price_charged_halalas - j.discount_halalas;
    }
  });

  const totalAdvancesHalalas = advances
    .filter((a) => !a.settled)
    .reduce((sum, a) => sum + a.amount_halalas, 0);
  const totalSettledAdvancesHalalas = advances
    .filter((a) => a.settled)
    .reduce((sum, a) => sum + a.amount_halalas, 0);
  const totalDeductedExpensesHalalas = expenses.reduce((sum, e) => sum + e.amount_halalas, 0);

  const netDueToTechnicianHalalas =
    totalCommissionEarnedHalalas - totalAdvancesHalalas - totalDeductedExpensesHalalas;

  const handleExportExcel = () => {
    const dataRows = jobs.map((j) => ({
      'التاريخ': j.date,
      'رقم العملية': `#${j.daily_number}`,
      'الجهاز': `${j.device_brand} ${j.device_model}`,
      'نوع الخدمة': serviceMap.get(j.service_type_id) || 'صيانة',
      'طريقة الدفع': j.payment_method === 'cash' ? 'نقدي' : j.payment_method === 'card' ? 'شبكة' : j.payment_method === 'transfer' ? 'تحويل' : j.payment_method === 'split' ? 'دفع مجزأ' : 'آجل',
      'السعر (ر.س)': halalasToSar(j.price_charged_halalas - j.discount_halalas),
      'تكلفة السيرفر (ر.س)': halalasToSar(j.server_cost_halalas || 0),
      'التكلفة الإجمالية (ر.س)': halalasToSar(j.parts_cost_halalas + j.other_cost_halalas + (j.server_cost_halalas || 0)),
      'عمولة الفني (ر.س)': halalasToSar(j.earned_commission_halalas),
      'حصة المحل (ر.س)': halalasToSar(j.shop_share_halalas),
      'الحالة': j.status === 'returned' ? 'مسترجع' : 'مكتمل',
    }));

    const summaryRows = [
      { 'البيان': 'إجمالي الإيرادات', 'المبلغ (ر.س)': halalasToSar(totalRevenueHalalas) },
      { 'البيان': 'إجمالي عمولات الفني المكتسبة', 'المبلغ (ر.س)': halalasToSar(totalCommissionEarnedHalalas) },
      { 'البيان': 'إجمالي السلفيات المسحوبة', 'المبلغ (ر.س)': halalasToSar(totalAdvancesHalalas) },
      { 'البيان': 'المصروفات المخصومة', 'المبلغ (ر.س)': halalasToSar(totalDeductedExpensesHalalas) },
      { 'البيان': 'صافي المبلغ النهائي المستحق للفني', 'المبلغ (ر.س)': halalasToSar(netDueToTechnicianHalalas) },
    ];

    const wb = XLSX.utils.book_new();
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    const wsJobs = XLSX.utils.json_to_sheet(dataRows);

    XLSX.utils.book_append_sheet(wb, wsSummary, 'ملخص الحساب');
    XLSX.utils.book_append_sheet(wb, wsJobs, 'سجل العمليات');

    XLSX.writeFile(wb, `كشف_حساب_فني_برو_${selectedMonth}.xlsx`);
  };

  const handleShareWhatsApp = () => {
    let targetPhone = (shop?.owner_whatsapp || '').replace(/\D/g, '');
    if (!targetPhone) {
      const entered = window.prompt('يرجى إدخال رقم واتساب المالك للمشاركة (مثال: 05XXXXXXXX):');
      if (!entered) return;
      let p = entered.replace(/\D/g, '');
      if (p.startsWith('05')) p = '966' + p.substring(1);
      else if (p.startsWith('5')) p = '966' + p;
      targetPhone = p;
      if (shop?.id) {
        updateShop({ owner_whatsapp: targetPhone }).catch(() => {});
      }
    }

    const text = `📋 كشف الحساب الشهري — ${shop?.name || 'مركز الصيانة'}
شهر: ${selectedMonth}
الفني: ${currentUser?.name || 'فني الصيانة'}
عدد العمليات: ${jobs.length}

💰 إجمالي العمولات المكتسبة: ${halalasToSar(totalCommissionEarnedHalalas)} ر.س
➖ إجمالي السلفيات المأخوذة: ${halalasToSar(totalAdvancesHalalas)} ر.س
➖ المصروفات المخصومة: ${halalasToSar(totalDeductedExpensesHalalas)} ر.س
━━━━━━━━━━━━━━━━━
✅ صافي المستحق النهائي للفني: ${halalasToSar(netDueToTechnicianHalalas)} ر.س
(المبالغ المعلقة غير المحصلة: ${halalasToSar(totalPendingCommissionHalalas)} ر.س)`;

    const url = buildWhatsAppLink(targetPhone, text);
    window.open(url, '_blank');
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-900 text-slate-100 w-full max-w-6xl mx-auto select-none">
      {/* Header */}
      <header className="p-4 bg-slate-950/70 border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-3 mb-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-black text-white">كشف الحساب والمخالصة الشهرية</h1>
            <p className="text-xs text-slate-400">تصفية العمولات والسلفيات بحيادية تامة لمنع النزاعات</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-850 border border-slate-700 rounded-xl px-2.5 py-1.5">
            <Calendar className="w-4 h-4 text-emerald-400" />
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="bg-transparent text-xs text-slate-200 font-mono focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="py-2 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black transition-all flex items-center gap-1.5 shadow-md"
          >
            <MessageCircle className="w-4 h-4" />
            <span className="hidden sm:inline">إرسال للمالك واتساب</span>
            <span className="sm:hidden">واتساب</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="py-2 px-3 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold hover:bg-slate-750 transition-all flex items-center gap-1.5"
          >
            <Download className="w-4 h-4 text-sky-400" />
            <span className="hidden sm:inline">تصدير إكسل</span>
            <span className="sm:hidden">Excel</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="py-2 px-3 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold hover:bg-slate-750 transition-all flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4 text-purple-400" />
            طباعة
          </button>
        </div>
      </header>

      {/* Dispute-Free Net Due Hero Card (Full Width on Desktop) */}
      <div className="bg-gradient-to-br from-emerald-950/80 via-slate-850 to-slate-900 border-2 border-emerald-500/50 rounded-3xl p-5 sm:p-6 shadow-2xl mb-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-300 font-bold mb-2">
          <span className="flex items-center gap-2 text-sm">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            صافي المبلغ النهائي المستحق للفني لشهر {selectedMonth}
          </span>
          <span className="font-mono text-xs px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
            معادلة التصفية المعتمدة
          </span>
        </div>

        <div className="text-3xl sm:text-4xl font-black text-emerald-400 font-mono tracking-tight my-3">
          {formatCurrency(netDueToTechnicianHalalas, { numeralSystem: shop?.numeral_system })}
        </div>

        {/* Calculation Equation Breakdown */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-700/60 text-xs">
          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-300">
              <PlusCircle className="w-4 h-4 text-emerald-400" />
              العمولات المكتسبة:
            </span>
            <strong className="font-mono text-emerald-300 text-sm">
              {formatCurrency(totalCommissionEarnedHalalas, { numeralSystem: shop?.numeral_system })}
            </strong>
          </div>

          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-300">
              <MinusCircle className="w-4 h-4 text-rose-400" />
              السلفيات المسحوبة:
            </span>
            <strong className="font-mono text-rose-300 text-sm">
              - {formatCurrency(totalAdvancesHalalas, { numeralSystem: shop?.numeral_system })}
            </strong>
          </div>

          <div className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-slate-300">
              <MinusCircle className="w-4 h-4 text-rose-400" />
              مصروفات مخصومة:
            </span>
            <strong className="font-mono text-rose-300 text-sm">
              - {formatCurrency(totalDeductedExpensesHalalas, { numeralSystem: shop?.numeral_system })}
            </strong>
          </div>
        </div>
      </div>

      {/* Main Content: Advances Ledger & Detailed Job Audit Table */}
      <div className="space-y-4">
        {/* Advances History Table */}
        <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-700/60">
            <h2 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <MinusCircle className="w-4 h-4 text-rose-400" />
              سجل السلفيات المأخوذة خلال الشهر ({advances.length})
            </h2>
            <div className="flex items-center gap-3 text-xs font-mono font-bold">
              <span className="text-rose-300">
                تُخصم الآن: {formatCurrency(totalAdvancesHalalas, { numeralSystem: shop?.numeral_system })}
              </span>
              {totalSettledAdvancesHalalas > 0 && (
                <span className="text-emerald-400 text-[11px]">
                  (مسواة مسبقاً: {formatCurrency(totalSettledAdvancesHalalas, { numeralSystem: shop?.numeral_system })})
                </span>
              )}
            </div>
          </div>

          {advances.length === 0 ? (
            <p className="text-xs text-slate-500 py-3 text-center">لا توجد سلفيات مسجلة لهذا الشهر</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
              {advances.map((adv) => (
                <div key={adv.id} className="p-3 rounded-xl bg-slate-900/60 border border-slate-750 flex items-center justify-between text-xs">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold text-slate-200">{adv.note || 'سلفة نقدية'}</span>
                      <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold ${
                        adv.settled ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-300'
                      }`}>
                        {adv.settled ? 'تمت التسوية' : 'تُخصم'}
                      </span>
                    </div>
                    <span className="text-[10px] text-slate-400 block mt-0.5">{adv.date}</span>
                  </div>
                  <strong className={`font-mono text-sm ${adv.settled ? 'text-slate-500 line-through' : 'text-rose-400'}`}>
                    {formatCurrency(adv.amount_halalas, { numeralSystem: shop?.numeral_system })}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Detailed Month Jobs Ledger */}
        <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-slate-700/60">
            <h2 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-emerald-400" />
              سجل تفاصيل العمليات الخاضعة للعمولة ({jobs.length} عمل)
            </h2>
            <span className="text-xs text-slate-400">شفافية كاملة</span>
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-right text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-700 text-slate-400 font-semibold bg-slate-900/60">
                  <th className="py-2.5 px-3">التاريخ</th>
                  <th className="py-2.5 px-3">#</th>
                  <th className="py-2.5 px-3">الجهاز والموديل</th>
                  <th className="py-2.5 px-3">نوع الخدمة</th>
                  <th className="py-2.5 px-3 text-center">الدفع</th>
                  <th className="py-2.5 px-3 text-left">السعر</th>
                  <th className="py-2.5 px-3 text-left">القطع والتكاليف</th>
                  <th className="py-2.5 px-3 text-left">عمولة الفني</th>
                  <th className="py-2.5 px-3 text-left">حصة المحل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {jobs.map((j) => (
                  <tr key={j.id} className="hover:bg-slate-800/60 transition-colors">
                    <td className="py-2.5 px-3 font-mono text-slate-400">{j.date}</td>
                    <td className="py-2.5 px-3 font-mono font-bold text-slate-300">#{j.daily_number}</td>
                    <td className="py-2.5 px-3 text-white font-medium">{j.device_brand} {j.device_model}</td>
                    <td className="py-2.5 px-3 text-slate-300">{serviceMap.get(j.service_type_id) || 'صيانة'}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 border border-slate-700 text-slate-300">
                        {j.payment_method === 'cash' ? 'نقدي' : j.payment_method === 'card' ? 'شبكة' : j.payment_method === 'transfer' ? 'تحويل' : j.payment_method === 'split' ? 'دفع مجزأ' : 'آجل'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-left font-mono font-bold text-slate-200">
                      {formatCurrency(j.price_charged_halalas - j.discount_halalas, { numeralSystem: shop?.numeral_system })}
                    </td>
                    <td className="py-2.5 px-3 text-left font-mono text-slate-400">
                      <div>{formatCurrency(j.parts_cost_halalas + j.other_cost_halalas + (j.server_cost_halalas || 0), { numeralSystem: shop?.numeral_system })}</div>
                      {(j.server_cost_halalas || 0) > 0 && (
                        <div className="text-[9px] text-blue-400 font-sans">
                          سيرفر: {formatCurrency(j.server_cost_halalas || 0, { numeralSystem: shop?.numeral_system })}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-left font-mono font-bold text-emerald-400">
                      +{formatCurrency(j.earned_commission_halalas, { numeralSystem: shop?.numeral_system })}
                    </td>
                    <td className="py-2.5 px-3 text-left font-mono text-slate-300">
                      {formatCurrency(j.shop_share_halalas, { numeralSystem: shop?.numeral_system })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List View */}
          <div className="md:hidden space-y-2 max-h-96 overflow-y-auto no-scrollbar">
            {jobs.map((j) => (
              <div
                key={j.id}
                className="flex items-center justify-between p-3 rounded-xl bg-slate-900/60 border border-slate-750 text-xs"
              >
                <div className="truncate max-w-[200px]">
                  <span className="font-bold text-slate-200 block truncate">
                    #{j.daily_number} {j.device_brand} {j.device_model}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {j.date} • {serviceMap.get(j.service_type_id) || 'صيانة'}
                  </span>
                </div>
                <div className="text-left font-mono">
                  <span className="font-bold text-emerald-400 block">
                    +{formatCurrency(j.earned_commission_halalas, { numeralSystem: shop?.numeral_system })}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    السعر: {formatCurrency(j.price_charged_halalas - j.discount_halalas, { numeralSystem: shop?.numeral_system })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

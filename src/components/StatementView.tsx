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
} from 'lucide-react';

export const StatementView: React.FC = () => {
  const { shop, currentUser } = useApp();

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

  // Dispute-Free Financial Calculation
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

  const totalAdvancesHalalas = advances.reduce((sum, a) => sum + a.amount_halalas, 0);
  const totalDeductedExpensesHalalas = expenses.reduce((sum, e) => sum + e.amount_halalas, 0);

  const netDueToTechnicianHalalas =
    totalCommissionEarnedHalalas - totalAdvancesHalalas - totalDeductedExpensesHalalas;

  // Export to Excel using SheetJS
  const handleExportExcel = () => {
    const dataRows = jobs.map((j) => ({
      'التاريخ': j.date,
      'رقم العملية': `#${j.daily_number}`,
      'الجهاز': `${j.device_brand} ${j.device_model}`,
      'نوع الخدمة': serviceMap.get(j.service_type_id) || 'صيانة',
      'طريقة الدفع': j.payment_method === 'cash' ? 'نقدي' : j.payment_method === 'card' ? 'شبكة' : j.payment_method === 'transfer' ? 'تحويل' : 'آجل',
      'السعر (ر.س)': halalasToSar(j.price_charged_halalas - j.discount_halalas),
      'التكلفة والقطع (ر.س)': halalasToSar(j.parts_cost_halalas + j.other_cost_halalas),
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
    if (!shop?.owner_whatsapp) return;
    const text = `📋 كشف الحساب الشهري — ${shop.name}
شهر: ${selectedMonth}
الفني: ${currentUser?.name}
عدد العمليات: ${jobs.length}

💰 إجمالي العمولات المكتسبة: ${halalasToSar(totalCommissionEarnedHalalas)} ر.س
➖ إجمالي السلفيات المأخوذة: ${halalasToSar(totalAdvancesHalalas)} ر.س
➖ المصروفات المخصومة: ${halalasToSar(totalDeductedExpensesHalalas)} ر.س
━━━━━━━━━━━━━━━━━
✅ صافي المستحق النهائي للفني: ${halalasToSar(netDueToTechnicianHalalas)} ر.س
(المبالغ المعلقة غير المحصلة: ${halalasToSar(totalPendingCommissionHalalas)} ر.س)`;

    const url = buildWhatsAppLink(shop.owner_whatsapp, text);
    window.open(url, '_blank');
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-900 text-slate-100 max-w-md mx-auto w-full select-none pb-20">
      {/* Header */}
      <header className="p-4 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h1 className="text-base font-black text-white flex items-center gap-1.5">
            <FileText className="w-5 h-5 text-emerald-400" />
            كشف الحساب والمخالصة
          </h1>
          <p className="text-[11px] text-slate-400">تصفية العمولات والسلفيات بدون نزاعات</p>
        </div>

        <input
          type="month"
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="bg-slate-800 border border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-200 font-mono focus:outline-none focus:border-emerald-500"
        />
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar">
        {/* Dispute-Free Net Due Hero Card */}
        <div className="bg-gradient-to-br from-emerald-950/80 via-slate-850 to-slate-900 border-2 border-emerald-500/50 rounded-3xl p-5 shadow-2xl">
          <div className="flex items-center justify-between text-xs text-emerald-300 font-bold mb-1">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              صافي المبلغ النهائي المستحق للفني
            </span>
            <span className="font-mono text-[11px] text-slate-400">شهر {selectedMonth}</span>
          </div>

          <div className="text-3xl font-black text-emerald-400 font-mono tracking-tight my-2">
            {formatCurrency(netDueToTechnicianHalalas, { numeralSystem: shop?.numeral_system })}
          </div>

          <div className="space-y-1.5 pt-3 border-t border-slate-700/60 text-xs">
            <div className="flex justify-between text-slate-300">
              <span className="flex items-center gap-1 text-slate-400">
                <PlusCircle className="w-3.5 h-3.5 text-emerald-400" />
                إجمالي العمولات المكتسبة ({jobs.length} عمل):
              </span>
              <strong className="font-mono text-emerald-300">
                {formatCurrency(totalCommissionEarnedHalalas, { numeralSystem: shop?.numeral_system })}
              </strong>
            </div>

            <div className="flex justify-between text-slate-300">
              <span className="flex items-center gap-1 text-slate-400">
                <MinusCircle className="w-3.5 h-3.5 text-rose-400" />
                إجمالي السلفيات المسحوبة:
              </span>
              <strong className="font-mono text-rose-300">
                - {formatCurrency(totalAdvancesHalalas, { numeralSystem: shop?.numeral_system })}
              </strong>
            </div>

            {totalDeductedExpensesHalalas > 0 && (
              <div className="flex justify-between text-slate-300">
                <span className="flex items-center gap-1 text-slate-400">
                  <MinusCircle className="w-3.5 h-3.5 text-rose-400" />
                  مصروفات مخصومة:
                </span>
                <strong className="font-mono text-rose-300">
                  - {formatCurrency(totalDeductedExpensesHalalas, { numeralSystem: shop?.numeral_system })}
                </strong>
              </div>
            )}
          </div>
        </div>

        {/* Action Export Buttons */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleShareWhatsApp}
            className="py-2.5 px-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black transition-all flex items-center justify-center gap-1.5 shadow-md"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            إرسال واتساب
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            className="py-2.5 px-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold hover:bg-slate-700 active:scale-95 transition-all flex items-center justify-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5 text-sky-400" />
            إكسل (Excel)
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="py-2.5 px-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold hover:bg-slate-700 active:scale-95 transition-all flex items-center justify-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5 text-purple-400" />
            طباعة كشف
          </button>
        </div>

        {/* Advances History Table */}
        <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-3.5 space-y-2">
          <h2 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
            <MinusCircle className="w-4 h-4 text-rose-400" />
            سجل السلفيات المأخوذة خلال الشهر ({advances.length})
          </h2>

          {advances.length === 0 ? (
            <p className="text-xs text-slate-500 py-1">لا توجد سلفيات مسجلة لهذا الشهر</p>
          ) : (
            <div className="space-y-1.5">
              {advances.map((adv) => (
                <div key={adv.id} className="flex items-center justify-between p-2 rounded-xl bg-slate-900/60 border border-slate-750 text-xs">
                  <div>
                    <span className="font-bold text-slate-200">{adv.note || 'سلفة نقدية'}</span>
                    <span className="block text-[10px] text-slate-400">{adv.date}</span>
                  </div>
                  <strong className="font-mono text-rose-400">
                    {formatCurrency(adv.amount_halalas, { numeralSystem: shop?.numeral_system })}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Jobs Itemized Audit List */}
        <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-emerald-400" />
              تفاصيل أعمال الشهر الخاضعة للعمولة ({jobs.length})
            </h2>
            <span className="text-[10px] text-slate-400">شفافية تامة</span>
          </div>

          <div className="space-y-1.5 max-h-80 overflow-y-auto no-scrollbar">
            {jobs.map((j) => (
              <div
                key={j.id}
                className="flex items-center justify-between p-2 rounded-xl bg-slate-900/50 border border-slate-750 text-xs"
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

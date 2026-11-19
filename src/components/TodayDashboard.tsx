import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { returnJob, settleUnpaidJob, deleteJob } from '../db/jobs';
import { formatCurrency } from '../utils/currency';
import { getTodayDateString, formatArabicDate, formatHijriDate, formatTime } from '../utils/date';
import { CloseDayModal } from './CloseDayModal';
import type { Job } from '../types';
import {
  Plus,
  Lock,
  Clock,
  RotateCcw,
  Trash2,
  CreditCard,
  Banknote,
  ArrowRightLeft,
  Smartphone,
  Sparkles,
} from 'lucide-react';

interface TodayDashboardProps {
  onOpenQuickAdd: () => void;
  onOpenReportPreview: (date: string) => void;
}

export const TodayDashboard: React.FC<TodayDashboardProps> = ({
  onOpenQuickAdd,
  onOpenReportPreview,
}) => {
  const { shop, currentUser, defaultRule, serviceTypes } = useApp();
  const todayStr = getTodayDateString();

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [showCloseModal, setShowCloseModal] = useState(false);
  const [activeJobAction, setActiveJobAction] = useState<string | null>(null);
  const [returnReason, setReturnReason] = useState('');
  const [showReturnModal, setShowReturnModal] = useState<Job | null>(null);

  // Live queries for jobs and daily close on selectedDate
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

  const expenses = useLiveQuery(
    () =>
      db.expenses
        .where('shop_id')
        .equals(shop?.id || '')
        .filter((e) => e.date === selectedDate)
        .toArray(),
    [shop?.id, selectedDate]
  ) || [];

  // Compute live KPIs for this day
  let grossRevenueHalalas = 0;
  let totalCostsHalalas = 0;
  let netProfitHalalas = 0;
  let earnedCommissionHalalas = 0;
  let pendingCommissionHalalas = 0;
  let shopShareHalalas = 0;
  let unpaidHalalas = 0;

  let cashTotalHalalas = 0;
  let cardTotalHalalas = 0;
  let transferTotalHalalas = 0;

  for (const job of jobs) {
    if (job.status === 'returned') {
      earnedCommissionHalalas += job.earned_commission_halalas;
      shopShareHalalas += job.shop_share_halalas;
      continue;
    }

    const finalPrice = Math.max(0, job.price_charged_halalas - job.discount_halalas);
    const costs = Math.max(0, job.parts_cost_halalas + job.other_cost_halalas);
    const net = Math.max(0, finalPrice - costs);

    grossRevenueHalalas += finalPrice;
    totalCostsHalalas += costs;
    netProfitHalalas += net;
    earnedCommissionHalalas += job.earned_commission_halalas;
    pendingCommissionHalalas += job.pending_commission_halalas;
    shopShareHalalas += job.shop_share_halalas;

    if (job.payment_method === 'unpaid') {
      unpaidHalalas += finalPrice;
    } else if (job.payment_method === 'cash') {
      cashTotalHalalas += finalPrice;
    } else if (job.payment_method === 'card') {
      cardTotalHalalas += finalPrice;
    } else if (job.payment_method === 'transfer') {
      transferTotalHalalas += finalPrice;
    }
  }

  // Calculate expected cash in drawer (cash jobs - cash shop expenses)
  const cashExpensesHalalas = expenses
    .filter((e) => e.paid_by === 'shop')
    .reduce((sum, e) => sum + e.amount_halalas, 0);

  const expectedCashHalalas = Math.max(0, cashTotalHalalas - cashExpensesHalalas);

  const handleReturnConfirm = async () => {
    if (!showReturnModal || !currentUser) return;
    await returnJob(showReturnModal.id, returnReason.trim() || 'استرجاع من العميل', currentUser.id);
    setShowReturnModal(null);
    setReturnReason('');
  };

  const handleSettle = async (jobId: string, method: 'cash' | 'card' | 'transfer') => {
    if (!currentUser) return;
    await settleUnpaidJob(jobId, method, currentUser.id);
    setActiveJobAction(null);
  };

  const handleDelete = async (jobId: string) => {
    if (!currentUser) return;
    if (window.confirm('هل أنت متأكد من حذف هذا العمل؟')) {
      await deleteJob(jobId, currentUser.id);
      setActiveJobAction(null);
    }
  };

  const serviceNameMap = new Map<string, string>();
  serviceTypes.forEach((s) => serviceNameMap.set(s.id, s.name_ar));

  return (
    <div className="flex-1 flex flex-col bg-slate-900 text-slate-100 max-w-md mx-auto w-full select-none pb-20">
      {/* Date & Status Banner */}
      <header className="p-4 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-base font-black text-white">{formatArabicDate(selectedDate)}</h1>
            {dailyClose ? (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold flex items-center gap-1">
                <Lock className="w-2.5 h-2.5" />
                مقفلة
              </span>
            ) : (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 font-bold">
                يومية نشطة
              </span>
            )}
          </div>
          {shop?.hijri_enabled && (
            <p className="text-[11px] text-slate-400 mt-0.5 font-medium">{formatHijriDate(selectedDate)}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="bg-slate-850 border border-slate-700 rounded-xl px-2 py-1 text-xs text-slate-300 font-mono"
          />
          <button
            type="button"
            onClick={() => setShowCloseModal(true)}
            className="py-1.5 px-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-200 border border-slate-700 text-xs font-bold transition-all flex items-center gap-1"
          >
            <Lock className="w-3.5 h-3.5 text-emerald-400" />
            {dailyClose ? 'الإقفال' : 'إقفال'}
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar">
        {/* KPI Cards Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          {/* 1. Technician Commission Card (Hero) */}
          <div className="col-span-2 bg-gradient-to-br from-emerald-950/60 via-slate-850 to-slate-900 border border-emerald-500/40 rounded-2xl p-4 shadow-xl">
            <div className="flex justify-between items-start mb-1">
              <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                عمولتك المستحقة لليوم ({defaultRule?.percent || 50}%)
              </span>
              {pendingCommissionHalalas > 0 && (
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold">
                  + {formatCurrency(pendingCommissionHalalas, { numeralSystem: shop?.numeral_system })} معلقة
                </span>
              )}
            </div>
            <div className="text-3xl font-black text-emerald-400 font-mono tracking-tight">
              {formatCurrency(earnedCommissionHalalas, { numeralSystem: shop?.numeral_system })}
            </div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 pt-2 border-t border-slate-700/50">
              <span>حصة المحل: <strong className="text-slate-200 font-mono">{formatCurrency(shopShareHalalas, { numeralSystem: shop?.numeral_system })}</strong></span>
              <span>صافي الأرباح: <strong className="text-slate-200 font-mono">{formatCurrency(netProfitHalalas, { numeralSystem: shop?.numeral_system })}</strong></span>
            </div>
          </div>

          {/* 2. Total Revenue */}
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-3">
            <span className="block text-[11px] text-slate-400 font-medium mb-0.5">الإيراد الكلي</span>
            <span className="text-lg font-black text-white font-mono">
              {formatCurrency(grossRevenueHalalas, { numeralSystem: shop?.numeral_system })}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">{jobs.length} أعمال مسجلة</span>
          </div>

          {/* 3. Unpaid / Arrears */}
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl p-3">
            <span className="block text-[11px] text-slate-400 font-medium mb-0.5">غير مدفوع (آجل)</span>
            <span className={`text-lg font-black font-mono ${unpaidHalalas > 0 ? 'text-amber-400' : 'text-slate-400'}`}>
              {formatCurrency(unpaidHalalas, { numeralSystem: shop?.numeral_system })}
            </span>
            <span className="block text-[10px] text-slate-500 mt-0.5">
              {unpaidHalalas > 0 ? 'مبالغ بانتظار التحصيل' : 'لا يوجد آجل'}
            </span>
          </div>
        </div>

        {/* Payment Channels Split */}
        <div className="bg-slate-800/50 border border-slate-800 rounded-xl p-2.5 flex items-center justify-around text-center text-xs">
          <div className="flex items-center gap-1.5">
            <Banknote className="w-4 h-4 text-emerald-400" />
            <div className="text-right">
              <span className="block text-[10px] text-slate-400">نقدي</span>
              <strong className="text-slate-200 font-mono">{formatCurrency(cashTotalHalalas, { numeralSystem: shop?.numeral_system })}</strong>
            </div>
          </div>
          <div className="w-px h-6 bg-slate-700" />
          <div className="flex items-center gap-1.5">
            <CreditCard className="w-4 h-4 text-sky-400" />
            <div className="text-right">
              <span className="block text-[10px] text-slate-400">شبكة</span>
              <strong className="text-slate-200 font-mono">{formatCurrency(cardTotalHalalas, { numeralSystem: shop?.numeral_system })}</strong>
            </div>
          </div>
          <div className="w-px h-6 bg-slate-700" />
          <div className="flex items-center gap-1.5">
            <ArrowRightLeft className="w-4 h-4 text-purple-400" />
            <div className="text-right">
              <span className="block text-[10px] text-slate-400">تحويل</span>
              <strong className="text-slate-200 font-mono">{formatCurrency(transferTotalHalalas, { numeralSystem: shop?.numeral_system })}</strong>
            </div>
          </div>
        </div>

        {/* Jobs List Header & Fast Add */}
        <div className="flex items-center justify-between pt-1">
          <h2 className="text-sm font-black text-white flex items-center gap-1.5">
            <Smartphone className="w-4 h-4 text-emerald-400" />
            أعمال اليوم ({jobs.length})
          </h2>
          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="py-1.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 text-xs font-black shadow-md shadow-emerald-500/20 transition-all flex items-center gap-1"
          >
            <Plus className="w-4 h-4" />
            تسجيل عمل
          </button>
        </div>

        {/* Jobs List */}
        {jobs.length === 0 ? (
          <div className="p-8 text-center bg-slate-800/40 border border-dashed border-slate-700 rounded-2xl">
            <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mx-auto mb-3">
              <Plus className="w-6 h-6" />
            </div>
            <p className="text-xs font-bold text-slate-300 mb-1">لم يتم تسجيل أي عمل صيانة لليوم حتى الآن</p>
            <p className="text-[11px] text-slate-500 mb-4">سجل عملك في أقل من 10 ثوانٍ لحساب عمولتك تلقائياً</p>
            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="py-2.5 px-5 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black shadow-lg shadow-emerald-500/20 active:scale-95"
            >
              تسجيل أول عمل لليوم
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {jobs.map((job) => {
              const srvName = serviceNameMap.get(job.service_type_id) || 'خدمة صيانة';
              const isReturned = job.status === 'returned';
              const isUnpaid = job.payment_method === 'unpaid';

              return (
                <div
                  key={job.id}
                  className={`p-3.5 rounded-2xl border transition-all ${
                    isReturned
                      ? 'bg-rose-950/20 border-rose-500/30 text-rose-300'
                      : isUnpaid
                      ? 'bg-amber-950/20 border-amber-500/30'
                      : 'bg-slate-800/70 border-slate-700/80 hover:bg-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-2.5">
                      <span className="w-6 h-6 rounded-lg bg-slate-700/80 text-slate-300 font-mono font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                        #{job.daily_number}
                      </span>
                      <div>
                        <div className="text-xs font-bold text-white flex items-center gap-1.5">
                          {srvName}
                          {isReturned && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">
                              مسترجع
                            </span>
                          )}
                          {isUnpaid && !isReturned && (
                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                              آجل
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {job.device_brand} {job.device_model}
                          {job.customer_name && ` • ${job.customer_name}`}
                        </div>
                      </div>
                    </div>

                    <div className="text-left shrink-0">
                      <div className="text-sm font-black font-mono text-emerald-400">
                        {formatCurrency(job.price_charged_halalas - job.discount_halalas, {
                          numeralSystem: shop?.numeral_system,
                        })}
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        عمولتك:{' '}
                        <strong className="text-emerald-300">
                          {formatCurrency(
                            isUnpaid ? job.pending_commission_halalas : job.earned_commission_halalas,
                            { numeralSystem: shop?.numeral_system }
                          )}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Badges & Actions Trigger */}
                  <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-700/40 text-[10px] text-slate-400">
                    <div className="flex items-center gap-2">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatTime(job.created_at)}
                      </span>
                      <span>•</span>
                      <span>
                        {job.payment_method === 'cash' && 'نقدي'}
                        {job.payment_method === 'card' && 'شبكة'}
                        {job.payment_method === 'transfer' && 'تحويل'}
                        {job.payment_method === 'unpaid' && 'غير مدفوع'}
                      </span>
                    </div>

                    {/* Quick Action Trigger */}
                    {!job.locked && (
                      <div className="flex items-center gap-2">
                        {isUnpaid && !isReturned && (
                          <button
                            type="button"
                            onClick={() => setActiveJobAction(job.id)}
                            className="text-amber-400 hover:underline font-bold"
                          >
                            تسديد الآجل
                          </button>
                        )}
                        {!isReturned && (
                          <button
                            type="button"
                            onClick={() => setShowReturnModal(job)}
                            className="text-rose-400 hover:underline"
                          >
                            استرجاع
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(job.id)}
                          className="text-slate-500 hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Settle Drawer for Unpaid Jobs */}
                  {activeJobAction === job.id && (
                    <div className="mt-3 p-2.5 rounded-xl bg-slate-900 border border-slate-700 space-y-2">
                      <div className="text-[11px] font-bold text-white">اختر طريقة تسديد الحساب الآجل:</div>
                      <div className="grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleSettle(job.id, 'cash')}
                          className="py-1.5 px-2 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold"
                        >
                          نقدي
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSettle(job.id, 'card')}
                          className="py-1.5 px-2 rounded-lg bg-sky-500/20 text-sky-300 border border-sky-500/40 text-[11px] font-bold"
                        >
                          شبكة
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSettle(job.id, 'transfer')}
                          className="py-1.5 px-2 rounded-lg bg-purple-500/20 text-purple-300 border border-purple-500/40 text-[11px] font-bold"
                        >
                          تحويل
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Return Modal */}
      {showReturnModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-sm p-5 space-y-3 shadow-2xl">
            <h3 className="text-sm font-black text-rose-400 flex items-center gap-1.5">
              <RotateCcw className="w-4 h-4" />
              تأكيد استرجاع العمل #{showReturnModal.daily_number}
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              سيتم تسجيل قيد عكسي بالخصم من أرباح اليوم وعمولة الفني وفقاً للقواعد المالية.
            </p>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">سبب الاسترجاع:</label>
              <input
                type="text"
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="مثال: الزبون طلب إلغاء السوفتوير..."
                className="w-full bg-slate-800 border border-slate-700 rounded-xl p-2.5 text-xs text-white"
              />
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={handleReturnConfirm}
                className="flex-1 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-slate-950 font-black text-xs"
              >
                تأكيد الاسترجاع
              </button>
              <button
                type="button"
                onClick={() => setShowReturnModal(null)}
                className="py-2.5 px-4 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 text-xs font-bold"
              >
                إلغاء
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Close Day Dialog */}
      {showCloseModal && (
        <CloseDayModal
          date={selectedDate}
          expectedCashHalalas={expectedCashHalalas}
          existingClose={dailyClose}
          onClose={() => setShowCloseModal(false)}
          onOpenReportPreview={() => onOpenReportPreview(selectedDate)}
        />
      )}
    </div>
  );
};

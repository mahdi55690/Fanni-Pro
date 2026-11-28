import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { returnJob, settleUnpaidJob, deleteJob, updateJob, completePendingJob } from '../db/jobs';
import { formatCurrency, sarToHalalas } from '../utils/currency';
import { calculateCommission } from '../utils/commission';
import { getTodayDateString, formatArabicDate, formatHijriDate, formatTime } from '../utils/date';
import { CloseDayModal } from './CloseDayModal';
import type { Job, ServerCostPaidBy } from '../types';
import {
  Plus,
  Lock,
  Clock,
  RotateCcw,
  Trash2,
  CreditCard,
  Banknote,
  ArrowRightLeft,
  Sparkles,
  Calendar,
  Layers,
  MessageCircle,
  Pencil,
  Server,
  X,
  CheckCircle2,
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

  // Edit Job State (Server Cost & Pricing)
  const [editingJob, setEditingJob] = useState<Job | null>(null);
  const [editPrice, setEditPrice] = useState<string>('0');
  const [editServerCost, setEditServerCost] = useState<string>('0');
  const [editServerPaidBy, setEditServerPaidBy] = useState<ServerCostPaidBy>('deduct_first');
  const [editPartsCost, setEditPartsCost] = useState<string>('0');

  // Live queries for all shop jobs, payments, and daily close
  const allShopJobs = useLiveQuery(
    () => db.jobs.where('shop_id').equals(shop?.id || '').toArray(),
    [shop?.id]
  ) || [];

  const jobs = allShopJobs
    .filter((j) => j.date === selectedDate)
    .sort((a, b) => (a.daily_number || 0) - (b.daily_number || 0));

  const pendingJobsAllDates = allShopJobs
    .filter((j) => j.status === 'pending')
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const allShopPayments = useLiveQuery(() => db.payments.toArray(), []) || [];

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

  const advances = useLiveQuery(
    () =>
      db.advances
        .where('shop_id')
        .equals(shop?.id || '')
        .filter((a) => a.date === selectedDate)
        .toArray(),
    [shop?.id, selectedDate]
  ) || [];

  // Map payments by job_id for accurate split & deferred payment accounting
  const paymentsByJobId = new Map<string, typeof allShopPayments>();
  for (const pay of allShopPayments) {
    const arr = paymentsByJobId.get(pay.job_id) || [];
    arr.push(pay);
    paymentsByJobId.set(pay.job_id, arr);
  }
  const allJobsById = new Map(allShopJobs.map((j) => [j.id, j]));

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
    const serverCost = job.server_cost_halalas || 0;
    const costs = Math.max(0, job.parts_cost_halalas + job.other_cost_halalas + serverCost);
    const net = Math.max(0, finalPrice - costs);

    grossRevenueHalalas += finalPrice;
    totalCostsHalalas += costs;
    netProfitHalalas += net;
    earnedCommissionHalalas += job.earned_commission_halalas;
    pendingCommissionHalalas += job.pending_commission_halalas;
    shopShareHalalas += job.shop_share_halalas;

    const jobPayments = paymentsByJobId.get(job.id) || [];
    if (jobPayments.length === 0) {
      // Legacy / demo job without db.payments records
      if (job.payment_method === 'unpaid') {
        unpaidHalalas += finalPrice;
      } else if (job.payment_method === 'cash') {
        cashTotalHalalas += finalPrice;
      } else if (job.payment_method === 'card') {
        cardTotalHalalas += finalPrice;
      } else if (job.payment_method === 'transfer') {
        transferTotalHalalas += finalPrice;
      }
    } else {
      const totalPaidForJob = jobPayments.reduce((sum, p) => sum + p.amount_halalas, 0);
      unpaidHalalas += Math.max(0, finalPrice - totalPaidForJob);
    }
  }

  // Count actual payments received on selectedDate (handles split payments + deferred collections on their actual date)
  for (const pay of allShopPayments) {
    if (!pay.date.startsWith(selectedDate)) continue;
    const parentJob = allJobsById.get(pay.job_id);
    if (!parentJob || parentJob.status === 'returned') continue;

    if (pay.method === 'cash') cashTotalHalalas += pay.amount_halalas;
    else if (pay.method === 'card') cardTotalHalalas += pay.amount_halalas;
    else if (pay.method === 'transfer') transferTotalHalalas += pay.amount_halalas;
  }

  const cashExpensesHalalas = expenses
    .filter((e) => e.paid_by === 'shop')
    .reduce((sum, e) => sum + e.amount_halalas, 0);

  const cashAdvancesHalalas = advances.reduce((sum, a) => sum + a.amount_halalas, 0);

  const expectedCashHalalas = cashTotalHalalas - cashExpensesHalalas - cashAdvancesHalalas;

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

  const handleCompletePending = async (jobId: string) => {
    if (!currentUser) return;
    await completePendingJob(jobId, currentUser.id);
  };

  const handleCompleteAndNotify = async (job: Job) => {
    if (!currentUser) return;
    await completePendingJob(job.id, currentUser.id);
    handleNotifyCustomerReady(job);
  };

  const handleDelete = async (jobId: string) => {
    if (!currentUser) return;
    if (window.confirm('هل أنت متأكد من حذف هذا العمل؟')) {
      await deleteJob(jobId, currentUser.id);
      setActiveJobAction(null);
    }
  };

  const handleOpenEdit = (job: Job) => {
    setEditingJob(job);
    setEditPrice((job.price_charged_halalas / 100).toString());
    setEditServerCost(((job.server_cost_halalas || 0) / 100).toString());
    setEditServerPaidBy(job.server_cost_paid_by || 'deduct_first');
    setEditPartsCost(((job.parts_cost_halalas || 0) / 100).toString());
  };

  const handleSaveEdit = async () => {
    if (!editingJob || !currentUser) return;
    const pCharged = sarToHalalas(editPrice);
    const sCost = sarToHalalas(editServerCost);
    const pCost = sarToHalalas(editPartsCost);

    await updateJob({
      jobId: editingJob.id,
      userId: currentUser.id,
      priceChargedHalalas: pCharged,
      serverCostHalalas: sCost,
      serverCostPaidBy: editServerPaidBy,
      partsCostHalalas: pCost,
    });

    setEditingJob(null);
  };

  const handleNotifyCustomerReady = (job: Job) => {
    const srvName = serviceNameMap.get(job.service_type_id) || 'صيانة السوفتوير';
    const finalAmount = job.price_charged_halalas - job.discount_halalas;
    const amountDue = formatCurrency(finalAmount, { numeralSystem: 'western', showSymbol: false });
    const shopName = shop?.name || 'مركز الصيانة';
    const custGreeting = job.customer_name ? ` أ. ${job.customer_name}` : '';

    const text = `السلام عليكم ورحمة الله${custGreeting}،\nيسعدنا إبلاغك بجاهزية جهازك (${job.device_brand} ${job.device_model}) بعد إتمام عملية (${srvName}) بنجاح في ${shopName} ✅.\n\nالمبلغ المطلوب: ${amountDue} ر.س\nنسعد بزيارتك لاستلام الجهاز.`;

    let phone = (job.customer_phone || '').replace(/\D/g, '');
    if (phone.startsWith('05')) {
      phone = '966' + phone.substring(1);
    } else if (phone.startsWith('5')) {
      phone = '966' + phone;
    }

    if (!phone) {
      const entered = window.prompt('يرجى إدخال رقم واتساب العميل لإرسال إشعار الجاهزية (مثال: 05XXXXXXXX):');
      if (!entered) return;
      let p = entered.replace(/\D/g, '');
      if (p.startsWith('05')) p = '966' + p.substring(1);
      else if (p.startsWith('5')) p = '966' + p;
      phone = p;
    }

    const url = `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
    window.open(url, '_blank');
  };

  const serviceNameMap = new Map<string, string>();
  serviceTypes.forEach((s) => serviceNameMap.set(s.id, s.name_ar));

  return (
    <div className="flex-1 flex flex-col bg-slate-900 text-slate-100 w-full select-none">
      {/* Date & Status Top Banner */}
      <header className="p-4 bg-slate-950/70 border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-3 mb-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Calendar className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-black text-white">{formatArabicDate(selectedDate)}</h1>
              {dailyClose ? (
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 font-bold flex items-center gap-1">
                  <Lock className="w-3 h-3" />
                  اليومية مقفلة
                </span>
              ) : (
                <span className="text-[10px] px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-400 border border-amber-500/30 font-bold">
                  يومية نشطة
                </span>
              )}
            </div>
            {shop?.hijri_enabled && (
              <p className="text-xs text-slate-400 font-medium">{formatHijriDate(selectedDate)}</p>
            )}
          </div>
        </div>

        {/* Date Selector & Action Buttons */}
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="bg-slate-850 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-300 font-mono focus:outline-none focus:border-emerald-500"
          />
          <button
            type="button"
            onClick={() => setShowCloseModal(true)}
            className="py-2 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-750 active:scale-95 text-slate-200 border border-slate-700 text-xs font-bold transition-all flex items-center gap-1.5"
          >
            <Lock className="w-3.5 h-3.5 text-emerald-400" />
            {dailyClose ? 'تقرير الإقفال' : 'إقفال اليومية'}
          </button>
          <button
            type="button"
            onClick={onOpenQuickAdd}
            className="py-2 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 text-xs font-black shadow-md shadow-emerald-500/20 active:scale-95 transition-all flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span className="hidden sm:inline">تسجيل عمل جديد</span>
            <span className="sm:hidden">تسجيل</span>
          </button>
        </div>
      </header>

      {/* KPI Cards Grid (Responsive 2 cols on mobile, 4 cols on desktop) */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-4">
        {/* 1. Technician Commission Card */}
        <div className="col-span-2 md:col-span-1 bg-gradient-to-br from-emerald-950/70 via-slate-850 to-slate-900 border border-emerald-500/40 rounded-2xl p-4 shadow-lg flex flex-col justify-between">
          <div className="flex justify-between items-start mb-1">
            <span className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
              عمولتك المستحقة ({defaultRule?.percent || 50}%)
            </span>
            {pendingCommissionHalalas > 0 && (
              <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold">
                + {formatCurrency(pendingCommissionHalalas, { numeralSystem: shop?.numeral_system })} معلقة
              </span>
            )}
          </div>
          <div className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono tracking-tight my-1">
            {formatCurrency(earnedCommissionHalalas, { numeralSystem: shop?.numeral_system })}
          </div>
          <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-700/50">
            صافي الأرباح: <strong className="text-slate-200 font-mono">{formatCurrency(netProfitHalalas, { numeralSystem: shop?.numeral_system })}</strong>
          </div>
        </div>

        {/* 2. Shop Share */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex flex-col justify-between shadow-sm">
          <span className="block text-xs text-slate-400 font-semibold mb-1">حصة المحل الإجمالية</span>
          <div className="text-xl sm:text-2xl font-black text-white font-mono my-1">
            {formatCurrency(shopShareHalalas, { numeralSystem: shop?.numeral_system })}
          </div>
          <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-700/50">
            التكاليف والقطع: <strong className="text-slate-300 font-mono">{formatCurrency(totalCostsHalalas, { numeralSystem: shop?.numeral_system })}</strong>
          </div>
        </div>

        {/* 3. Total Gross Revenue */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex flex-col justify-between shadow-sm">
          <span className="block text-xs text-slate-400 font-semibold mb-1">إجمالي الإيرادات</span>
          <div className="text-xl sm:text-2xl font-black text-white font-mono my-1">
            {formatCurrency(grossRevenueHalalas, { numeralSystem: shop?.numeral_system })}
          </div>
          <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-700/50">
            عدد العمليات: <strong className="text-emerald-400 font-mono">{jobs.length} أعمال</strong>
          </div>
        </div>

        {/* 4. Unpaid / Arrears */}
        <div className="bg-slate-800/80 border border-slate-700/80 rounded-2xl p-4 flex flex-col justify-between shadow-sm">
          <span className="block text-xs text-slate-400 font-semibold mb-1">غير مدفوع (آجل)</span>
          <div className={`text-xl sm:text-2xl font-black font-mono my-1 ${unpaidHalalas > 0 ? 'text-amber-400' : 'text-slate-400'}`}>
            {formatCurrency(unpaidHalalas, { numeralSystem: shop?.numeral_system })}
          </div>
          <div className="text-[11px] text-slate-400 pt-2 border-t border-slate-700/50">
            {unpaidHalalas > 0 ? 'بانتظار التحصيل' : 'كل الحسابات مسددة'}
          </div>
        </div>
      </div>

      {/* Payment Channels Split Bar */}
      <div className="bg-slate-800/50 border border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-around gap-2 text-center text-xs mb-4">
        <div className="flex items-center gap-2">
          <Banknote className="w-4 h-4 text-emerald-400" />
          <div className="text-right">
            <span className="block text-[10px] text-slate-400">نقدي</span>
            <strong className="text-slate-200 font-mono text-sm">{formatCurrency(cashTotalHalalas, { numeralSystem: shop?.numeral_system })}</strong>
          </div>
        </div>
        <div className="hidden sm:block w-px h-6 bg-slate-700" />
        <div className="flex items-center gap-2">
          <CreditCard className="w-4 h-4 text-sky-400" />
          <div className="text-right">
            <span className="block text-[10px] text-slate-400">شبكة</span>
            <strong className="text-slate-200 font-mono text-sm">{formatCurrency(cardTotalHalalas, { numeralSystem: shop?.numeral_system })}</strong>
          </div>
        </div>
        <div className="hidden sm:block w-px h-6 bg-slate-700" />
        <div className="flex items-center gap-2">
          <ArrowRightLeft className="w-4 h-4 text-purple-400" />
          <div className="text-right">
            <span className="block text-[10px] text-slate-400">تحويل</span>
            <strong className="text-slate-200 font-mono text-sm">{formatCurrency(transferTotalHalalas, { numeralSystem: shop?.numeral_system })}</strong>
          </div>
        </div>
      </div>

      {/* Cross-day Pending Server / In-Progress Jobs Queue */}
      {pendingJobsAllDates.length > 0 && (
        <div className="bg-sky-950/30 border border-sky-500/40 rounded-2xl p-4 mb-4 space-y-2.5 shadow-sm">
          <div className="flex items-center justify-between pb-2 border-b border-sky-500/20">
            <h2 className="text-xs font-black text-sky-300 flex items-center gap-1.5">
              <Clock className="w-4 h-4 text-sky-400 animate-pulse" />
              أجهزة قيد التنفيذ / بانتظار رد السيرفر ({pendingJobsAllDates.length})
            </h2>
            <span className="text-[10px] text-sky-400/80">تظهر هنا حتى يتم إنهاؤها</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {pendingJobsAllDates.map((pj) => {
              const pSrvName = serviceNameMap.get(pj.service_type_id) || 'عمل سوفتوير';
              const pPrice = Math.max(0, pj.price_charged_halalas - pj.discount_halalas);
              return (
                <div
                  key={pj.id}
                  className="p-3 rounded-xl bg-slate-900/80 border border-sky-500/30 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-white flex items-center gap-1.5">
                      <span className="font-mono text-sky-400">#{pj.daily_number}</span>
                      <span className="truncate">{pSrvName}</span>
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {pj.device_brand} {pj.device_model} • {pj.date}
                      {pj.customer_name ? ` • ${pj.customer_name}` : ''} •{' '}
                      <strong className="text-slate-200 font-mono">
                        {formatCurrency(pPrice, { numeralSystem: shop?.numeral_system })}
                      </strong>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCompleteAndNotify(pj)}
                      className="py-1.5 px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] flex items-center gap-1 transition-colors"
                      title="إنهاء العملية وإرسال إشعار واتساب للعميل"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>إنهاء وإشعار واتساب</span>
                    </button>
                    {!pj.locked && (
                      <button
                        type="button"
                        onClick={() => handleCompletePending(pj.id)}
                        className="py-1.5 px-2 rounded-lg bg-slate-800 border border-slate-700 hover:bg-slate-750 text-sky-300 font-bold text-[11px]"
                        title="تحديد كمكتمل فقط"
                      >
                        إتمام
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Jobs List Section */}
      <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between pb-2 border-b border-slate-700/60">
          <h2 className="text-sm font-black text-white flex items-center gap-2">
            <Layers className="w-4 h-4 text-emerald-400" />
            سجل أعمال اليوم ({jobs.length})
          </h2>
          <span className="text-xs text-slate-400 font-medium">
            تحديث فوري وتلقائي
          </span>
        </div>

        {jobs.length === 0 ? (
          <div className="p-12 text-center border border-dashed border-slate-700 rounded-xl my-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center mx-auto mb-3">
              <Plus className="w-7 h-7" />
            </div>
            <p className="text-sm font-bold text-slate-200 mb-1">لم يتم تسجيل أي عمل صيانة لليوم حتى الآن</p>
            <p className="text-xs text-slate-400 mb-4 max-w-sm mx-auto">سجل أعمالك في ثوانٍ لاحتساب عمولتك وتحديث تقارير اليومية فوراً</p>
            <button
              type="button"
              onClick={onOpenQuickAdd}
              className="py-2.5 px-6 rounded-xl bg-emerald-500 text-slate-950 text-xs font-black shadow-lg shadow-emerald-500/20 active:scale-95"
            >
              تسجيل أول عمل لليوم (+)
            </button>
          </div>
        ) : (
          <>
            {/* Desktop Table View (>= 768px) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-700 text-slate-400 font-semibold bg-slate-900/60">
                    <th className="py-2.5 px-3">#</th>
                    <th className="py-2.5 px-3">نوع الخدمة</th>
                    <th className="py-2.5 px-3">الجهاز والموديل</th>
                    <th className="py-2.5 px-3">العميل</th>
                    <th className="py-2.5 px-3 text-center">طريقة الدفع</th>
                    <th className="py-2.5 px-3 text-left">السعر</th>
                    <th className="py-2.5 px-3 text-left">عمولة الفني</th>
                    <th className="py-2.5 px-3 text-left">حصة المحل</th>
                    <th className="py-2.5 px-3 text-center">الوقت</th>
                    <th className="py-2.5 px-3 text-center">الإجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {jobs.map((job) => {
                    const srvName = serviceNameMap.get(job.service_type_id) || 'خدمة صيانة';
                    const isReturned = job.status === 'returned';
                    const isPending = job.status === 'pending';
                    const finalJobPrice = Math.max(0, job.price_charged_halalas - job.discount_halalas);
                    const remainingDue =
                      job.payment_method === 'unpaid'
                        ? finalJobPrice
                        : Math.max(0, finalJobPrice - (job.amount_paid_halalas || 0));
                    const isUnpaid = job.payment_method === 'unpaid' || remainingDue > 0;

                    return (
                      <tr
                        key={job.id}
                        className={`hover:bg-slate-800/70 transition-colors ${
                          isReturned
                            ? 'bg-rose-950/20 text-rose-300'
                            : isPending
                            ? 'bg-sky-950/15'
                            : isUnpaid
                            ? 'bg-amber-950/15'
                            : ''
                        }`}
                      >
                        <td className="py-3 px-3 font-mono font-bold text-slate-400">#{job.daily_number}</td>
                        <td className="py-3 px-3 font-bold text-white flex items-center gap-1.5">
                          {srvName}
                          {isReturned && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/30">
                              مسترجع
                            </span>
                          )}
                          {isPending && !isReturned && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 border border-sky-500/30">
                              بانتظار السيرفر ⏳
                            </span>
                          )}
                          {isUnpaid && !isReturned && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                              آجل
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-slate-300">{job.device_brand} {job.device_model}</td>
                        <td className="py-3 px-3 text-slate-400">{job.customer_name || '—'}</td>
                        <td className="py-3 px-3 text-center">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 border border-slate-700 text-slate-300">
                            {job.payment_method === 'cash' && 'نقدي'}
                            {job.payment_method === 'card' && 'شبكة'}
                            {job.payment_method === 'transfer' && 'تحويل'}
                            {job.payment_method === 'split' && 'دفع مجزأ'}
                            {job.payment_method === 'unpaid' && 'آجل'}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-left font-mono font-bold text-slate-200">
                          {formatCurrency(finalJobPrice, { numeralSystem: shop?.numeral_system })}
                        </td>
                        <td className="py-3 px-3 text-left font-mono font-bold text-emerald-400">
                          {formatCurrency(job.payment_method === 'unpaid' ? job.pending_commission_halalas : job.earned_commission_halalas, { numeralSystem: shop?.numeral_system })}
                        </td>
                        <td className="py-3 px-3 text-left font-mono text-slate-300">
                          {formatCurrency(job.shop_share_halalas, { numeralSystem: shop?.numeral_system })}
                        </td>
                        <td className="py-3 px-3 text-center text-slate-400 font-mono text-[11px]">
                          {formatTime(job.created_at)}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="flex items-center justify-center gap-2">
                            {!isReturned && (
                              <button
                                type="button"
                                onClick={() => handleNotifyCustomerReady(job)}
                                title="إرسال إشعار جاهزية الجهاز للعميل عبر واتساب"
                                className="text-emerald-400 hover:text-emerald-300 p-1 flex items-center gap-1 text-[11px] font-bold"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>واتساب</span>
                              </button>
                            )}
                            {!job.locked ? (
                              <>
                                {!isReturned && (
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEdit(job)}
                                    title="تعديل تفاصيل العملية وتكلفة السيرفر"
                                    className="text-blue-400 hover:text-blue-300 p-1 flex items-center gap-1 text-[11px] font-bold"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                    <span>تعديل</span>
                                  </button>
                                )}
                                {isPending && !isReturned && (
                                  <button
                                    type="button"
                                    onClick={() => handleCompletePending(job.id)}
                                    title="تحديد العملية كمكتملة"
                                    className="text-sky-400 hover:text-sky-300 font-bold text-[11px] flex items-center gap-0.5"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>إتمام</span>
                                  </button>
                                )}
                                {isUnpaid && !isReturned && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveJobAction(job.id)}
                                    className="text-amber-400 hover:underline font-bold text-[11px]"
                                  >
                                    تسديد
                                  </button>
                                )}
                                {!isReturned && (
                                  <button
                                    type="button"
                                    onClick={() => setShowReturnModal(job)}
                                    className="text-rose-400 hover:underline text-[11px]"
                                  >
                                    استرجاع
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleDelete(job.id)}
                                  className="text-slate-500 hover:text-rose-400 p-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <span title="مقفلة بعد الإقفال اليومي" className="text-slate-500 flex items-center gap-1 text-[10px]">
                                <Lock className="w-3 h-3" />
                                <span>مقفلة</span>
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List View (< 768px) */}
            <div className="md:hidden space-y-2">
              {jobs.map((job) => {
                const srvName = serviceNameMap.get(job.service_type_id) || 'خدمة صيانة';
                const isReturned = job.status === 'returned';
                const isPending = job.status === 'pending';
                const finalJobPrice = Math.max(0, job.price_charged_halalas - job.discount_halalas);
                const remainingDue =
                  job.payment_method === 'unpaid'
                    ? finalJobPrice
                    : Math.max(0, finalJobPrice - (job.amount_paid_halalas || 0));
                const isUnpaid = job.payment_method === 'unpaid' || remainingDue > 0;

                return (
                  <div
                    key={job.id}
                    className={`p-3.5 rounded-2xl border transition-all ${
                      isReturned
                        ? 'bg-rose-950/20 border-rose-500/30 text-rose-300'
                        : isPending
                        ? 'bg-sky-950/20 border-sky-500/30'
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
                            {isPending && !isReturned && (
                              <span className="text-[9px] px-1.5 py-0.2 rounded bg-sky-500/20 text-sky-300 border border-sky-500/40">
                                بانتظار السيرفر ⏳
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
                          {job.payment_method === 'split' && 'دفع مجزأ'}
                          {job.payment_method === 'unpaid' && 'غير مدفوع'}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {!isReturned && (
                          <button
                            type="button"
                            onClick={() => handleNotifyCustomerReady(job)}
                            className="text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>واتساب</span>
                          </button>
                        )}
                        {!job.locked ? (
                          <>
                            {!isReturned && (
                              <button
                                type="button"
                                onClick={() => handleOpenEdit(job)}
                                className="text-blue-400 hover:text-blue-300 font-bold flex items-center gap-1"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>تعديل</span>
                              </button>
                            )}
                            {isPending && !isReturned && (
                              <button
                                type="button"
                                onClick={() => handleCompletePending(job.id)}
                                className="text-sky-400 hover:text-sky-300 font-bold flex items-center gap-0.5"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>إتمام</span>
                              </button>
                            )}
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
                          </>
                        ) : (
                          <span title="مقفلة بعد الإقفال اليومي" className="text-slate-500 flex items-center gap-1 text-[10px]">
                            <Lock className="w-3 h-3" />
                            <span>مقفلة</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {/* Settle Drawer for Unpaid Jobs (Global handler) */}
      {activeJobAction && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl p-4 max-w-sm w-full space-y-3">
            <h3 className="text-xs font-bold text-white">تسديد الحساب الآجل</h3>
            <p className="text-[11px] text-slate-400">اختر طريقة السداد لتحويل العمولة المعلقة إلى عمولة مكتسبة فوراً:</p>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => handleSettle(activeJobAction, 'cash')}
                className="py-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 text-xs font-bold"
              >
                نقدي
              </button>
              <button
                type="button"
                onClick={() => handleSettle(activeJobAction, 'card')}
                className="py-2 rounded-xl bg-sky-500/20 text-sky-300 border border-sky-500/40 text-xs font-bold"
              >
                شبكة
              </button>
              <button
                type="button"
                onClick={() => handleSettle(activeJobAction, 'transfer')}
                className="py-2 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-500/40 text-xs font-bold"
              >
                تحويل
              </button>
            </div>
            <button
              type="button"
              onClick={() => setActiveJobAction(null)}
              className="w-full py-1.5 rounded-xl bg-slate-800 text-slate-400 text-xs hover:text-white"
            >
              إلغاء
            </button>
          </div>
        </div>
      )}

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

      {/* Edit Job & Server Cost Modal */}
      {editingJob && (() => {
        const pChargedHalalas = sarToHalalas(editPrice);
        const sCostHalalas = sarToHalalas(editServerCost);
        const pCostHalalas = sarToHalalas(editPartsCost);
        const liveCalc = calculateCommission({
          priceChargedHalalas: pChargedHalalas,
          discountHalalas: editingJob.discount_halalas,
          partsCostHalalas: pCostHalalas,
          otherCostHalalas: editingJob.other_cost_halalas,
          serverCostHalalas: sCostHalalas,
          serverCostPaidBy: editServerPaidBy,
          rule: editingJob.commission_rule_snapshot,
        });

        return (
          <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-slate-900 border border-slate-700/80 rounded-2xl p-5 max-w-lg w-full space-y-4 shadow-2xl">
              <div className="flex items-center justify-between pb-3 border-b border-slate-700/60">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center">
                    <Pencil className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white">تعديل العملية وتكلفة السيرفر #{editingJob.daily_number}</h3>
                    <p className="text-[10px] text-slate-400">{editingJob.device_brand} {editingJob.device_model}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingJob(null)}
                  className="text-slate-400 hover:text-white p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Price Charged & Parts Cost */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">السعر المطلوب (ر.س)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 focus:border-blue-500 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-300 mb-1">قطع الغيار / أخرى (ر.س)</label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editPartsCost}
                    onChange={(e) => setEditPartsCost(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 focus:border-blue-500 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none"
                  />
                </div>
              </div>

              {/* Server Cost (Editable + Quick Pills) */}
              <div className="space-y-2 bg-slate-950/60 p-3 rounded-xl border border-blue-500/30">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-blue-300 flex items-center gap-1.5">
                    <Server className="w-4 h-4" />
                    تكلفة سيرفر / كردت الفك (ر.س)
                  </span>
                  <span className="text-xs font-mono font-black text-blue-400">
                    {editServerCost || '0'} ر.س
                  </span>
                </div>

                <div className="relative">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editServerCost === '0' ? '' : editServerCost}
                    onChange={(e) => setEditServerCost(e.target.value === '' ? '0' : e.target.value)}
                    placeholder="أدخل مبلغ السيرفر (مثال: 15، 25، 30)"
                    className="w-full bg-slate-900 border border-slate-700 focus:border-blue-500 rounded-xl px-3 py-2 text-xs text-white font-mono focus:outline-none"
                  />
                </div>

                {/* Pills */}
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pt-1">
                  {['0', '10', '15', '20', '25', '30', '50', '75', '100'].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setEditServerCost(amt)}
                      className={`py-1 px-2.5 rounded-lg text-[10px] font-mono font-bold shrink-0 transition-all ${
                        editServerCost === amt
                          ? 'bg-blue-500 text-slate-950 font-black'
                          : 'bg-slate-900 text-slate-400 border border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      {amt === '0' ? 'بدون' : `${amt} ر.س`}
                    </button>
                  ))}
                </div>
              </div>

              {/* Server Deduction Method Selector */}
              {Number(editServerCost) > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-bold text-slate-300">طريقة احتساب خصم السيرفر:</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditServerPaidBy('deduct_first')}
                      className={`p-2 rounded-xl text-[10px] font-bold transition-all text-center flex flex-col items-center justify-center ${
                        editServerPaidBy === 'deduct_first'
                          ? 'bg-blue-500 text-slate-950 font-black ring-2 ring-blue-400'
                          : 'bg-slate-800 text-slate-300 border border-slate-700'
                      }`}
                    >
                      <span>خصم السيرفر أولاً ✨</span>
                      <span className="text-[9px] opacity-80">(النسبة من الصافي)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditServerPaidBy('shop')}
                      className={`p-2 rounded-xl text-[10px] font-bold transition-all text-center flex flex-col items-center justify-center ${
                        editServerPaidBy === 'shop'
                          ? 'bg-emerald-500 text-slate-950 font-black ring-2 ring-emerald-400'
                          : 'bg-slate-800 text-slate-300 border border-slate-700'
                      }`}
                    >
                      <span>على المحل 🏢</span>
                      <span className="text-[9px] opacity-80">(الفني لا يتأثر)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditServerPaidBy('technician')}
                      className={`p-2 rounded-xl text-[10px] font-bold transition-all text-center flex flex-col items-center justify-center ${
                        editServerPaidBy === 'technician'
                          ? 'bg-purple-500 text-white font-black ring-2 ring-purple-400'
                          : 'bg-slate-800 text-slate-300 border border-slate-700'
                      }`}
                    >
                      <span>على الفني 🧑‍🔧</span>
                      <span className="text-[9px] opacity-80">(تُخصم من العمولة)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditServerPaidBy('split')}
                      className={`p-2 rounded-xl text-[10px] font-bold transition-all text-center flex flex-col items-center justify-center ${
                        editServerPaidBy === 'split'
                          ? 'bg-amber-500 text-slate-950 font-black ring-2 ring-amber-400'
                          : 'bg-slate-800 text-slate-300 border border-slate-700'
                      }`}
                    >
                      <span>مناصفة ٥٠/٥٠ ⚖️</span>
                      <span className="text-[9px] opacity-80">(نصف بنصف)</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Live Impact Preview */}
              <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 text-xs flex justify-between items-center">
                <div>
                  <span className="block text-[10px] text-slate-400">عمولة الفني:</span>
                  <strong className="text-emerald-400 font-mono text-sm">{formatCurrency(liveCalc.nominalCommissionHalalas, { numeralSystem: shop?.numeral_system })}</strong>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">حصة المحل:</span>
                  <strong className="text-slate-200 font-mono text-sm">{formatCurrency(liveCalc.shopShareHalalas, { numeralSystem: shop?.numeral_system })}</strong>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-400">صافي الربح:</span>
                  <strong className="text-white font-mono text-sm">{formatCurrency(liveCalc.netProfitHalalas, { numeralSystem: shop?.numeral_system })}</strong>
                </div>
              </div>

              {/* Actions */}
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-blue-500 to-indigo-500 hover:from-blue-400 hover:to-indigo-400 text-white font-black text-xs shadow-lg shadow-blue-500/20"
                >
                  حفظ التعديلات
                </button>
                <button
                  type="button"
                  onClick={() => setEditingJob(null)}
                  className="py-2.5 px-4 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 text-xs font-bold"
                >
                  إلغاء
                </button>
              </div>
            </div>
          </div>
        );
      })()}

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

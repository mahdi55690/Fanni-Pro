import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import type { CommissionBase, CommissionCalcMode, NumeralSystem } from '../types';
import { db } from '../db';
import {
  Wrench,
  Percent,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Smartphone,
  PhoneCall,
  UserCheck,
  Upload,
} from 'lucide-react';

export const OnboardingWizard: React.FC = () => {
  const { completeOnboarding } = useApp();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 1: Shop & Technician details (pre-fill with existing saved profile if available)
  const [shopName, setShopName] = useState(() => {
    return (typeof window !== 'undefined' ? localStorage.getItem('fanni_shop_name') : null) || 'مركز الأفق لصيانة وبرمجة الجوال';
  });
  const [techName, setTechName] = useState(() => {
    return (typeof window !== 'undefined' ? localStorage.getItem('fanni_tech_name') : null) || 'مهدي (فني سوفتوير)';
  });
  const [ownerWhatsApp, setOwnerWhatsApp] = useState(() => {
    return (typeof window !== 'undefined' ? localStorage.getItem('fanni_owner_whatsapp') : null) || '0501234567';
  });
  const [phoneError, setPhoneError] = useState('');
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const handleImportJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setRestoreError(null);
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = JSON.parse(evt.target?.result as string);
        if (data.jobs && data.shops) {
          await db.transaction(
            'rw',
            [db.shops, db.users, db.commissionRules, db.serviceTypes, db.jobs, db.payments, db.advances, db.expenses, db.dailyCloses, db.auditLogs],
            async () => {
              if (data.shops) await db.shops.bulkPut(data.shops);
              if (data.users) await db.users.bulkPut(data.users);
              if (data.commissionRules) await db.commissionRules.bulkPut(data.commissionRules);
              if (data.serviceTypes) await db.serviceTypes.bulkPut(data.serviceTypes);
              if (data.jobs) await db.jobs.bulkPut(data.jobs);
              if (data.payments) await db.payments.bulkPut(data.payments);
              if (data.advances) await db.advances.bulkPut(data.advances);
              if (data.expenses) await db.expenses.bulkPut(data.expenses);
              if (data.dailyCloses) await db.dailyCloses.bulkPut(data.dailyCloses);
              if (data.auditLogs) await db.auditLogs.bulkPut(data.auditLogs);
            }
          );
          if (typeof window !== 'undefined') {
            localStorage.setItem('fanni_is_onboarded', 'true');
            if (data.shops && data.shops[0]) {
              localStorage.setItem('fanni_shop_id', data.shops[0].id);
              localStorage.setItem('fanni_shop_name', data.shops[0].name);
              localStorage.setItem('fanni_owner_whatsapp', data.shops[0].owner_whatsapp);
            }
            if (data.users && data.users[0]) {
              localStorage.setItem('fanni_tech_name', data.users[0].name);
            }
          }
          window.location.reload();
        } else {
          setRestoreError('ملف النسخة الاحتياطية غير صالح أو لا يحتوي على سجلات فني برو.');
        }
      } catch {
        setRestoreError('حدث خطأ أثناء قراءة ملف النسخة الاحتياطية.');
      }
    };
    reader.readAsText(file);
  };

  // Step 2: Commission Rule
  const [base, setBase] = useState<CommissionBase>('net_profit');
  const [percent, setPercent] = useState<number>(50);
  const [calcMode, setCalcMode] = useState<CommissionCalcMode>('on_collected');

  // Step 3: Regional & Demo Data
  const [numeralSystem, setNumeralSystem] = useState<NumeralSystem>('western');
  const [hijriEnabled, setHijriEnabled] = useState(true);
  const [vatEnabled, setVatEnabled] = useState(false);
  const [loadDemo, setLoadDemo] = useState(true);

  const validateStep1 = () => {
    if (!shopName.trim()) return false;
    if (!techName.trim()) return false;
    
    const cleanPhone = ownerWhatsApp.replace(/\D/g, '');
    if (cleanPhone.length < 9) {
      setPhoneError('يرجى إدخال رقم واتساب صحيح يبدأ بـ 05 أو 9665');
      return false;
    }
    setPhoneError('');
    return true;
  };

  const handleNext = () => {
    if (step === 1) {
      if (!validateStep1()) return;
      setStep(2);
    } else if (step === 2) {
      setStep(3);
    }
  };

  const handleFinish = async () => {
    setIsSubmitting(true);
    try {
      let cleanPhone = ownerWhatsApp.replace(/\D/g, '');
      if (cleanPhone.startsWith('05')) {
        cleanPhone = '966' + cleanPhone.substring(1);
      } else if (cleanPhone.startsWith('5')) {
        cleanPhone = '966' + cleanPhone;
      }

      await completeOnboarding(
        {
          name: shopName.trim(),
          owner_whatsapp: cleanPhone,
          numeral_system: numeralSystem,
          hijri_enabled: hijriEnabled,
          vat_enabled: vatEnabled,
        },
        {
          name: techName.trim(),
        },
        {
          name: `${percent}% من ${base === 'net_profit' ? 'صافي الربح' : 'الإجمالي'}`,
          base,
          calc_mode: calcMode,
          percent,
        },
        loadDemo
      );
    } catch (err) {
      console.error('Failed to complete onboarding:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between p-4 sm:p-6 md:p-8 select-none">
      {/* Header */}
      <header className="pt-6 pb-4 text-center max-w-xl mx-auto w-full">
        <div className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 mb-3 shadow-lg shadow-emerald-500/20">
          <Wrench className="w-8 h-8 sm:w-9 sm:h-9" />
        </div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-white">فني برو | Fanni Pro</h1>
        <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-sm mx-auto">
          نظام متكامل لإدارة صيانة الجوالات واحتساب عمولة الفني بدقة الهللة بدون نزاعات
        </p>

        {/* Step Indicator */}
        <div className="flex items-center justify-center gap-2 mt-6">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-2 rounded-full transition-all duration-300 ${
                s === step
                  ? 'w-10 sm:w-12 bg-emerald-400'
                  : s < step
                  ? 'w-3 bg-emerald-600'
                  : 'w-3 bg-slate-700'
              }`}
            />
          ))}
        </div>
        <div className="text-xs text-slate-400 mt-2 font-medium">
          الخطوة {step} من 3:{' '}
          {step === 1 && 'بيانات المحل والمالك'}
          {step === 2 && 'قاعدة احتساب عمولتك'}
          {step === 3 && 'التفضيلات والبيانات التجريبية'}
        </div>
      </header>

      {/* Main Content Card (Responsive on Desktop max-w-2xl) */}
      <main className="bg-slate-800/90 border border-slate-700/80 rounded-3xl p-5 sm:p-7 shadow-2xl my-auto backdrop-blur-sm max-w-2xl mx-auto w-full">
        {/* STEP 1: Shop Details & Owner WhatsApp */}
        {step === 1 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-emerald-400" />
                  اسم المحل أو المركز
                </label>
                <input
                  type="text"
                  value={shopName}
                  onChange={(e) => setShopName(e.target.value)}
                  placeholder="مثال: مركز الأفق لصيانة الجوالات"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                  اسم الفني (أنت)
                </label>
                <input
                  type="text"
                  value={techName}
                  onChange={(e) => setTechName(e.target.value)}
                  placeholder="مثال: مهدي فني السوفتوير"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5 flex items-center gap-1.5">
                <PhoneCall className="w-4 h-4 text-emerald-400" />
                رقم واتساب المالك (لاستلام التقارير بنقرة واحدة)
              </label>
              <div className="relative">
                <input
                  type="tel"
                  dir="ltr"
                  value={ownerWhatsApp}
                  onChange={(e) => setOwnerWhatsApp(e.target.value)}
                  placeholder="05XXXXXXXX"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 text-left font-mono"
                />
              </div>
              {phoneError && <p className="text-xs text-rose-400 mt-1">{phoneError}</p>}
              <p className="text-[11px] text-slate-400 mt-1.5">
                لن يتم إرسال أي رسائل تلقائياً. ستتمكن من مراجعة التقرير وإرساله يدوياً في أي وقت.
              </p>
            </div>

            {/* Quick JSON Restore Option */}
            <div className="pt-3 border-t border-slate-700/60 flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900/60 p-3.5 rounded-2xl border border-dashed border-slate-700">
              <div className="text-right">
                <span className="text-xs font-bold text-slate-200 block">هل لديك نسخة احتياطية سابقة؟</span>
                <span className="text-[11px] text-slate-400">استرجع بيانات محلك وعملياتك فوراً في ثانية واحدة</span>
              </div>
              <label className="cursor-pointer py-2 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-750 border border-slate-600 text-xs font-bold text-emerald-400 flex items-center gap-1.5 transition-colors shrink-0">
                <Upload className="w-3.5 h-3.5" />
                استعادة نسخة JSON
                <input
                  type="file"
                  accept=".json"
                  onChange={handleImportJSON}
                  className="hidden"
                />
              </label>
            </div>
            {restoreError && (
              <p className="text-xs text-rose-400 bg-rose-500/10 p-2.5 rounded-xl border border-rose-500/30 font-medium">
                {restoreError}
              </p>
            )}
          </div>
        )}

        {/* STEP 2: Commission Formula */}
        {step === 2 && (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
                <Percent className="w-4 h-4 text-emerald-400" />
                أساس احتساب العمولة
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setBase('net_profit')}
                  className={`p-3.5 rounded-xl border text-right transition-all flex flex-col justify-between ${
                    base === 'net_profit'
                      ? 'bg-emerald-500/15 border-emerald-500 text-white ring-1 ring-emerald-500'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <span className="font-bold text-sm">صافي الربح</span>
                  <span className="text-[11px] text-slate-400 mt-1 leading-tight">
                    السعر - الخصم - تكلفة القطع والمصاريف (الموصى به)
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setBase('gross_price')}
                  className={`p-3.5 rounded-xl border text-right transition-all flex flex-col justify-between ${
                    base === 'gross_price'
                      ? 'bg-emerald-500/15 border-emerald-500 text-white ring-1 ring-emerald-500'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <span className="font-bold text-sm">إجمالي السعر</span>
                  <span className="text-[11px] text-slate-400 mt-1 leading-tight">
                    سعر العمل الكامل دون خصم تكلفة القطع
                  </span>
                </button>
              </div>
            </div>

            {/* Percentage selector */}
            <div className="bg-slate-900/60 border border-slate-700/60 rounded-2xl p-4">
              <div className="flex justify-between items-center mb-2">
                <label className="text-xs font-semibold text-slate-300">نسبة عمولتك من كل عملية</label>
                <span className="text-xl font-black text-emerald-400 font-mono">{percent}%</span>
              </div>
              <div className="grid grid-cols-4 gap-2 mb-3">
                {[40, 45, 50, 60].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPercent(p)}
                    className={`py-2 rounded-xl text-xs font-bold transition-colors ${
                      percent === p
                        ? 'bg-emerald-500 text-slate-950 font-black'
                        : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700'
                    }`}
                  >
                    {p}%
                  </button>
                ))}
              </div>
              <input
                type="range"
                min="10"
                max="90"
                step="1"
                value={percent}
                onChange={(e) => setPercent(parseInt(e.target.value, 10))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>

            {/* Timing / Calc Mode */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">
                توقيت استحقاق العمولة
              </label>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setCalcMode('on_collected')}
                  className={`w-full p-3 rounded-xl border text-right transition-all flex items-start gap-3 ${
                    calcMode === 'on_collected'
                      ? 'bg-emerald-500/15 border-emerald-500 text-white'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <CheckCircle2
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      calcMode === 'on_collected' ? 'text-emerald-400' : 'text-slate-600'
                    }`}
                  />
                  <div>
                    <div className="font-bold text-xs sm:text-sm">عند التحصيل الفعلي فقط (الموصى به لمنع النزاعات)</div>
                    <div className="text-[11px] text-slate-400 leading-tight mt-0.5">
                      الأعمال غير المدفوعة تظهر كـ "عمولة معلقة" ولا تُحسب في صافي المستحق إلا بعد السداد.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setCalcMode('on_invoice')}
                  className={`w-full p-3 rounded-xl border text-right transition-all flex items-start gap-3 ${
                    calcMode === 'on_invoice'
                      ? 'bg-emerald-500/15 border-emerald-500 text-white'
                      : 'bg-slate-900/60 border-slate-700 text-slate-300 hover:bg-slate-900'
                  }`}
                >
                  <CheckCircle2
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      calcMode === 'on_invoice' ? 'text-emerald-400' : 'text-slate-600'
                    }`}
                  />
                  <div>
                    <div className="font-bold text-xs sm:text-sm">عند إصدار الفاتورة فوراً</div>
                    <div className="text-[11px] text-slate-400 leading-tight mt-0.5">
                      تحسب العمولة مباشرة بمجرد اكتمال العمل حتى لو كان الحساب مؤجلاً.
                    </div>
                  </div>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: Regional Preferences & Demo Data */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/70 border border-slate-700/60">
                  <div>
                    <div className="text-xs font-semibold text-white">العملة والمنطقة</div>
                    <div className="text-[11px] text-slate-400">ريال سعودي (SAR) — الرياض</div>
                  </div>
                  <span className="text-xs px-2.5 py-1 rounded bg-slate-800 text-emerald-400 font-mono border border-slate-700">
                    ر.س
                  </span>
                </div>

                <div className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/70 border border-slate-700/60">
                  <div>
                    <div className="text-xs font-semibold text-white">شكل الأرقام</div>
                    <div className="text-[11px] text-slate-400">الإنجليزية أو الهندية</div>
                  </div>
                  <div className="flex bg-slate-800 rounded-lg p-0.5 border border-slate-700 text-xs">
                    <button
                      type="button"
                      onClick={() => setNumeralSystem('western')}
                      className={`px-3 py-1 rounded font-bold ${
                        numeralSystem === 'western' ? 'bg-emerald-500 text-slate-950 font-black' : 'text-slate-400'
                      }`}
                    >
                      123
                    </button>
                    <button
                      type="button"
                      onClick={() => setNumeralSystem('arabic')}
                      className={`px-3 py-1 rounded font-bold ${
                        numeralSystem === 'arabic' ? 'bg-emerald-500 text-slate-950 font-black' : 'text-slate-400'
                      }`}
                    >
                      ١٢٣
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/70 border border-slate-700/60 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-white">إظهار التاريخ الهجري</div>
                    <div className="text-[11px] text-slate-400">عرض تقويم أم القرى</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={hijriEnabled}
                    onChange={(e) => setHijriEnabled(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500 cursor-pointer"
                  />
                </label>

                <label className="flex items-center justify-between p-3.5 rounded-xl bg-slate-900/70 border border-slate-700/60 cursor-pointer">
                  <div>
                    <div className="text-xs font-semibold text-white">ضريبة القيمة المضافة (15%)</div>
                    <div className="text-[11px] text-slate-400">معطلة افتراضياً</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={vatEnabled}
                    onChange={(e) => setVatEnabled(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500 cursor-pointer"
                  />
                </label>
              </div>

              {/* Realistic Demo Data Option */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-950/40 to-slate-900 border border-emerald-500/40 shadow-inner">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={loadDemo}
                    onChange={(e) => setLoadDemo(e.target.checked)}
                    className="w-5 h-5 accent-emerald-500 cursor-pointer mt-0.5 shrink-0"
                  />
                  <div>
                    <div className="text-xs sm:text-sm font-bold text-emerald-300 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      تحميل 30 يوماً من البيانات التجريبية الواقعية (سعودية)
                    </div>
                    <div className="text-[11px] sm:text-xs text-slate-300 mt-1 leading-relaxed">
                      سجلات صيانة سوفتوير سعودية واقعية (آيفون، سامسونج، فك حماية، نقل بيانات، سلفيات وتقارير إقفال) لتجربة جميع الرسوم البيانية وكشف الحساب فوراً. يمكن حذفها في أي وقت من الإعدادات.
                    </div>
                  </div>
                </label>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Footer Navigation Buttons */}
      <footer className="pt-4 flex items-center justify-between gap-3 max-w-2xl mx-auto w-full">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => setStep((s) => (s - 1) as 1 | 2)}
            className="flex-1 py-3.5 px-5 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold hover:bg-slate-750 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
          >
            <ArrowRight className="w-4 h-4" />
            السابق
          </button>
        ) : (
          <div className="flex-1" />
        )}

        {step < 3 ? (
          <button
            type="button"
            onClick={handleNext}
            className="flex-1 py-3.5 px-6 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 active:scale-[0.98] text-slate-950 text-xs font-black shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-2"
          >
            التالي
            <ArrowLeft className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleFinish}
            className="flex-2 py-3.5 px-8 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 active:scale-[0.98] text-slate-950 text-xs sm:text-sm font-black shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2"
          >
            {isSubmitting ? 'جاري تجهيز النظام...' : 'بدء استخدام فني برو'}
            <CheckCircle2 className="w-4 h-4" />
          </button>
        )}
      </footer>
    </div>
  );
};

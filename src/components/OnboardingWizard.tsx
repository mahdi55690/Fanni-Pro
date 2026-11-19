import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import type { CommissionBase, CommissionCalcMode, NumeralSystem } from '../types';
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
} from 'lucide-react';

export const OnboardingWizard: React.FC = () => {
  const { completeOnboarding } = useApp();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Step 1: Shop & Technician details
  const [shopName, setShopName] = useState('مركز الأفق لصيانة وبرمجة الجوال');
  const [techName, setTechName] = useState('مهدي (فني سوفتوير)');
  const [ownerWhatsApp, setOwnerWhatsApp] = useState('0501234567');
  const [phoneError, setPhoneError] = useState('');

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
    
    // Clean phone number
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
      // Normalize Saudi WhatsApp number to international format e.g. 966501234567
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
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col justify-between p-4 max-w-md mx-auto select-none">
      {/* Header */}
      <header className="pt-6 pb-4 text-center">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 mb-3 shadow-lg shadow-emerald-500/20">
          <Wrench className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-black tracking-tight text-white">فني برو | Fanni Pro</h1>
        <p className="text-xs text-slate-400 mt-1">نظام إدارة صيانة الجوالات واحتساب عمولة الفني بدقة الهللة</p>

        {/* Step Indicator */}
        <div className="flex items-center justify-center gap-2 mt-6">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-2 rounded-full transition-all duration-300 ${
                s === step
                  ? 'w-8 bg-emerald-400'
                  : s < step
                  ? 'w-2 bg-emerald-600'
                  : 'w-2 bg-slate-700'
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

      {/* Main Content Card */}
      <main className="bg-slate-800/90 border border-slate-700/80 rounded-2xl p-5 shadow-xl my-auto backdrop-blur-sm">
        {/* STEP 1: Shop Details & Owner WhatsApp */}
        {step === 1 && (
          <div className="space-y-4">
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
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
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
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
              />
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
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500 text-left font-mono"
                />
              </div>
              {phoneError && <p className="text-xs text-rose-400 mt-1">{phoneError}</p>}
              <p className="text-[11px] text-slate-400 mt-1.5">
                لن يتم إرسال أي رسائل تلقائياً. ستتمكن من مراجعة التقرير وإرساله يدوياً في أي وقت.
              </p>
            </div>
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
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setBase('net_profit')}
                  className={`p-3 rounded-xl border text-right transition-all flex flex-col justify-between ${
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
                  className={`p-3 rounded-xl border text-right transition-all flex flex-col justify-between ${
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
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <label className="text-xs font-semibold text-slate-300">نسبة عمولتك من كل عملية</label>
                <span className="text-lg font-black text-emerald-400 font-mono">{percent}%</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5 mb-2">
                {[40, 45, 50, 60].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPercent(p)}
                    className={`py-2 rounded-lg text-xs font-bold transition-colors ${
                      percent === p
                        ? 'bg-emerald-500 text-slate-950 font-black'
                        : 'bg-slate-900 text-slate-300 border border-slate-700 hover:bg-slate-700'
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
                  className={`w-full p-2.5 rounded-xl border text-right transition-all flex items-start gap-2.5 ${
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
                    <div className="font-bold text-xs">عند التحصيل الفعلي فقط (الموصى به لمنع النزاعات)</div>
                    <div className="text-[11px] text-slate-400 leading-tight">
                      الأعمال غير المدفوعة تظهر كـ "عمولة معلقة" ولا تُحسب في صافي المستحق إلا بعد السداد.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setCalcMode('on_invoice')}
                  className={`w-full p-2.5 rounded-xl border text-right transition-all flex items-start gap-2.5 ${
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
                    <div className="font-bold text-xs">عند إصدار الفاتورة فوراً</div>
                    <div className="text-[11px] text-slate-400 leading-tight">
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
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900/70 border border-slate-700/60">
                <div>
                  <div className="text-xs font-semibold text-white">العملة والمنطقة</div>
                  <div className="text-[11px] text-slate-400">ريال سعودي (SAR) — توقيت الرياض</div>
                </div>
                <span className="text-xs px-2.5 py-1 rounded bg-slate-800 text-emerald-400 font-mono border border-slate-700">
                  ر.س
                </span>
              </div>

              {/* Digits Switch */}
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-900/70 border border-slate-700/60">
                <div>
                  <div className="text-xs font-semibold text-white">شكل الأرقام في التطبيق</div>
                  <div className="text-[11px] text-slate-400">الأرقام الإنجليزية الافتراضية أو الهندية</div>
                </div>
                <div className="flex bg-slate-800 rounded-lg p-0.5 border border-slate-700 text-xs">
                  <button
                    type="button"
                    onClick={() => setNumeralSystem('western')}
                    className={`px-2.5 py-1 rounded font-bold ${
                      numeralSystem === 'western' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    123
                  </button>
                  <button
                    type="button"
                    onClick={() => setNumeralSystem('arabic')}
                    className={`px-2.5 py-1 rounded font-bold ${
                      numeralSystem === 'arabic' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    ١٢٣
                  </button>
                </div>
              </div>

              {/* Hijri Calendar */}
              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-900/70 border border-slate-700/60 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-white">إظهار التاريخ الهجري</div>
                  <div className="text-[11px] text-slate-400">عرض التاريخ الهجري مع الميلادي في التقارير</div>
                </div>
                <input
                  type="checkbox"
                  checked={hijriEnabled}
                  onChange={(e) => setHijriEnabled(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 cursor-pointer"
                />
              </label>

              {/* VAT 15% Toggle */}
              <label className="flex items-center justify-between p-3 rounded-xl bg-slate-900/70 border border-slate-700/60 cursor-pointer">
                <div>
                  <div className="text-xs font-semibold text-white">تفعيل ضريبة القيمة المضافة (15%)</div>
                  <div className="text-[11px] text-slate-400">إضافة حقول الضريبة على الفواتير (معطلة افتراضياً)</div>
                </div>
                <input
                  type="checkbox"
                  checked={vatEnabled}
                  onChange={(e) => setVatEnabled(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 cursor-pointer"
                />
              </label>

              {/* Realistic Demo Data Option */}
              <div className="p-3.5 rounded-xl bg-gradient-to-br from-emerald-950/40 to-slate-900 border border-emerald-500/40 shadow-inner">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={loadDemo}
                    onChange={(e) => setLoadDemo(e.target.checked)}
                    className="w-5 h-5 accent-emerald-500 cursor-pointer mt-0.5 shrink-0"
                  />
                  <div>
                    <div className="text-xs font-bold text-emerald-300 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5" />
                      تحميل 30 يوماً من البيانات التجريبية الواقعية
                    </div>
                    <div className="text-[11px] text-slate-300 mt-1 leading-relaxed">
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
      <footer className="pt-4 flex items-center justify-between gap-3">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => setStep((s) => (s - 1) as 1 | 2)}
            className="flex-1 py-3 px-4 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold hover:bg-slate-700 active:scale-[0.98] transition-all flex items-center justify-center gap-1.5"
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
            className="flex-1 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 text-xs font-black shadow-lg shadow-emerald-500/20 transition-all flex items-center justify-center gap-1.5"
          >
            التالي
            <ArrowLeft className="w-4 h-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleFinish}
            className="flex-2 py-3 px-6 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 active:scale-[0.98] text-slate-950 text-xs font-black shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2"
          >
            {isSubmitting ? 'جاري تجهيز النظام...' : 'بدء استخدام فني برو'}
            <CheckCircle2 className="w-4 h-4" />
          </button>
        )}
      </footer>
    </div>
  );
};

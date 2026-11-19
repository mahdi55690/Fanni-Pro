import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { db } from '../db';
import { loadDemoData, clearDemoData } from '../db/demoData';
import { snapshotRule } from '../utils/commission';
import { DEFAULT_DAILY_TEMPLATE } from '../utils/reports';
import type { CommissionBase, CommissionCalcMode, NumeralSystem } from '../types';
import {
  Settings,
  Store,
  Percent,
  Sparkles,
  Download,
  Upload,
  RefreshCw,
  Trash2,
  CheckCircle2,
  Copy,
} from 'lucide-react';

export const SettingsView: React.FC = () => {
  const { shop, currentUser, defaultRule, updateShop } = useApp();

  const [shopName, setShopName] = useState(shop?.name || '');
  const [ownerWhatsApp, setOwnerWhatsApp] = useState(shop?.owner_whatsapp || '');
  const [numeralSystem, setNumeralSystem] = useState<NumeralSystem>(shop?.numeral_system || 'western');
  const [hijriEnabled, setHijriEnabled] = useState(shop?.hijri_enabled || false);
  const [vatEnabled, setVatEnabled] = useState(shop?.vat_enabled || false);

  const [base, setBase] = useState<CommissionBase>(defaultRule?.base || 'net_profit');
  const [percent, setPercent] = useState<number>(defaultRule?.percent || 50);
  const [calcMode, setCalcMode] = useState<CommissionCalcMode>(defaultRule?.calc_mode || 'on_collected');

  const [template, setTemplate] = useState(shop?.daily_template || DEFAULT_DAILY_TEMPLATE);

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleSaveSettings = async () => {
    if (!shop || !defaultRule) return;

    await updateShop({
      name: shopName.trim(),
      owner_whatsapp: ownerWhatsApp.replace(/\D/g, ''),
      numeral_system: numeralSystem,
      hijri_enabled: hijriEnabled,
      vat_enabled: vatEnabled,
      daily_template: template,
    });

    await db.commissionRules.update(defaultRule.id, {
      base,
      percent,
      calc_mode: calcMode,
      name: `${percent}% من ${base === 'net_profit' ? 'صافي الربح' : 'الإجمالي'}`,
    });

    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  const handleLoadDemo = async () => {
    if (!shop || !currentUser || !defaultRule) return;
    setDemoLoading(true);
    try {
      await loadDemoData(shop.id, currentUser.id, snapshotRule(defaultRule));
      alert('تم تحميل 30 يوماً من البيانات التجريبية الواقعية بنجاح!');
    } finally {
      setDemoLoading(false);
    }
  };

  const handleClearDemo = async () => {
    if (!shop) return;
    if (window.confirm('هل أنت متأكد من مسح جميع سجلات العمليات والسلفيات والمصروفات؟')) {
      await clearDemoData(shop.id);
      alert('تم مسح البيانات بنجاح.');
    }
  };

  const handleExportJSON = async () => {
    const backup = {
      shops: await db.shops.toArray(),
      users: await db.users.toArray(),
      commissionRules: await db.commissionRules.toArray(),
      serviceTypes: await db.serviceTypes.toArray(),
      jobs: await db.jobs.toArray(),
      advances: await db.advances.toArray(),
      expenses: await db.expenses.toArray(),
      dailyCloses: await db.dailyCloses.toArray(),
      exportedAt: new Date().toISOString(),
    };

    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fanni_pro_backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = JSON.parse(evt.target?.result as string);
        if (data.jobs && data.shops) {
          await db.transaction(
            'rw',
            [db.shops, db.users, db.commissionRules, db.serviceTypes, db.jobs, db.advances, db.expenses, db.dailyCloses],
            async () => {
              if (data.shops) await db.shops.bulkPut(data.shops);
              if (data.users) await db.users.bulkPut(data.users);
              if (data.commissionRules) await db.commissionRules.bulkPut(data.commissionRules);
              if (data.serviceTypes) await db.serviceTypes.bulkPut(data.serviceTypes);
              if (data.jobs) await db.jobs.bulkPut(data.jobs);
              if (data.advances) await db.advances.bulkPut(data.advances);
              if (data.expenses) await db.expenses.bulkPut(data.expenses);
              if (data.dailyCloses) await db.dailyCloses.bulkPut(data.dailyCloses);
            }
          );
          alert('تم استعادة النسخة الاحتياطية بنجاح!');
        } else {
          alert('ملف النسخة الاحتياطية غير صالح.');
        }
      } catch {
        alert('حدث خطأ أثناء قراءة الملف.');
      }
    };
    reader.readAsText(file);
  };

  const handleCopyOwnerLink = async () => {
    const ownerUrl = `${window.location.origin}/?view=owner`;
    await navigator.clipboard.writeText(ownerUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-900 text-slate-100 w-full max-w-6xl mx-auto select-none">
      {/* Header */}
      <header className="p-4 bg-slate-950/70 border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-3 mb-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Settings className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-black text-white">إعدادات المحل وقواعد العمل</h1>
            <p className="text-xs text-slate-400">تخصيص كامل للنظام بدون أي بيانات ثابتة في الكود</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleSaveSettings}
          className="py-2 px-5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 active:scale-95 text-slate-950 text-xs font-black shadow-md shadow-emerald-500/20 transition-all flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 stroke-[3]" />
          حفظ جميع التعديلات
        </button>
      </header>

      {savedSuccess && (
        <div className="p-3 mb-4 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold text-center animate-pulse">
          تم حفظ جميع الإعدادات والتفضيلات بنجاح!
        </div>
      )}

      {/* Main 2-Column Responsive Grid on Desktop */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* 1. Shop Profile & WhatsApp */}
        <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-5 space-y-3.5 shadow-sm">
          <h2 className="text-xs font-bold text-white flex items-center gap-2 pb-2 border-b border-slate-700/60">
            <Store className="w-4 h-4 text-emerald-400" />
            بيانات المحل ورقم المالك
          </h2>

          <div>
            <label className="block text-[11px] text-slate-300 font-semibold mb-1">اسم المحل أو المركز</label>
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs text-white focus:outline-none focus:border-emerald-500"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-300 font-semibold mb-1">
              رقم واتساب المالك (لاستلام التقارير اليدوية بنقرة واحدة)
            </label>
            <input
              type="tel"
              value={ownerWhatsApp}
              onChange={(e) => setOwnerWhatsApp(e.target.value)}
              placeholder="05XXXXXXXX أو 9665XXXXXXXX"
              className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs text-white font-mono focus:outline-none focus:border-emerald-500"
            />
          </div>

          {/* Owner Read-Only Link */}
          <div className="pt-2 border-t border-slate-700/60 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-slate-200 block">رابط المالك (للقراءة فقط)</span>
              <p className="text-[10px] text-slate-400">للاطلاع على الأعمال والإحصائيات دون حق التعديل</p>
            </div>
            <button
              type="button"
              onClick={handleCopyOwnerLink}
              className="py-1.5 px-3 rounded-lg bg-slate-900 border border-slate-700 text-xs text-emerald-400 font-bold hover:bg-slate-750 flex items-center gap-1.5 transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              {copiedLink ? 'تم النسخ!' : 'نسخ الرابط'}
            </button>
          </div>
        </div>

        {/* 2. Commission Rule Settings */}
        <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-5 space-y-3.5 shadow-sm">
          <h2 className="text-xs font-bold text-white flex items-center gap-2 pb-2 border-b border-slate-700/60">
            <Percent className="w-4 h-4 text-emerald-400" />
            قاعدة احتساب عمولة الفني
          </h2>

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-slate-300 font-semibold mb-1">أساس العمولة</label>
              <select
                value={base}
                onChange={(e) => setBase(e.target.value as CommissionBase)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
              >
                <option value="net_profit">صافي الربح (السعر - التكاليف)</option>
                <option value="gross_price">إجمالي السعر الكامل</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] text-slate-300 font-semibold mb-1">نسبة الفني (%)</label>
              <input
                type="number"
                min="1"
                max="100"
                value={percent}
                onChange={(e) => setPercent(parseInt(e.target.value, 10) || 50)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white font-mono text-center focus:outline-none focus:border-emerald-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-300 font-semibold mb-1">توقيت استحقاق العمولة</label>
            <select
              value={calcMode}
              onChange={(e) => setCalcMode(e.target.value as CommissionCalcMode)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
            >
              <option value="on_collected">عند التحصيل فقط (الموصى به لمنع النزاعات)</option>
              <option value="on_invoice">عند إصدار الفاتورة فوراً</option>
            </select>
            <p className="text-[10px] text-slate-400 mt-1">
              {calcMode === 'on_collected'
                ? 'الأعمال الآجلة غير المدفوعة تظل معلقة ولا تُحسب في المستحق إلا بعد السداد.'
                : 'تُحسب العمولة بمجرد اكتمال تذكرة الصيانة حتى لو كان الحساب مؤجلاً.'}
            </p>
          </div>
        </div>

        {/* 3. Regional & Formatting Preferences */}
        <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-5 space-y-3.5 shadow-sm">
          <h2 className="text-xs font-bold text-white flex items-center gap-2 pb-2 border-b border-slate-700/60">
            <Settings className="w-4 h-4 text-emerald-400" />
            التفضيلات الإقليمية والتنسيق
          </h2>

          <div className="flex items-center justify-between p-2 rounded-xl bg-slate-900/60 border border-slate-750">
            <div>
              <span className="text-xs text-slate-200 font-bold block">شكل الأرقام</span>
              <span className="text-[10px] text-slate-400">الإنجليزية الافتراضية أو الهندية</span>
            </div>
            <div className="flex bg-slate-850 rounded-lg p-0.5 border border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setNumeralSystem('western')}
                className={`px-3 py-1 rounded font-bold transition-all ${
                  numeralSystem === 'western' ? 'bg-emerald-500 text-slate-950 font-black' : 'text-slate-400'
                }`}
              >
                123
              </button>
              <button
                type="button"
                onClick={() => setNumeralSystem('arabic')}
                className={`px-3 py-1 rounded font-bold transition-all ${
                  numeralSystem === 'arabic' ? 'bg-emerald-500 text-slate-950 font-black' : 'text-slate-400'
                }`}
              >
                ١٢٣
              </button>
            </div>
          </div>

          <label className="flex items-center justify-between p-2 rounded-xl bg-slate-900/60 border border-slate-750 cursor-pointer">
            <div>
              <span className="text-xs text-slate-200 font-bold block">إظهار التاريخ الهجري مع الميلادي</span>
              <span className="text-[10px] text-slate-400">تقويم أم القرى في الترويسة والتقارير</span>
            </div>
            <input
              type="checkbox"
              checked={hijriEnabled}
              onChange={(e) => setHijriEnabled(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>

          <label className="flex items-center justify-between p-2 rounded-xl bg-slate-900/60 border border-slate-750 cursor-pointer">
            <div>
              <span className="text-xs text-slate-200 font-bold block">تفعيل ضريبة القيمة المضافة (15%)</span>
              <span className="text-[10px] text-slate-400">إضافة حقول الضريبة على الفواتير (معطلة افتراضياً)</span>
            </div>
            <input
              type="checkbox"
              checked={vatEnabled}
              onChange={(e) => setVatEnabled(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>
        </div>

        {/* 4. Report Template */}
        <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-5 space-y-2.5 shadow-sm">
          <div className="flex items-center justify-between pb-2 border-b border-slate-700/60">
            <h2 className="text-xs font-bold text-white">قالب رسالة تقرير اليومية (واتساب)</h2>
            <button
              type="button"
              onClick={() => setTemplate(DEFAULT_DAILY_TEMPLATE)}
              className="text-[11px] text-emerald-400 hover:underline font-bold"
            >
              استعادة الافتراضي
            </button>
          </div>
          <textarea
            rows={5}
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-xs text-slate-200 font-sans focus:outline-none focus:border-emerald-500"
          />
        </div>

        {/* 5. Demo Data Management */}
        <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-5 space-y-3 shadow-sm">
          <h2 className="text-xs font-bold text-emerald-300 flex items-center gap-2 pb-2 border-b border-slate-700/60">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            إدارة البيانات التجريبية
          </h2>

          <p className="text-[11px] text-slate-400">
            يمكنك تحميل 30 يوماً من سجلات صيانة السوفتوير الواقعية في السعودية لتجربة الرسوم البيانية وكشف الحساب، أو تصفيرها في أي وقت.
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={demoLoading}
              onClick={handleLoadDemo}
              className="py-2.5 px-3 rounded-xl bg-slate-900 border border-emerald-500/40 text-emerald-300 hover:bg-slate-750 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${demoLoading ? 'animate-spin' : ''}`} />
              تحميل 30 يوماً تجريبياً
            </button>

            <button
              type="button"
              onClick={handleClearDemo}
              className="py-2.5 px-3 rounded-xl bg-slate-900 border border-rose-500/40 text-rose-300 hover:bg-slate-750 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              تصفير كل البيانات
            </button>
          </div>
        </div>

        {/* 6. Backup & Restore */}
        <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-5 space-y-3 shadow-sm">
          <h2 className="text-xs font-bold text-white flex items-center gap-2 pb-2 border-b border-slate-700/60">
            <Download className="w-4 h-4 text-emerald-400" />
            النسخ الاحتياطي والاستعادة
          </h2>

          <p className="text-[11px] text-slate-400">
            احفظ نسخة كاملة من جميع أعمالك وسجلاتك محلياً بصيغة JSON لنقلها لأي جهاز آخر بأمان.
          </p>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExportJSON}
              className="py-2.5 px-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs font-bold hover:bg-slate-750 flex items-center justify-center gap-2 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              تصدير JSON
            </button>

            <label className="py-2.5 px-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs font-bold hover:bg-slate-750 flex items-center justify-center gap-2 cursor-pointer text-center transition-colors">
              <Upload className="w-3.5 h-3.5" />
              استعادة JSON
              <input type="file" accept=".json" onChange={handleImportJSON} className="hidden" />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
};

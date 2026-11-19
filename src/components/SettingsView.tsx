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

  // Local state for editing
  const [shopName, setShopName] = useState(shop?.name || '');
  const [ownerWhatsApp, setOwnerWhatsApp] = useState(shop?.owner_whatsapp || '');
  const [numeralSystem, setNumeralSystem] = useState<NumeralSystem>(shop?.numeral_system || 'western');
  const [hijriEnabled, setHijriEnabled] = useState(shop?.hijri_enabled || false);
  const [vatEnabled, setVatEnabled] = useState(shop?.vat_enabled || false);

  // Commission Rule
  const [base, setBase] = useState<CommissionBase>(defaultRule?.base || 'net_profit');
  const [percent, setPercent] = useState<number>(defaultRule?.percent || 50);
  const [calcMode, setCalcMode] = useState<CommissionCalcMode>(defaultRule?.calc_mode || 'on_collected');

  // Daily Template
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

  // Full Database JSON Backup Export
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

  // Restore JSON Backup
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
    <div className="flex-1 flex flex-col bg-slate-900 text-slate-100 max-w-md mx-auto w-full select-none pb-20">
      {/* Header */}
      <header className="p-4 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h1 className="text-base font-black text-white flex items-center gap-1.5">
            <Settings className="w-5 h-5 text-emerald-400" />
            إعدادات المحل وقواعد العمل
          </h1>
          <p className="text-[11px] text-slate-400">تخصيص كامل بدون أي بيانات ثابتة بالكود</p>
        </div>

        <button
          type="button"
          onClick={handleSaveSettings}
          className="py-1.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 text-xs font-black shadow-md transition-all flex items-center gap-1"
        >
          <CheckCircle2 className="w-3.5 h-3.5" />
          حفظ التعديلات
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar">
        {savedSuccess && (
          <div className="p-3 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold text-center">
            تم حفظ جميع الإعدادات بنجاح!
          </div>
        )}

        {/* 1. Shop Profile & WhatsApp */}
        <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-3">
          <h2 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Store className="w-4 h-4 text-emerald-400" />
            بيانات المحل ورقم المالك
          </h2>

          <div>
            <label className="block text-[10px] text-slate-400 mb-1">اسم المحل</label>
            <input
              type="text"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] text-slate-400 mb-1">
              رقم واتساب المالك (لاستلام التقارير اليدوية)
            </label>
            <input
              type="tel"
              value={ownerWhatsApp}
              onChange={(e) => setOwnerWhatsApp(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white font-mono"
            />
          </div>

          {/* Owner Read-Only Link */}
          <div className="pt-2 border-t border-slate-700/60">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-bold text-slate-200">رابط المالك (للقراءة فقط)</span>
                <p className="text-[10px] text-slate-400">للاطلاع على الأعمال والإحصائيات دون حق التعديل</p>
              </div>
              <button
                type="button"
                onClick={handleCopyOwnerLink}
                className="py-1.5 px-2.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-emerald-400 font-bold hover:bg-slate-750 flex items-center gap-1"
              >
                <Copy className="w-3 h-3" />
                {copiedLink ? 'تم النسخ!' : 'نسخ الرابط'}
              </button>
            </div>
          </div>
        </div>

        {/* 2. Commission Rule Settings */}
        <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-3">
          <h2 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Percent className="w-4 h-4 text-emerald-400" />
            قاعدة احتساب العمولة
          </h2>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-slate-400 mb-1">أساس العمولة</label>
              <select
                value={base}
                onChange={(e) => setBase(e.target.value as CommissionBase)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white"
              >
                <option value="net_profit">صافي الربح (السعر - التكاليف)</option>
                <option value="gross_price">إجمالي السعر الكامل</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1">النسبة (%)</label>
              <input
                type="number"
                min="1"
                max="100"
                value={percent}
                onChange={(e) => setPercent(parseInt(e.target.value, 10) || 50)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white font-mono text-center"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] text-slate-400 mb-1">توقيت استحقاق العمولة</label>
            <select
              value={calcMode}
              onChange={(e) => setCalcMode(e.target.value as CommissionCalcMode)}
              className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white"
            >
              <option value="on_collected">عند التحصيل فقط (الموصى به لمنع النزاعات)</option>
              <option value="on_invoice">عند إصدار الفاتورة فوراً</option>
            </select>
          </div>
        </div>

        {/* 3. Regional & Formatting Preferences */}
        <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-3">
          <h2 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Settings className="w-4 h-4 text-emerald-400" />
            التفضيلات الإقليمية والتنسيق
          </h2>

          <div className="flex items-center justify-between">
            <span className="text-xs text-slate-300">شكل الأرقام</span>
            <div className="flex bg-slate-900 rounded-lg p-0.5 border border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setNumeralSystem('western')}
                className={`px-3 py-1 rounded font-bold ${
                  numeralSystem === 'western' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                123
              </button>
              <button
                type="button"
                onClick={() => setNumeralSystem('arabic')}
                className={`px-3 py-1 rounded font-bold ${
                  numeralSystem === 'arabic' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                ١٢٣
              </button>
            </div>
          </div>

          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-xs text-slate-300">إظهار التاريخ الهجري مع الميلادي</span>
            <input
              type="checkbox"
              checked={hijriEnabled}
              onChange={(e) => setHijriEnabled(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <span className="text-xs text-slate-300">تفعيل ضريبة القيمة المضافة (15%)</span>
            <input
              type="checkbox"
              checked={vatEnabled}
              onChange={(e) => setVatEnabled(e.target.checked)}
              className="w-4 h-4 accent-emerald-500"
            />
          </label>
        </div>

        {/* 4. Report Template */}
        <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold text-white">قالب رسالة تقرير اليومية (واتساب)</h2>
            <button
              type="button"
              onClick={() => setTemplate(DEFAULT_DAILY_TEMPLATE)}
              className="text-[10px] text-emerald-400 hover:underline"
            >
              استعادة الافتراضي
            </button>
          </div>
          <textarea
            rows={6}
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
            className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-slate-200 font-sans"
          />
        </div>

        {/* 5. Demo Data Management */}
        <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-3">
          <h2 className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            إدارة البيانات التجريبية
          </h2>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={demoLoading}
              onClick={handleLoadDemo}
              className="py-2.5 px-3 rounded-xl bg-slate-900 border border-emerald-500/40 text-emerald-300 hover:bg-slate-750 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${demoLoading ? 'animate-spin' : ''}`} />
              تحميل 30 يوماً تجريبياً
            </button>

            <button
              type="button"
              onClick={handleClearDemo}
              className="py-2.5 px-3 rounded-xl bg-slate-900 border border-rose-500/40 text-rose-300 hover:bg-slate-750 text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              مسح كل البيانات
            </button>
          </div>
        </div>

        {/* 6. Backup & Restore */}
        <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-3">
          <h2 className="text-xs font-bold text-white flex items-center gap-1.5">
            <Download className="w-4 h-4 text-emerald-400" />
            النسخ الاحتياطي والاستعادة
          </h2>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExportJSON}
              className="py-2.5 px-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs font-bold hover:bg-slate-750 flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              تصدير JSON
            </button>

            <label className="py-2.5 px-3 rounded-xl bg-slate-900 border border-slate-700 text-slate-200 text-xs font-bold hover:bg-slate-750 flex items-center justify-center gap-1.5 cursor-pointer text-center">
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

import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { TodayDashboard } from './TodayDashboard';
import { QuickAddJob } from './QuickAddJob';
import { MonthAnalytics } from './MonthAnalytics';
import { StatementView } from './StatementView';
import { AdvancesAndExpenses } from './AdvancesAndExpenses';
import { SettingsView } from './SettingsView';
import { ReportShareModal } from './ReportShareModal';
import { PrintableReport } from './PrintableReport';
import { OwnerReadOnlyView } from './OwnerReadOnlyView';
import { SyncStatusBadge } from './SyncStatusBadge';
import { getTodayDateString } from '../utils/date';
import {
  Calendar,
  Plus,
  TrendingUp,
  FileText,
  Receipt,
  Settings,
  Wrench,
  UserCheck,
} from 'lucide-react';

export type ActiveTab = 'today' | 'quick_add' | 'month' | 'statement' | 'advances' | 'settings';

export const NavigationShell: React.FC = () => {
  const { shop, currentUser, defaultRule } = useApp();
  const [activeTab, setActiveTab] = useState<ActiveTab>('today');
  const [reportModalDate, setReportModalDate] = useState<string | null>(null);
  const [isOwnerView, setIsOwnerView] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('view') === 'owner') {
      setIsOwnerView(true);
    }
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  if (isOwnerView) {
    return <OwnerReadOnlyView />;
  }

  const navItems = [
    { id: 'today' as ActiveTab, label: 'أعمال اليوم', icon: Calendar },
    { id: 'month' as ActiveTab, label: 'تحليلات الشهر', icon: TrendingUp },
    { id: 'statement' as ActiveTab, label: 'كشف الحساب والمخالصة', icon: FileText },
    { id: 'advances' as ActiveTab, label: 'السلفيات والمصروفات', icon: Receipt },
    { id: 'settings' as ActiveTab, label: 'الإعدادات والبيانات', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 flex flex-col md:flex-row">
      {/* Printable Report in Background (Only rendered when window.print() is called) */}
      <PrintableReport date={reportModalDate || getTodayDateString()} />

      {/* ========================================================================= */}
      {/* DESKTOP & TABLET SIDEBAR (Visible on md: >= 768px in RTL)                 */}
      {/* ========================================================================= */}
      <aside className="hidden md:flex flex-col w-64 lg:w-72 bg-slate-950 border-s border-slate-800 p-5 shrink-0 no-print select-none justify-between">
        <div className="space-y-6">
          {/* Shop Brand Logo & Title */}
          <div className="flex items-center gap-3 pb-4 border-b border-slate-800/80">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 flex items-center justify-center font-black shadow-lg shadow-emerald-500/20 shrink-0">
              <Wrench className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-black text-white truncate">{shop?.name || 'فني برو'}</h1>
              <p className="text-[11px] text-emerald-400 font-bold flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                نظام الصيانة والعمولات
              </p>
            </div>
          </div>

          {/* Quick Add Big CTA Button for Desktop */}
          <button
            type="button"
            onClick={() => setActiveTab('quick_add')}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 text-xs font-black shadow-lg shadow-emerald-500/20 active:scale-[0.98] transition-all flex items-center justify-center gap-2"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            تسجيل عمل صيانة سريع (+)
          </button>

          {/* Nav Items List */}
          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full py-2.5 px-3.5 rounded-xl text-xs font-bold transition-all flex items-center gap-3 text-right ${
                    isActive
                      ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-black shadow-sm'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900 border border-transparent'
                  }`}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-emerald-400' : 'text-slate-500'}`} />
                  <span className="flex-1">{item.label}</span>
                  {isActive && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Technician Profile Card at Sidebar Footer */}
        <div className="pt-4 border-t border-slate-800/80 space-y-3">
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <UserCheck className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">{currentUser?.name || 'الفني'}</div>
                <div className="text-[10px] text-slate-400">فني سوفتوير معتمد</div>
              </div>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
              {defaultRule?.percent ?? 50}%
            </span>
          </div>

          <div className="flex items-center justify-between px-1">
            <SyncStatusBadge onOpenSettings={() => setActiveTab('settings')} />
            <span className="text-emerald-400 font-bold text-[10px]">PWA</span>
          </div>
        </div>
      </aside>

      {/* ========================================================================= */}
      {/* MAIN VIEWPORT CONTENT (Responsive max-w-6xl on desktop, full on mobile)    */}
      {/* ========================================================================= */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen pb-16 md:pb-0">
        {/* Mobile Top Header with Shop Brand & Cloud Sync Badge */}
        <header className="md:hidden flex items-center justify-between px-3.5 py-2.5 bg-slate-950/90 border-b border-slate-800 backdrop-blur-md sticky top-0 z-30 no-print">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 flex items-center justify-center font-black shrink-0">
              <Wrench className="w-3.5 h-3.5" />
            </div>
            <span className="text-xs font-black text-white truncate max-w-[140px]">
              {shop?.name || 'فني برو'}
            </span>
          </div>
          <SyncStatusBadge onOpenSettings={() => setActiveTab('settings')} />
        </header>

        <main className="flex-1 flex flex-col no-print w-full max-w-7xl mx-auto p-2 sm:p-4 md:p-6 lg:p-8">
          {activeTab === 'today' && (
            <TodayDashboard
              onOpenQuickAdd={() => setActiveTab('quick_add')}
              onOpenReportPreview={(date) => setReportModalDate(date)}
            />
          )}

          {activeTab === 'quick_add' && (
            <QuickAddJob
              onJobAdded={(_jobId) => {
                showToast('تم تسجيل العمل بنجاح وحساب عمولتك تلقائياً');
                setActiveTab('today');
              }}
              onCancel={() => setActiveTab('today')}
            />
          )}

          {activeTab === 'month' && <MonthAnalytics />}
          {activeTab === 'statement' && <StatementView />}
          {activeTab === 'advances' && <AdvancesAndExpenses />}
          {activeTab === 'settings' && <SettingsView />}
        </main>
      </div>

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 md:bottom-8 left-1/2 -translate-x-1/2 z-50 bg-emerald-500 text-slate-950 font-black px-4 py-2.5 rounded-2xl shadow-xl text-xs flex items-center gap-2 animate-bounce">
          <span>{toastMessage}</span>
        </div>
      )}

      {/* WhatsApp Report Share Modal */}
      {reportModalDate && (
        <ReportShareModal
          date={reportModalDate}
          onClose={() => setReportModalDate(null)}
        />
      )}

      {/* ========================================================================= */}
      {/* MOBILE-ONLY BOTTOM NAVIGATION BAR (Hidden on md: >= 768px)                */}
      {/* ========================================================================= */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-950/95 border-t border-slate-800 backdrop-blur-md no-print">
        <div className="flex items-center justify-around h-16 px-1 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => setActiveTab('today')}
            className={`flex flex-col items-center justify-center flex-1 h-full py-1 transition-colors ${
              activeTab === 'today' ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Calendar className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">اليوم</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('month')}
            className={`flex flex-col items-center justify-center flex-1 h-full py-1 transition-colors ${
              activeTab === 'month' ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <TrendingUp className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">الشهر</span>
          </button>

          <div className="relative -top-3 flex justify-center px-1">
            <button
              type="button"
              onClick={() => setActiveTab('quick_add')}
              className="w-13 h-13 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-slate-950 flex items-center justify-center shadow-lg shadow-emerald-500/30 hover:scale-105 active:scale-95 transition-all"
              title="تسجيل عمل جديد سريع"
            >
              <Plus className="w-7 h-7 stroke-[2.5]" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('statement')}
            className={`flex flex-col items-center justify-center flex-1 h-full py-1 transition-colors ${
              activeTab === 'statement' ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <FileText className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">كشف الحساب</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('advances')}
            className={`flex flex-col items-center justify-center flex-1 h-full py-1 transition-colors ${
              activeTab === 'advances' ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Receipt className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">السلفيات</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`flex flex-col items-center justify-center flex-1 h-full py-1 transition-colors ${
              activeTab === 'settings' ? 'text-emerald-400 font-bold' : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Settings className="w-5 h-5 mb-0.5" />
            <span className="text-[10px]">الإعدادات</span>
          </button>
        </div>
      </nav>
    </div>
  );
};

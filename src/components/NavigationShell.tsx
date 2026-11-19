import React, { useState, useEffect } from 'react';
import { TodayDashboard } from './TodayDashboard';
import { QuickAddJob } from './QuickAddJob';
import { MonthAnalytics } from './MonthAnalytics';
import { StatementView } from './StatementView';
import { AdvancesAndExpenses } from './AdvancesAndExpenses';
import { SettingsView } from './SettingsView';
import { ReportShareModal } from './ReportShareModal';
import { PrintableReport } from './PrintableReport';
import { OwnerReadOnlyView } from './OwnerReadOnlyView';
import { getTodayDateString } from '../utils/date';
import {
  Calendar,
  Plus,
  TrendingUp,
  FileText,
  Receipt,
  Settings,
} from 'lucide-react';

export type ActiveTab = 'today' | 'quick_add' | 'month' | 'statement' | 'advances' | 'settings';

export const NavigationShell: React.FC = () => {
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

  return (
    <div className="min-h-screen bg-slate-900 flex flex-col justify-between">
      {/* Printable Report in Background (Only rendered when window.print() is called) */}
      <PrintableReport date={reportModalDate || getTodayDateString()} />

      {/* Main Tab Screen */}
      <main className="flex-1 flex flex-col no-print">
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

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 bg-emerald-500 text-slate-950 font-black px-4 py-2.5 rounded-2xl shadow-xl text-xs flex items-center gap-2 animate-bounce">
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

      {/* Mobile-First Bottom Navigation Bar */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 bg-slate-950/95 border-t border-slate-800 backdrop-blur-md max-w-md mx-auto no-print">
        <div className="flex items-center justify-around h-16 px-1">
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

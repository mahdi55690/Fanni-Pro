import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { saveDailyClose } from '../db/jobs';
import { formatCurrency, sarToHalalas } from '../utils/currency';
import { formatArabicDate, formatHijriDate } from '../utils/date';
import {
  Lock,
  CheckCircle2,
  AlertTriangle,
  Send,
  X,
} from 'lucide-react';

interface CloseDayModalProps {
  date: string;
  expectedCashHalalas: number;
  existingClose?: {
    counted_cash_halalas: number;
    difference_halalas: number;
    notes?: string;
  };
  onClose: () => void;
  onOpenReportPreview: () => void;
}

export const CloseDayModal: React.FC<CloseDayModalProps> = ({
  date,
  expectedCashHalalas,
  existingClose,
  onClose,
  onOpenReportPreview,
}) => {
  const { shop, currentUser } = useApp();

  const [countedCash, setCountedCash] = useState(
    existingClose ? String(existingClose.counted_cash_halalas / 100) : String(expectedCashHalalas / 100)
  );
  const [notes, setNotes] = useState(existingClose?.notes || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isLocked, setIsLocked] = useState(Boolean(existingClose));

  const countedHalalas = sarToHalalas(countedCash);
  const diffHalalas = countedHalalas - expectedCashHalalas;

  const handleConfirmClose = async () => {
    if (!shop || !currentUser) return;
    setIsSubmitting(true);
    try {
      await saveDailyClose({
        shopId: shop.id,
        date,
        expectedCashHalalas,
        countedCashHalalas: countedHalalas,
        differenceHalalas: diffHalalas,
        notes: notes.trim() || undefined,
        closedBy: currentUser.id,
      });
      setIsLocked(true);
    } catch (err) {
      console.error('Failed to close day:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 select-none">
      <div className="bg-slate-900 border border-slate-700/80 rounded-t-3xl sm:rounded-3xl w-full max-w-md p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar">
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div>
            <h3 className="text-base font-black text-white flex items-center gap-1.5">
              <Lock className="w-5 h-5 text-emerald-400" />
              إقفال الصندوق ومطابقة اليومية
            </h3>
            <p className="text-[11px] text-slate-400">
              {formatArabicDate(date)} {shop?.hijri_enabled && `| ${formatHijriDate(date)}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Expected Cash in Drawer */}
        <div className={`border rounded-2xl p-4 text-center ${
          expectedCashHalalas < 0 ? 'bg-rose-950/30 border-rose-500/30' : 'bg-slate-800/80 border border-slate-700'
        }`}>
          <span className="block text-xs font-semibold text-slate-400 mb-1">
            النقد المتوقع في الصندوق (الكاش)
          </span>
          <span className={`text-2xl font-black font-mono ${
            expectedCashHalalas < 0 ? 'text-rose-400' : 'text-emerald-400'
          }`}>
            {formatCurrency(expectedCashHalalas, { numeralSystem: shop?.numeral_system })}
          </span>
          <p className="text-[10px] text-slate-400 mt-1">
            {expectedCashHalalas < 0
              ? '(تنبيه: المصروفات والسلف النقدية تفوق مدخول الكاش لليوم - عجز صندوق)'
              : '(مجموع النقد المحصل - المصروفات والسلف النقدية)'}
          </p>
        </div>

        {/* Counted Cash Input */}
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1.5">
            النقد الفعلي المعدود في الصندوق
          </label>
          <div className="relative">
            <input
              type="number"
              step="any"
              disabled={isLocked}
              value={countedCash}
              onChange={(e) => setCountedCash(e.target.value)}
              className="w-full bg-slate-800 border border-slate-700 rounded-xl px-4 py-3 text-xl font-black text-white font-mono text-center focus:outline-none focus:border-emerald-500 disabled:opacity-75"
              placeholder="0.00"
            />
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
              ر.س
            </span>
          </div>
        </div>

        {/* Difference Indicator */}
        <div
          className={`p-3.5 rounded-xl border flex items-center justify-between ${
            diffHalalas === 0
              ? 'bg-emerald-950/30 border-emerald-500/40 text-emerald-300'
              : diffHalalas < 0
              ? 'bg-rose-950/30 border-rose-500/40 text-rose-300'
              : 'bg-amber-950/30 border-amber-500/40 text-amber-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {diffHalalas === 0 ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            ) : (
              <AlertTriangle className="w-5 h-5" />
            )}
            <div>
              <div className="text-xs font-bold">
                {diffHalalas === 0
                  ? 'مطابقة تامة للصندوق'
                  : diffHalalas < 0
                  ? 'يوجد عجز في الصندوق'
                  : 'يوجد فائض في الصندوق'}
              </div>
              <div className="text-[10px] opacity-80">
                {diffHalalas === 0
                  ? 'المبلغ المعدود يطابق الحسابات بدقة'
                  : 'يُسجل الفرق تلقائياً في تقرير اليومية'}
              </div>
            </div>
          </div>
          <span className="text-sm font-black font-mono">
            {diffHalalas > 0 && '+'}
            {formatCurrency(diffHalalas, { numeralSystem: shop?.numeral_system })}
          </span>
        </div>

        {/* Notes */}
        <div>
          <label className="block text-xs font-semibold text-slate-300 mb-1">
            ملاحظات الإقفال (اختياري)
          </label>
          <textarea
            rows={2}
            disabled={isLocked}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="مثال: تم إبقاء 200 ريال فكة في الصندوق..."
            className="w-full bg-slate-800 border border-slate-700 rounded-xl p-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 disabled:opacity-75"
          />
        </div>

        {/* Actions */}
        <div className="space-y-2 pt-2">
          {!isLocked ? (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleConfirmClose}
              className="w-full py-3.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.98] text-slate-950 text-xs font-black shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2"
            >
              <Lock className="w-4 h-4" />
              {isSubmitting ? 'جاري الإقفال...' : 'تأكيد إقفال الصندوق وقفل اليومية'}
            </button>
          ) : (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-center text-xs font-bold flex items-center justify-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              تم إقفال هذا اليوم بنجاح وتم قفل السجلات لمنع التعديل غير المقصود
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenReportPreview();
            }}
            className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-black transition-all flex items-center justify-center gap-2 shadow-md"
          >
            <Send className="w-4 h-4" />
            معاينة وإرسال تقرير اليومية للمالك عبر واتساب
          </button>
        </div>
      </div>
    </div>
  );
};

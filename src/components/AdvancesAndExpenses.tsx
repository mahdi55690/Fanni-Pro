import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { formatCurrency, sarToHalalas } from '../utils/currency';
import { getTodayDateString } from '../utils/date';
import type { Advance, Expense, ExpenseCategory, ExpensePaidBy } from '../types';
import { syncEngine } from '../services/syncEngine';
import {
  MinusCircle,
  Plus,
  Trash2,
  Receipt,
} from 'lucide-react';

export const AdvancesAndExpenses: React.FC = () => {
  const { shop, currentUser } = useApp();
  const [activeTab, setActiveTab] = useState<'advances' | 'expenses'>('advances');

  // Form State - Advances
  const [advanceAmount, setAdvanceAmount] = useState('');
  const [advanceNote, setAdvanceNote] = useState('');
  const [advanceDate, setAdvanceDate] = useState(getTodayDateString());

  // Form State - Expenses
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseCategory, setExpenseCategory] = useState<ExpenseCategory>('tea_coffee');
  const [expensePaidBy, setExpensePaidBy] = useState<ExpensePaidBy>('shop');
  const [expenseDeduct, setExpenseDeduct] = useState(false);
  const [expenseNote, setExpenseNote] = useState('');
  const [expenseDate, setExpenseDate] = useState(getTodayDateString());

  const advances = useLiveQuery(
    () => db.advances.where('shop_id').equals(shop?.id || '').reverse().sortBy('date'),
    [shop?.id]
  ) || [];

  const expenses = useLiveQuery(
    () => db.expenses.where('shop_id').equals(shop?.id || '').reverse().sortBy('date'),
    [shop?.id]
  ) || [];

  const handleAddAdvance = async () => {
    if (!shop || !currentUser) return;
    const amountHalalas = sarToHalalas(advanceAmount);
    if (amountHalalas <= 0) return;

    const newAdvance: Advance = {
      id: `adv-${Date.now()}`,
      shop_id: shop.id,
      technician_id: currentUser.id,
      date: advanceDate,
      amount_halalas: amountHalalas,
      note: advanceNote.trim() || 'سلفة نقدية',
      settled: false,
      created_at: new Date().toISOString(),
    };

    await db.advances.put(newAdvance);
    await syncEngine.enqueueChange('advances', 'insert', newAdvance as unknown as Record<string, unknown>);
    setAdvanceAmount('');
    setAdvanceNote('');
  };

  const handleAddExpense = async () => {
    if (!shop || !currentUser) return;
    const amountHalalas = sarToHalalas(expenseAmount);
    if (amountHalalas <= 0) return;

    const newExpense: Expense = {
      id: `exp-${Date.now()}`,
      shop_id: shop.id,
      technician_id: currentUser.id,
      date: expenseDate,
      category: expenseCategory,
      amount_halalas: amountHalalas,
      note: expenseNote.trim() || undefined,
      paid_by: expensePaidBy,
      deduct_from_commission: expenseDeduct,
      created_at: new Date().toISOString(),
    };

    await db.expenses.put(newExpense);
    await syncEngine.enqueueChange('expenses', 'insert', newExpense as unknown as Record<string, unknown>);
    setExpenseAmount('');
    setExpenseNote('');
  };

  const handleDeleteAdvance = async (id: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذه السلفة؟')) {
      await db.advances.delete(id);
      await syncEngine.enqueueChange('advances', 'delete', { id, shop_id: shop?.id });
    }
  };

  const handleToggleSettleAdvance = async (id: string, currentSettled: boolean) => {
    const now = new Date().toISOString();
    const updates = {
      settled: !currentSettled,
      settled_at: !currentSettled ? now : undefined,
    };
    await db.advances.update(id, updates);
    const updated = await db.advances.get(id);
    if (updated) {
      await syncEngine.enqueueChange('advances', 'update', updated as unknown as Record<string, unknown>);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذا المصروف؟')) {
      await db.expenses.delete(id);
      await syncEngine.enqueueChange('expenses', 'delete', { id, shop_id: shop?.id });
    }
  };

  const categoryNames: Record<ExpenseCategory, string> = {
    tea_coffee: 'بوفيه وضيافة',
    tools: 'أدوات ومعدات صيانة',
    parts_stock: 'مشتريات قطع غيار',
    shop_rent: 'إيجار المحل',
    electricity: 'كهرباء وفواتير',
    other: 'مصروفات أخرى',
  };

  return (
    <div className="flex-1 flex flex-col bg-slate-900 text-slate-100 w-full max-w-6xl mx-auto select-none">
      {/* Header */}
      <header className="p-4 bg-slate-950/70 border border-slate-800 rounded-2xl flex flex-wrap items-center justify-between gap-3 mb-4 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-black text-white">إدارة السلفيات ومصروفات المحل</h1>
            <p className="text-xs text-slate-400">سجل شفاف لكل ما يُسحب نقداً من الصندوق أو يُنفق على المحل</p>
          </div>
        </div>

        {/* Tab switch */}
        <div className="flex bg-slate-850 rounded-xl p-1 border border-slate-700 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('advances')}
            className={`px-4 py-2 rounded-lg font-bold transition-all ${
              activeTab === 'advances' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            سلفيات الفني ({advances.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('expenses')}
            className={`px-4 py-2 rounded-lg font-bold transition-all ${
              activeTab === 'expenses' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
            }`}
          >
            المصروفات العامة ({expenses.length})
          </button>
        </div>
      </header>

      {/* Main Responsive Grid: Form on Left (5 cols) & History on Right (7 cols) on Desktop */}
      {activeTab === 'advances' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Add Advance Card */}
          <div className="md:col-span-5 bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm h-fit">
            <h2 className="text-xs font-bold text-white flex items-center gap-2 pb-2 border-b border-slate-700/60">
              <MinusCircle className="w-4 h-4 text-rose-400" />
              تسجيل سلفة نقدية جديدة من المالك
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-2.5">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">المبلغ المطلوب (ر.س)</label>
                <input
                  type="number"
                  step="any"
                  value={advanceAmount}
                  onChange={(e) => setAdvanceAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-sm text-white font-mono text-center focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">تاريخ السلفة</label>
                <input
                  type="date"
                  value={advanceDate}
                  onChange={(e) => setAdvanceDate(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1">بيان السلفة / ملاحظة</label>
              <input
                type="text"
                value={advanceNote}
                onChange={(e) => setAdvanceNote(e.target.value)}
                placeholder="مثال: سلفة نقداً من الصندوق لمصاريف شخصية..."
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <button
              type="button"
              onClick={handleAddAdvance}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs shadow-md transition-all flex items-center justify-center gap-2 active:scale-95"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              حفظ السلفة في الحساب
            </button>
          </div>

          {/* Advances History Table */}
          <div className="md:col-span-7 bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm">
            <h3 className="text-xs font-bold text-slate-200 pb-2 border-b border-slate-700/60">
              سجل السلفيات المسجلة ({advances.length})
            </h3>
            {advances.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">لا توجد سلفيات مسجلة</p>
            ) : (
              <div className="space-y-2">
                {advances.map((adv) => (
                  <div key={adv.id} className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-750 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">{adv.note}</span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                          adv.settled
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}>
                          {adv.settled ? 'تمت التسوية' : 'معلقة (غير مسددة)'}
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">{adv.date}</div>
                    </div>
                    <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-800">
                      <span className="font-mono font-black text-sm text-rose-400">
                        {formatCurrency(adv.amount_halalas, { numeralSystem: shop?.numeral_system })}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleSettleAdvance(adv.id, Boolean(adv.settled))}
                        className={`text-[10px] px-2.5 py-1 rounded-lg border font-bold transition-colors ${
                          adv.settled
                            ? 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-750'
                            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/20'
                        }`}
                        title={adv.settled ? 'إلغاء التسوية' : 'تأكيد التسوية والخصم'}
                      >
                        {adv.settled ? 'إلغاء التسوية' : 'تسوية السلفة'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteAdvance(adv.id)}
                        className="text-slate-500 hover:text-rose-400 p-1"
                        title="حذف السلفة"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Main Responsive Grid: Expenses */}
      {activeTab === 'expenses' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
          <div className="md:col-span-5 bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm h-fit">
            <h2 className="text-xs font-bold text-white flex items-center gap-2 pb-2 border-b border-slate-700/60">
              <Receipt className="w-4 h-4 text-emerald-400" />
              تسجيل مصروف جديد للمحل أو الصيانة
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-1 gap-2.5">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">المبلغ (ر.س)</label>
                <input
                  type="number"
                  step="any"
                  value={expenseAmount}
                  onChange={(e) => setExpenseAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-3 text-sm text-white font-mono text-center focus:outline-none focus:border-emerald-500"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">التصنيف</label>
                <select
                  value={expenseCategory}
                  onChange={(e) => setExpenseCategory(e.target.value as ExpenseCategory)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white"
                >
                  {Object.entries(categoryNames).map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-400 mb-1">الدافع</label>
                <div className="flex bg-slate-900 rounded-xl p-1 border border-slate-700 text-xs">
                  <button
                    type="button"
                    onClick={() => setExpensePaidBy('shop')}
                    className={`flex-1 py-1 rounded-lg font-bold ${
                      expensePaidBy === 'shop' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    المحل
                  </button>
                  <button
                    type="button"
                    onClick={() => setExpensePaidBy('technician')}
                    className={`flex-1 py-1 rounded-lg font-bold ${
                      expensePaidBy === 'technician' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
                    }`}
                  >
                    الفني
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 mb-1">التاريخ</label>
                <input
                  type="date"
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2 text-xs text-white"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-900/60 border border-slate-700/60 cursor-pointer">
              <input
                type="checkbox"
                checked={expenseDeduct}
                onChange={(e) => setExpenseDeduct(e.target.checked)}
                className="w-4 h-4 accent-emerald-500"
              />
              <span className="text-[11px] text-slate-300">
                خصم هذا المصروف من عمولة الفني؟ (الافتراضي: لا يُخصم)
              </span>
            </label>

            <div>
              <label className="block text-[10px] text-slate-400 mb-1">ملاحظة</label>
              <input
                type="text"
                value={expenseNote}
                onChange={(e) => setExpenseNote(e.target.value)}
                placeholder="مثال: فاتورة شاي وضيافة، كاوية لحام..."
                className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white"
              />
            </div>

            <button
              type="button"
              onClick={handleAddExpense}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs shadow-md transition-all flex items-center justify-center gap-2 active:scale-95"
            >
              <Plus className="w-4 h-4 stroke-[3]" />
              حفظ المصروف
            </button>
          </div>

          <div className="md:col-span-7 bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm">
            <h3 className="text-xs font-bold text-slate-200 pb-2 border-b border-slate-700/60">
              سجل المصروفات المسجلة ({expenses.length})
            </h3>
            {expenses.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">لا توجد مصروفات مسجلة</p>
            ) : (
              <div className="space-y-2">
                {expenses.map((exp) => (
                  <div key={exp.id} className="p-3.5 rounded-xl bg-slate-900/60 border border-slate-750 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-white">
                        {categoryNames[exp.category]} {exp.note && `• ${exp.note}`}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        {exp.date} • دافع المصروف: {exp.paid_by === 'shop' ? 'المحل' : 'الفني'}
                        {exp.deduct_from_commission && ' (مخصوم من العمولة)'}
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-xs text-slate-200">
                        {formatCurrency(exp.amount_halalas, { numeralSystem: shop?.numeral_system })}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteExpense(exp.id)}
                        className="text-slate-500 hover:text-rose-400 p-1"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

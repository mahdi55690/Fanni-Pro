import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { formatCurrency, sarToHalalas } from '../utils/currency';
import { getTodayDateString } from '../utils/date';
import type { Advance, Expense, ExpenseCategory, ExpensePaidBy } from '../types';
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

  // Live queries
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
    setExpenseAmount('');
    setExpenseNote('');
  };

  const handleDeleteAdvance = async (id: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذه السلفة؟')) {
      await db.advances.delete(id);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    if (window.confirm('هل أنت متأكد من حذف هذا المصروف؟')) {
      await db.expenses.delete(id);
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
    <div className="flex-1 flex flex-col bg-slate-900 text-slate-100 max-w-md mx-auto w-full select-none pb-20">
      {/* Header */}
      <header className="p-4 bg-slate-950/70 border-b border-slate-800 flex items-center justify-between">
        <div>
          <h1 className="text-base font-black text-white flex items-center gap-1.5">
            <Receipt className="w-5 h-5 text-emerald-400" />
            السلفيات والمصروفات
          </h1>
          <p className="text-[11px] text-slate-400">سجل عهد ومصروفات المحل والفني</p>
        </div>

        {/* Tab switch */}
        <div className="flex bg-slate-800 rounded-xl p-1 border border-slate-700 text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('advances')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
              activeTab === 'advances' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
            }`}
          >
            السلفيات
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('expenses')}
            className={`px-3 py-1.5 rounded-lg font-bold transition-all ${
              activeTab === 'expenses' ? 'bg-emerald-500 text-slate-950' : 'text-slate-400'
            }`}
          >
            المصروفات
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 no-scrollbar">
        {/* TAB 1: ADVANCES (السلفيات) */}
        {activeTab === 'advances' && (
          <div className="space-y-4">
            {/* Add Advance Card */}
            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-3">
              <h2 className="text-xs font-bold text-white flex items-center gap-1">
                <MinusCircle className="w-4 h-4 text-rose-400" />
                تسجيل سلفة نقدية للفني من المالك
              </h2>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">المبلغ (ر.س)</label>
                  <input
                    type="number"
                    step="any"
                    value={advanceAmount}
                    onChange={(e) => setAdvanceAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white font-mono text-center"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">التاريخ</label>
                  <input
                    type="date"
                    value={advanceDate}
                    onChange={(e) => setAdvanceDate(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2 text-xs text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] text-slate-400 mb-1">بيان السلفة / ملاحظة</label>
                <input
                  type="text"
                  value={advanceNote}
                  onChange={(e) => setAdvanceNote(e.target.value)}
                  placeholder="مثال: سلفة نقداً لمصاريف شخصية..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white"
                />
              </div>

              <button
                type="button"
                onClick={handleAddAdvance}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow-md transition-all flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                حفظ السلفة في الحساب
              </button>
            </div>

            {/* Advances History */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-300">سجل السلفيات ({advances.length})</h3>
              {advances.length === 0 ? (
                <p className="text-xs text-slate-500 py-3 text-center">لا توجد سلفيات مسجلة</p>
              ) : (
                advances.map((adv) => (
                  <div key={adv.id} className="p-3 rounded-xl bg-slate-800/60 border border-slate-750 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-white">{adv.note}</div>
                      <div className="text-[10px] text-slate-400">{adv.date}</div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-xs text-rose-400">
                        {formatCurrency(adv.amount_halalas, { numeralSystem: shop?.numeral_system })}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteAdvance(adv.id)}
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 2: EXPENSES (المصروفات) */}
        {activeTab === 'expenses' && (
          <div className="space-y-4">
            <div className="bg-slate-800/80 border border-slate-700 rounded-2xl p-4 space-y-3">
              <h2 className="text-xs font-bold text-white flex items-center gap-1">
                <Receipt className="w-4 h-4 text-emerald-400" />
                تسجيل مصروف جديد
              </h2>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">المبلغ (ر.س)</label>
                  <input
                    type="number"
                    step="any"
                    value={expenseAmount}
                    onChange={(e) => setExpenseAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white font-mono text-center"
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

              {/* Deduct from commission checkbox */}
              <label className="flex items-center gap-2 p-2 rounded-xl bg-slate-900/60 border border-slate-700/60 cursor-pointer">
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
                  placeholder="مثال: فاتورة شاي وسكر للمحل..."
                  className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white"
                />
              </div>

              <button
                type="button"
                onClick={handleAddExpense}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shadow-md transition-all flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                حفظ المصروف
              </button>
            </div>

            {/* Expenses History */}
            <div className="space-y-2">
              <h3 className="text-xs font-bold text-slate-300">سجل المصروفات ({expenses.length})</h3>
              {expenses.length === 0 ? (
                <p className="text-xs text-slate-500 py-3 text-center">لا توجد مصروفات مسجلة</p>
              ) : (
                expenses.map((exp) => (
                  <div key={exp.id} className="p-3 rounded-xl bg-slate-800/60 border border-slate-750 flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-white">
                        {categoryNames[exp.category]} {exp.note && `• ${exp.note}`}
                      </div>
                      <div className="text-[10px] text-slate-400">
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
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

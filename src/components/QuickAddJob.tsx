import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { createJob } from '../db/jobs';
import { calculateCommission, snapshotRule } from '../utils/commission';
import { formatCurrency, sarToHalalas } from '../utils/currency';
import { getTodayDateString } from '../utils/date';
import type { PaymentMethod, ServiceType, ServerCostPaidBy, JobStatus } from '../types';
import {
  Smartphone,
  Plus,
  RefreshCw,
  Tag,
  DollarSign,
  CreditCard,
  Banknote,
  ArrowRightLeft,
  Clock,
  Sparkles,
  ChevronDown,
  ChevronUp,
  User,
  Phone,
  FileText,
  Check,
  X,
  Search,
  Zap,
  Server,
  Layers,
} from 'lucide-react';

interface QuickAddJobProps {
  onJobAdded: (jobId: string) => void;
  onCancel?: () => void;
}

const COMMON_BRANDS = ['Apple', 'Samsung', 'Xiaomi', 'Huawei', 'Honor', 'Oppo', 'Realme', 'Other'];

export const QuickAddJob: React.FC<QuickAddJobProps> = ({ onJobAdded, onCancel }) => {
  const { shop, currentUser, defaultRule, serviceTypes } = useApp();

  const modelHistory = useLiveQuery(async () => {
    try {
      const jobs = await db.jobs.toArray();
      const sorted = jobs
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
        .slice(0, 50);
      const set = new Set<string>();
      sorted.forEach((j) => {
        if (j.device_model) set.add(j.device_model);
      });
      return Array.from(set);
    } catch {
      return [];
    }
  }) || [];

  const [selectedService, setSelectedService] = useState<ServiceType | null>(null);
  const [deviceBrand, setDeviceBrand] = useState('Apple');
  const [deviceModel, setDeviceModel] = useState('');
  const [priceCharged, setPriceCharged] = useState('80');
  const [discount, setDiscount] = useState('0');
  const [partsCost, setPartsCost] = useState('0');
  const [otherCost, setOtherCost] = useState('0');
  const [serverCost, setServerCost] = useState('0');
  const [serverPaidBy, setServerPaidBy] = useState<ServerCostPaidBy>('deduct_first');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [splitCash, setSplitCash] = useState('0');
  const [splitCard, setSplitCard] = useState('0');
  const [splitTransfer, setSplitTransfer] = useState('0');
  const [jobStatus, setJobStatus] = useState<JobStatus>('done');
  
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [imeiOrSerial, setImeiOrSerial] = useState('');
  const [showOptionalFields, setShowOptionalFields] = useState(false);
  const [showCosts, setShowCosts] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');

  // Comprehensive Software Services filtering & search
  const [serviceSearch, setServiceSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const SERVICE_CATEGORIES = [
    { id: 'all', label: 'الكل' },
    { id: 'accounts_frp', label: '🛡️ حسابات وحماية' },
    { id: 'flashing_rom', label: '⚡ تفليش ورومات' },
    { id: 'network_imei', label: '📶 شبكة وسيريال' },
    { id: 'ios_repair', label: '🍏 آيفون وريستور' },
    { id: 'data_recovery', label: '💾 بيانات ونسخ' },
  ];

  const filteredServices = serviceTypes.filter((srv) => {
    if (selectedCategory !== 'all' && srv.category && srv.category !== selectedCategory) {
      return false;
    }
    if (serviceSearch.trim()) {
      const q = serviceSearch.trim().toLowerCase();
      const matchAr = srv.name_ar.toLowerCase().includes(q);
      const matchEn = srv.name_en?.toLowerCase().includes(q) || false;
      return matchAr || matchEn;
    }
    return true;
  });

  useEffect(() => {
    if (serviceTypes && serviceTypes.length > 0 && !selectedService) {
      const first = serviceTypes[0];
      setSelectedService(first);
      if (first.default_price_halalas) {
        setPriceCharged(String(first.default_price_halalas / 100));
      }
      setPartsCost('0');
      setShowCosts(false);
    }
  }, [serviceTypes]);

  const handleSelectService = (srv: ServiceType) => {
    setSelectedService(srv);
    setPriceCharged(String(srv.default_price_halalas / 100));
    setPartsCost('0');
    setShowCosts(false);
  };

  const QUICK_PRESETS = [
    { label: '⚡ FRP سامسونج', brand: 'Samsung', srvId: 'srv-frp-bypass', price: '100' },
    { label: '🍏 فلاش آيفون', brand: 'Apple', srvId: 'srv-stock-flashing', price: '80' },
    { label: '✉️ إنشاء جيميل', brand: 'Samsung', srvId: 'srv-create-gmail', price: '30' },
    { label: '☁️ إنشاء آيكلاود', brand: 'Apple', srvId: 'srv-create-icloud', price: '40' },
    { label: '📲 تنزيل برامج', brand: 'Apple', srvId: 'srv-install-apps-setup', price: '30' },
    { label: '💬 نقل واتساب', brand: 'Samsung', srvId: 'srv-full-data-transfer', price: '70' },
    { label: '🔑 حساب شاومي', brand: 'Xiaomi', srvId: 'srv-mi-account', price: '120' },
    { label: '🛡️ تخطي آيكلاود', brand: 'Apple', srvId: 'srv-icloud-bypass', price: '150' },
  ];

  const handleApplyPreset = (preset: typeof QUICK_PRESETS[0]) => {
    setDeviceBrand(preset.brand);
    const target = serviceTypes.find((s) => s.id === preset.srvId) || serviceTypes.find((s) => s.name_ar.includes(preset.label.slice(2).trim()));
    if (target) {
      handleSelectService(target);
    }
    setPriceCharged(preset.price);
  };

  const priceHalalas = sarToHalalas(priceCharged);
  const discountHalalas = sarToHalalas(discount);
  const partsHalalas = sarToHalalas(partsCost);
  const otherHalalas = sarToHalalas(otherCost);
  const serverHalalas = sarToHalalas(serverCost);
  const finalPriceHalalas = Math.max(0, priceHalalas - discountHalalas);
  const splitCashHalalas = sarToHalalas(splitCash);
  const splitCardHalalas = sarToHalalas(splitCard);
  const splitTransferHalalas = sarToHalalas(splitTransfer);
  const splitTotalHalalas = splitCashHalalas + splitCardHalalas + splitTransferHalalas;
  const splitRemainingHalalas = finalPriceHalalas - splitTotalHalalas;
  const amountPaidHalalas =
    paymentMethod === 'unpaid'
      ? 0
      : paymentMethod === 'split'
      ? Math.min(finalPriceHalalas, splitTotalHalalas)
      : finalPriceHalalas;

  const activeRuleSnapshot = defaultRule ? snapshotRule(defaultRule) : {
    id: 'temp-rule',
    name: '50% Net',
    base: 'net_profit' as const,
    calc_mode: 'on_collected' as const,
    rule_type: 'percentage' as const,
    percent: 50,
  };

  const previewResult = calculateCommission({
    priceChargedHalalas: priceHalalas,
    discountHalalas,
    partsCostHalalas: partsHalalas,
    otherCostHalalas: otherHalalas,
    serverCostHalalas: serverHalalas,
    serverCostPaidBy: serverPaidBy,
    amountPaidHalalas,
    isReturned: false,
    rule: activeRuleSnapshot,
  });

  const handleSave = async (repeat = false) => {
    if (!shop || !currentUser) return;
    if (!selectedService) {
      setError('يرجى اختيار نوع الخدمة أو السوفتوير أولاً');
      return;
    }
    if (priceHalalas <= 0) {
      setError('يرجى تحديد سعر العمل');
      return;
    }
    if (discountHalalas >= priceHalalas) {
      setError('قيمة الخصم لا يمكن أن تكون أكبر من أو تساوي سعر العمل');
      return;
    }
    if (paymentMethod === 'split') {
      if (splitTotalHalalas <= 0) {
        setError('يرجى إدخال المبالغ المدفوعة في الدفع المجزأ أو اختيار آجل');
        return;
      }
      if (splitTotalHalalas > finalPriceHalalas) {
        setError('مجموع المبالغ المدفوعة في الدفع المجزأ يتجاوز السعر المطلوب بعد الخصم');
        return;
      }
    }
    if (serverHalalas > (priceHalalas - discountHalalas)) {
      if (!window.confirm('تنبيه: تكلفة السيرفر أكبر من السعر المطلوب بعد الخصم. هل أنت متأكد من الحفظ بهذه التكلفة؟')) {
        return;
      }
    }
    setError('');
    setIsSubmitting(true);

    try {
      const newJob = await createJob({
        shopId: shop.id,
        technicianId: currentUser.id,
        date: getTodayDateString(),
        serviceTypeId: selectedService.id,
        deviceBrand,
        deviceModel: deviceModel.trim() || 'جوال عام',
        imeiOrSerial,
        customerName,
        customerPhone,
        notes,
        priceChargedHalalas: priceHalalas,
        discountHalalas,
        partsCostHalalas: partsHalalas,
        otherCostHalalas: otherHalalas,
        serverCostHalalas: serverHalalas,
        serverCostPaidBy: serverPaidBy,
        paymentMethod,
        splitPayments:
          paymentMethod === 'split'
            ? [
                { method: 'cash', amountHalalas: splitCashHalalas },
                { method: 'card', amountHalalas: splitCardHalalas },
                { method: 'transfer', amountHalalas: splitTransferHalalas },
              ]
            : undefined,
        status: jobStatus,
        ruleSnapshot: activeRuleSnapshot,
      });

      onJobAdded(newJob.id);

      if (repeat) {
        setNotes('');
        setDeviceModel('');
        setSplitCash('0');
        setSplitCard('0');
        setSplitTransfer('0');
        setIsSubmitting(false);
      } else if (onCancel) {
        onCancel();
      }
    } catch (err) {
      console.error('Error creating job:', err);
      setError('حدث خطأ أثناء حفظ العمل');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-slate-900 text-slate-100 flex flex-col w-full max-w-5xl mx-auto select-none">
      {/* Top Header */}
      <div className="p-4 bg-slate-950/70 border border-slate-800 rounded-2xl flex items-center justify-between mb-3 shadow-sm">
        <div>
          <h2 className="text-base sm:text-lg font-black text-white flex items-center gap-2">
            <Plus className="w-5 h-5 text-emerald-400 stroke-[3]" />
            تسجيل عمل صيانة جديد
          </h2>
          <p className="text-xs text-slate-400">إدخال فائق السرعة، متوافق مع شاشات الكمبيوتر والجوال والآيباد</p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-xs text-slate-400 hover:text-white px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 flex items-center gap-1"
          >
            <X className="w-4 h-4" />
            إغلاق
          </button>
        )}
      </div>

      {/* ⭐ Quick Presets Bar (بنقرة واحدة لتسجيل أسرع) */}
      <div className="bg-slate-950/80 border border-slate-800 rounded-2xl p-3 mb-4 flex items-center gap-2 overflow-x-auto no-scrollbar shadow-sm">
        <span className="text-xs font-bold text-amber-400 shrink-0 flex items-center gap-1">
          <Zap className="w-3.5 h-3.5 fill-amber-400" />
          عمليات سريعة:
        </span>
        <div className="flex gap-2 flex-nowrap">
          {QUICK_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              onClick={() => handleApplyPreset(preset)}
              className="py-1.5 px-3 rounded-xl bg-slate-900 hover:bg-slate-850 border border-slate-750 hover:border-amber-400/50 text-slate-200 text-xs font-bold shrink-0 transition-all active:scale-95 flex items-center gap-1.5 shadow-sm"
            >
              <span>{preset.label}</span>
              <span className="text-emerald-400 font-mono text-[11px] font-black">{preset.price} ر.س</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main 2-Column Responsive Layout on Desktop (md:grid-cols-12) */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
        {/* Left Column on Desktop (7 cols): Service selection & Device Details */}
        <div className="md:col-span-7 space-y-4">
          {/* 1. Software Service Selection & Search */}
          <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <Tag className="w-4 h-4 text-emerald-400" />
                نوع عملية السوفتوير ({filteredServices.length})
              </label>

              {/* Quick Search */}
              <div className="relative w-full sm:w-60">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  placeholder="بحث سريع (FRP، روم، آيكلاود...)"
                  className="w-full bg-slate-900 border border-slate-700/80 rounded-xl py-1.5 ps-8 pe-7 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500"
                />
                {serviceSearch && (
                  <button
                    type="button"
                    onClick={() => setServiceSearch('')}
                    className="absolute end-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Category Filter Pills */}
            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
              {SERVICE_CATEGORIES.map((cat) => {
                const isActive = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`px-3 py-1.5 rounded-xl font-bold shrink-0 transition-all text-[11px] ${
                      isActive
                        ? 'bg-emerald-500 text-slate-950 shadow-sm'
                        : 'bg-slate-900/80 text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-slate-750'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Services Grid (Scrollable for compact ergonomics) */}
            <div className="max-h-60 sm:max-h-72 overflow-y-auto pr-1 grid grid-cols-2 sm:grid-cols-3 gap-2">
              {filteredServices.map((srv) => {
                const isSelected = selectedService?.id === srv.id;
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => handleSelectService(srv)}
                    className={`p-2.5 rounded-xl border text-right transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'bg-emerald-500/20 border-emerald-500 text-white shadow-sm ring-1 ring-emerald-500'
                        : 'bg-slate-900/80 border-slate-750 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <span className="font-bold text-xs line-clamp-2 leading-tight">{srv.name_ar}</span>
                    <span className="text-[11px] text-emerald-400 font-mono mt-1 font-bold">
                      {formatCurrency(srv.default_price_halalas, { numeralSystem: shop?.numeral_system })}
                    </span>
                  </button>
                );
              })}

              {filteredServices.length === 0 && (
                <div className="col-span-full py-8 text-center text-xs text-slate-400">
                  لا توجد عملية سوفتوير مطابقة لبحثك "{serviceSearch}"
                </div>
              )}
            </div>
          </div>

          {/* 2. Device Brand & Model Autocomplete */}
          <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 space-y-3">
            <label className="block text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <Smartphone className="w-4 h-4 text-emerald-400" />
              الشركة المصنعة وموديل الجهاز
            </label>

            {/* Quick Brand Pills */}
            <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
              {COMMON_BRANDS.map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => setDeviceBrand(b)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 transition-colors ${
                    deviceBrand === b
                      ? 'bg-emerald-500 text-slate-950 font-black shadow-sm'
                      : 'bg-slate-900 text-slate-300 border border-slate-700 hover:bg-slate-750'
                  }`}
                >
                  {b}
                </button>
              ))}
            </div>

            {/* Model Autocomplete */}
            <div className="relative">
              <input
                type="text"
                list="device-models"
                value={deviceModel}
                onChange={(e) => setDeviceModel(e.target.value)}
                placeholder="الموديل (مثال: Galaxy S24 Ultra / iPhone 15 Pro)"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
              />
              <datalist id="device-models">
                {modelHistory.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>
          </div>

          {/* 3. Optional Customer Info Accordion */}
          <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4">
            <button
              type="button"
              onClick={() => setShowOptionalFields(!showOptionalFields)}
              className="w-full text-right text-xs font-bold text-slate-300 hover:text-white flex items-center justify-between"
            >
              <span>+ بيانات العميل والرقم التسلسلي (اختياري)</span>
              {showOptionalFields ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>

            {showOptionalFields && (
              <div className="space-y-3 pt-3 mt-3 border-t border-slate-700/60">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1 flex items-center gap-1">
                      <User className="w-3 h-3" />
                      اسم العميل
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="اختياري"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1 flex items-center gap-1">
                      <Phone className="w-3 h-3" />
                      رقم الجوال
                    </label>
                    <input
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="05XXXXXXXX"
                      className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white font-mono"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-1 flex items-center gap-1">
                    <Smartphone className="w-3 h-3" />
                    رقم IMEI أو السيريال
                  </label>
                  <input
                    type="text"
                    value={imeiOrSerial}
                    onChange={(e) => setImeiOrSerial(e.target.value)}
                    placeholder="اختياري (15 رقم)"
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[10px] text-slate-400 mb-1 flex items-center gap-1">
                    <FileText className="w-3 h-3" />
                    ملاحظات الصيانة
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="ملاحظات العطل أو كلمة مرور الجهاز..."
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl p-2.5 text-xs text-white"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column on Desktop (5 cols): Financials, Payment & Live Commission */}
        <div className="md:col-span-5 space-y-4">
          {/* Price & Costs Card */}
          <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                <DollarSign className="w-4 h-4 text-emerald-400" />
                السعر المطلوب (ر.س)
              </label>
              <button
                type="button"
                onClick={() => setShowCosts(!showCosts)}
                className="text-[11px] text-emerald-400 hover:underline flex items-center gap-0.5"
              >
                {showCosts ? 'إخفاء التكاليف والخصم' : '+ تكلفة قطع / خصم'}
                {showCosts ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              </button>
            </div>

            <div className="relative">
              <input
                type="number"
                step="any"
                value={priceCharged}
                onChange={(e) => setPriceCharged(e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-4 py-3.5 text-2xl font-black text-emerald-400 font-mono text-center focus:outline-none focus:border-emerald-500"
                placeholder="0.00"
              />
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                ر.س
              </span>
            </div>

            {/* Collapsible Costs */}
            {showCosts && (
              <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-700/50">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">الخصم</label>
                  <input
                    type="number"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-xs text-white font-mono text-center"
                    placeholder="0"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">قطع غيار</label>
                  <input
                    type="number"
                    value={partsCost}
                    onChange={(e) => setPartsCost(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-xs text-white font-mono text-center"
                    placeholder="0"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-400 mb-1">أخرى</label>
                  <input
                    type="number"
                    value={otherCost}
                    onChange={(e) => setOtherCost(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg p-2 text-xs text-white font-mono text-center"
                    placeholder="0"
                  />
                </div>
              </div>
            )}

            {/* Server Credits & Box Cost Calculator */}
            <div className="pt-2 border-t border-slate-700/50 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-300 flex items-center gap-1.5">
                  <Server className="w-3.5 h-3.5 text-blue-400" />
                  تكلفة سيرفر / كردت فك (قابلة للتعديل)
                </span>
                <span className="text-[11px] text-blue-400 font-mono font-bold">
                  {serverCost !== '0' && serverCost !== '' ? `${serverCost} ر.س` : '0 ر.س'}
                </span>
              </div>

              {/* Editable Server Cost Input with Currency Badge */}
              <div className="space-y-1.5">
                <div className="relative flex items-center">
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={serverCost === '0' ? '' : serverCost}
                    onChange={(e) => {
                      const val = e.target.value;
                      setServerCost(val === '' ? '0' : val);
                    }}
                    placeholder="أدخل مبلغ تكلفة السيرفر (مثال: 15، 25، 37)"
                    className="w-full bg-slate-900 border border-slate-700 focus:border-blue-500 rounded-xl px-4 py-2 text-xs text-white font-mono placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                  />
                  <span className="absolute left-3 text-xs text-slate-400 font-mono pointer-events-none">
                    ر.س
                  </span>
                </div>

                {/* Quick Server Credit Pills */}
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
                  {['0', '10', '15', '20', '25', '30', '50', '75', '100'].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setServerCost(amt)}
                      className={`py-1 px-2.5 rounded-lg text-[11px] font-mono font-bold shrink-0 transition-all ${
                        serverCost === amt
                          ? 'bg-blue-500 text-slate-950 font-black shadow-sm'
                          : 'bg-slate-900 text-slate-400 hover:bg-slate-750 border border-slate-750'
                      }`}
                    >
                      {amt === '0' ? 'بدون' : `${amt} ر.س`}
                    </button>
                  ))}
                </div>
              </div>

              {Number(serverCost) > 0 && (
                <div className="space-y-2 pt-1 bg-slate-900/60 p-2.5 rounded-xl border border-blue-500/20">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-slate-300 font-bold">طريقة احتساب تكلفة السيرفر:</span>
                    <span className="text-blue-300 font-bold text-[10px]">
                      {serverPaidBy === 'deduct_first' && 'خصم السيرفر أولاً ثم تطبيق النسبة ✨'}
                      {serverPaidBy === 'shop' && 'على المحل بالكامل 🏢'}
                      {serverPaidBy === 'technician' && 'على الفني بالكامل 🧑‍🔧'}
                      {serverPaidBy === 'split' && 'مناصفة 50/50 ⚖️'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setServerPaidBy('deduct_first')}
                      className={`py-2 px-2 rounded-xl text-[10px] font-bold transition-all text-center flex flex-col items-center justify-center gap-0.5 ${
                        serverPaidBy === 'deduct_first'
                          ? 'bg-blue-500 text-slate-950 font-black shadow-sm ring-2 ring-blue-400'
                          : 'bg-slate-850 text-slate-300 border border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <span>خصم السيرفر أولاً ✨</span>
                      <span className="text-[9px] opacity-80">(النسبة من الصافي)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setServerPaidBy('shop')}
                      className={`py-2 px-2 rounded-xl text-[10px] font-bold transition-all text-center flex flex-col items-center justify-center gap-0.5 ${
                        serverPaidBy === 'shop'
                          ? 'bg-emerald-500 text-slate-950 font-black shadow-sm ring-2 ring-emerald-400'
                          : 'bg-slate-850 text-slate-300 border border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <span>على المحل 🏢</span>
                      <span className="text-[9px] opacity-80">(الفني لا يتأثر)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setServerPaidBy('technician')}
                      className={`py-2 px-2 rounded-xl text-[10px] font-bold transition-all text-center flex flex-col items-center justify-center gap-0.5 ${
                        serverPaidBy === 'technician'
                          ? 'bg-purple-500 text-white font-black shadow-sm ring-2 ring-purple-400'
                          : 'bg-slate-850 text-slate-300 border border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <span>على الفني 🧑‍🔧</span>
                      <span className="text-[9px] opacity-80">(تُخصم من العمولة)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setServerPaidBy('split')}
                      className={`py-2 px-2 rounded-xl text-[10px] font-bold transition-all text-center flex flex-col items-center justify-center gap-0.5 ${
                        serverPaidBy === 'split'
                          ? 'bg-amber-500 text-slate-950 font-black shadow-sm ring-2 ring-amber-400'
                          : 'bg-slate-850 text-slate-300 border border-slate-700 hover:bg-slate-800'
                      }`}
                    >
                      <span>مناصفة ٥٠/٥٠ ⚖️</span>
                      <span className="text-[9px] opacity-80">(نصف بنصف)</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Payment Method Switcher */}
          <div className="bg-slate-800/60 border border-slate-700/80 rounded-2xl p-4 space-y-2">
            <label className="block text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <CreditCard className="w-4 h-4 text-emerald-400" />
              طريقة استلام الحساب
            </label>
            <div className="grid grid-cols-5 gap-1.5">
              <button
                type="button"
                onClick={() => setPaymentMethod('cash')}
                className={`p-2 rounded-xl border text-center transition-all flex flex-col items-center gap-1 ${
                  paymentMethod === 'cash'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 font-bold'
                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:bg-slate-750'
                }`}
              >
                <Banknote className="w-4 h-4" />
                <span className="text-[11px]">نقدي</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('card')}
                className={`p-2 rounded-xl border text-center transition-all flex flex-col items-center gap-1 ${
                  paymentMethod === 'card'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 font-bold'
                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:bg-slate-750'
                }`}
              >
                <CreditCard className="w-4 h-4" />
                <span className="text-[11px]">شبكة</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('transfer')}
                className={`p-2 rounded-xl border text-center transition-all flex flex-col items-center gap-1 ${
                  paymentMethod === 'transfer'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 font-bold'
                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:bg-slate-750'
                }`}
              >
                <ArrowRightLeft className="w-4 h-4" />
                <span className="text-[11px]">تحويل</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPaymentMethod('split');
                  if (splitTotalHalalas === 0 && finalPriceHalalas > 0) {
                    const half = Math.round(finalPriceHalalas / 2 / 100);
                    const rest = (finalPriceHalalas - half * 100) / 100;
                    setSplitCash(String(half));
                    setSplitCard(String(rest));
                    setSplitTransfer('0');
                  }
                }}
                className={`p-2 rounded-xl border text-center transition-all flex flex-col items-center gap-1 ${
                  paymentMethod === 'split'
                    ? 'bg-purple-500/20 border-purple-500 text-purple-300 font-bold'
                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:bg-slate-750'
                }`}
              >
                <Layers className="w-4 h-4" />
                <span className="text-[11px]">مجزأ</span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('unpaid')}
                className={`p-2 rounded-xl border text-center transition-all flex flex-col items-center gap-1 ${
                  paymentMethod === 'unpaid'
                    ? 'bg-amber-500/20 border-amber-500 text-amber-300 font-bold'
                    : 'bg-slate-900 border-slate-700 text-slate-400 hover:bg-slate-750'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span className="text-[11px]">آجل</span>
              </button>
            </div>

            {/* Split Payment Breakdown Drawer */}
            {paymentMethod === 'split' && (
              <div className="mt-2 p-3 rounded-xl bg-slate-900/90 border border-purple-500/30 space-y-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-purple-300">توزيع المبلغ ({formatCurrency(finalPriceHalalas, { numeralSystem: shop?.numeral_system })}):</span>
                  <button
                    type="button"
                    onClick={() => {
                      const rem = Math.max(0, finalPriceHalalas - splitCashHalalas - splitTransferHalalas);
                      setSplitCard(String(rem / 100));
                    }}
                    className="text-[10px] text-sky-400 hover:underline font-bold"
                  >
                    إكمال الباقي شبكة ⚡
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">نقدي (ر.س)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={splitCash === '0' ? '' : splitCash}
                      onChange={(e) => setSplitCash(e.target.value === '' ? '0' : e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-950 border border-slate-700 focus:border-emerald-500 rounded-lg p-2 text-xs text-white font-mono text-center focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">شبكة (ر.س)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={splitCard === '0' ? '' : splitCard}
                      onChange={(e) => setSplitCard(e.target.value === '' ? '0' : e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-950 border border-slate-700 focus:border-sky-500 rounded-lg p-2 text-xs text-white font-mono text-center focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">تحويل (ر.س)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={splitTransfer === '0' ? '' : splitTransfer}
                      onChange={(e) => setSplitTransfer(e.target.value === '' ? '0' : e.target.value)}
                      placeholder="0"
                      className="w-full bg-slate-950 border border-slate-700 focus:border-purple-500 rounded-lg p-2 text-xs text-white font-mono text-center focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between text-[10px] pt-1 border-t border-slate-800">
                  <span className="text-slate-300">
                    المحصل الآن: <strong className="font-mono text-emerald-400">{formatCurrency(splitTotalHalalas, { numeralSystem: shop?.numeral_system })}</strong>
                  </span>
                  {splitRemainingHalalas > 0 ? (
                    <span className="text-amber-400 font-bold">
                      متبقي آجل: <strong className="font-mono">{formatCurrency(splitRemainingHalalas, { numeralSystem: shop?.numeral_system })}</strong>
                    </span>
                  ) : splitRemainingHalalas < 0 ? (
                    <span className="text-rose-400 font-bold">
                      زيادة عن السعر: <strong className="font-mono">{formatCurrency(Math.abs(splitRemainingHalalas), { numeralSystem: shop?.numeral_system })}</strong>
                    </span>
                  ) : (
                    <span className="text-emerald-400 font-bold">مسدد بالكامل ✅</span>
                  )}
                </div>
              </div>
            )}

            {/* Job Execution Status (Done vs Pending Server) */}
            <div className="pt-2 border-t border-slate-700/50 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-300">حالة التنفيذ:</span>
              <div className="flex bg-slate-900 rounded-xl p-1 border border-slate-700 text-[11px]">
                <button
                  type="button"
                  onClick={() => setJobStatus('done')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all ${
                    jobStatus === 'done'
                      ? 'bg-emerald-500 text-slate-950 font-black'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  مكتمل ✅
                </button>
                <button
                  type="button"
                  onClick={() => setJobStatus('pending')}
                  className={`px-3 py-1 rounded-lg font-bold transition-all ${
                    jobStatus === 'pending'
                      ? 'bg-sky-500 text-slate-950 font-black'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  قيد التنفيذ / بانتظار السيرفر ⏳
                </button>
              </div>
            </div>
          </div>

          {/* Live Commission Card */}
          <div className="bg-gradient-to-br from-slate-800 to-slate-850 border border-emerald-500/30 rounded-2xl p-4 shadow-lg space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
              <span className="flex items-center gap-1 text-emerald-400 font-bold">
                <Sparkles className="w-4 h-4" />
                احتساب العمولة الفوري ({activeRuleSnapshot.percent}%)
              </span>
              <span>صافي الربح: <strong className="text-white font-mono">{formatCurrency(previewResult.netProfitHalalas, { numeralSystem: shop?.numeral_system })}</strong></span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-center">
              <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-xl p-3">
                <span className="block text-xs text-emerald-300 font-bold mb-0.5">حصتك (الفني)</span>
                <span className="text-xl font-black text-emerald-400 font-mono">
                  {formatCurrency(
                    paymentMethod === 'unpaid' && activeRuleSnapshot.calc_mode === 'on_collected'
                      ? previewResult.pendingCommissionHalalas
                      : previewResult.earnedCommissionHalalas,
                    { numeralSystem: shop?.numeral_system }
                  )}
                </span>
                {previewResult.pendingCommissionHalalas > 0 && activeRuleSnapshot.calc_mode === 'on_collected' && (
                  <span className="block text-[10px] text-amber-400 mt-1 font-bold">
                    (معلقة حتى السداد: {formatCurrency(previewResult.pendingCommissionHalalas, { numeralSystem: shop?.numeral_system })})
                  </span>
                )}
              </div>

              <div className="bg-slate-900/60 border border-slate-750 rounded-xl p-3">
                <span className="block text-xs text-slate-400 font-bold mb-0.5">حصة المحل</span>
                <span className="text-xl font-black text-slate-200 font-mono">
                  {formatCurrency(previewResult.shopShareHalalas, { numeralSystem: shop?.numeral_system })}
                </span>
              </div>
            </div>

            {serverHalalas > 0 && (
              <div className="text-[10px] text-blue-300 bg-blue-950/50 border border-blue-500/30 rounded-xl p-2 flex items-center justify-between">
                <span>تكلفة سيرفر مخصومة: <strong>{formatCurrency(serverHalalas, { numeralSystem: shop?.numeral_system })}</strong></span>
                <span className="font-bold">
                  ({serverPaidBy === 'deduct_first'
                    ? 'خصم السيرفر أولاً ثم احتساب النسبة'
                    : serverPaidBy === 'shop'
                    ? 'مخصومة من حصة المحل'
                    : serverPaidBy === 'technician'
                    ? 'مخصومة من عمولة الفني'
                    : 'مناصفة 50/50'})
                </span>
              </div>
            )}
          </div>

          {error && <p className="text-xs text-rose-400 text-center font-bold">{error}</p>}

          {/* Save Action Buttons */}
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSave(false)}
              className="flex-2 py-3.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 active:scale-[0.98] text-slate-950 text-xs font-black shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4 stroke-[3]" />
              {isSubmitting ? 'جاري الحفظ...' : 'حفظ العمل الآن'}
            </button>

            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => handleSave(true)}
              title="حفظ العمل مع الاحتفاظ بنفس الجهاز ونوع الخدمة لإدخال سريع تالٍ"
              className="flex-1 py-3.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-750 active:scale-[0.98] border border-slate-700 text-slate-200 text-xs font-bold transition-all flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
              حفظ وتكرار
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

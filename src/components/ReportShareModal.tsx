import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { generateDailyReportData, renderTemplate, buildWhatsAppLink, DEFAULT_DAILY_TEMPLATE } from '../utils/reports';
import { formatArabicDate, formatHijriDate } from '../utils/date';
import {
  Send,
  Copy,
  Share2,
  Printer,
  X,
  CheckCircle2,
  MessageCircle,
} from 'lucide-react';

interface ReportShareModalProps {
  date: string;
  onClose: () => void;
}

export const ReportShareModal: React.FC<ReportShareModalProps> = ({ date, onClose }) => {
  const { shop, updateShop } = useApp();

  const [messageText, setMessageText] = useState('');
  const [copied, setCopied] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function load() {
      if (!shop) return;
      const data = await generateDailyReportData(shop, date);
      const template = shop.daily_template || DEFAULT_DAILY_TEMPLATE;
      const text = renderTemplate(template, data);
      setMessageText(text);
      setIsLoading(false);
    }
    load();
  }, [shop, date]);

  const handleCopy = async () => {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(messageText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = messageText;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 3000);
    } catch {
      // Fallback
    }
  };

  const handleOpenWhatsApp = () => {
    let targetPhone = (shop?.owner_whatsapp || '').replace(/\D/g, '');
    if (!targetPhone) {
      const entered = window.prompt('يرجى إدخال رقم واتساب المالك للمشاركة (مثال: 05XXXXXXXX):');
      if (!entered) return;
      let p = entered.replace(/\D/g, '');
      if (p.startsWith('05')) p = '966' + p.substring(1);
      else if (p.startsWith('5')) p = '966' + p;
      targetPhone = p;
      if (shop?.id) {
        updateShop({ owner_whatsapp: targetPhone }).catch(() => {});
      }
    }
    const url = buildWhatsAppLink(targetPhone, messageText);
    window.open(url, '_blank');
  };

  const handleWebShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `تقرير يومية ${date} — ${shop?.name}`,
          text: messageText,
        });
      } catch {
        // user cancelled share
      }
    } else {
      handleCopy();
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const charCount = messageText.length;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 select-none">
      <div className="bg-slate-900 border border-slate-700/80 rounded-t-3xl sm:rounded-3xl w-full max-w-md p-5 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto no-scrollbar">
        {/* Header */}
        <div className="flex items-center justify-between pb-2 border-b border-slate-800">
          <div>
            <h3 className="text-base font-black text-white flex items-center gap-1.5">
              <MessageCircle className="w-5 h-5 text-emerald-400" />
              معاينة وإرسال تقرير اليومية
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

        {/* Manual notice badge */}
        <div className="p-2.5 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-300 text-[11px] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>إرسال يدوي بنسبة 100%: يمكنك تعديل النص أدناه ثم إرساله بنقرة واحدة للمالك.</span>
        </div>

        {/* Editable Message Box */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>نص التقرير الجاهز للإرسال:</span>
            <span className={`font-mono text-[11px] ${charCount > 900 ? 'text-amber-400 font-bold' : ''}`}>
              {charCount} حرف (~900 كحد أقصى)
            </span>
          </div>
          <textarea
            rows={10}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            disabled={isLoading}
            className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs text-slate-100 font-sans leading-relaxed focus:outline-none focus:border-emerald-500 font-medium"
          />
        </div>

        {/* Action Buttons Grid */}
        <div className="space-y-2 pt-1">
          <button
            type="button"
            onClick={handleOpenWhatsApp}
            className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 active:scale-[0.98] text-slate-950 text-xs font-black shadow-lg shadow-emerald-500/25 transition-all flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            فتح وإرسال عبر واتساب {shop?.owner_whatsapp ? `(${shop.owner_whatsapp})` : ''}
          </button>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className={`py-2.5 px-2 rounded-xl border text-xs font-bold transition-all flex items-center justify-center gap-1.5 ${
                copied
                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                  : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
              }`}
            >
              {copied ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5 text-emerald-400" />}
              {copied ? 'تم النسخ!' : 'نسخ النص'}
            </button>

            <button
              type="button"
              onClick={handleWebShare}
              className="py-2.5 px-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold hover:bg-slate-700 active:scale-95 transition-all flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5 text-sky-400" />
              مشاركة
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="py-2.5 px-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold hover:bg-slate-700 active:scale-95 transition-all flex items-center justify-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5 text-purple-400" />
              طباعة / PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

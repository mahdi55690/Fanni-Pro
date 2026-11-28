import React, { useState } from 'react';
import { useSyncStatus } from '../hooks/useSyncStatus';
import { Cloud, CloudOff, RefreshCw, AlertCircle } from 'lucide-react';

interface SyncStatusBadgeProps {
  onOpenSettings?: () => void;
  className?: string;
}

export const SyncStatusBadge: React.FC<SyncStatusBadgeProps> = ({ onOpenSettings, className = '' }) => {
  const { status, pendingCount, failedCount, syncNow, isOnline } = useSyncStatus();
  const [isSpinning, setIsSpinning] = useState(false);

  const handleManualSync = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (status === 'unconfigured') {
      onOpenSettings?.();
      return;
    }
    setIsSpinning(true);
    try {
      await syncNow();
    } finally {
      setTimeout(() => setIsSpinning(false), 600);
    }
  };

  if (status === 'unconfigured') {
    return (
      <button
        type="button"
        onClick={onOpenSettings}
        title="انقر لربط المزامنة السحابية في الإعدادات"
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-750 border border-slate-700/80 text-[11px] text-slate-400 transition-colors ${className}`}
      >
        <CloudOff className="w-3.5 h-3.5 text-slate-500" />
        <span>تخزين محلي فقط</span>
      </button>
    );
  }

  if (!isOnline || status === 'offline') {
    return (
      <div
        title={pendingCount > 0 ? `${pendingCount} عمليات بانتظار الاتصال بالإنترنت` : 'أنت غير متصل بالإنترنت'}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-400 ${className}`}
      >
        <CloudOff className="w-3.5 h-3.5 text-amber-400" />
        <span>أوفلاين {pendingCount > 0 && `(${pendingCount})`}</span>
      </div>
    );
  }

  if (status === 'syncing' || isSpinning) {
    return (
      <div
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/30 text-[11px] text-blue-400 ${className}`}
      >
        <RefreshCw className="w-3.5 h-3.5 animate-spin text-blue-400" />
        <span>جاري المزامنة...</span>
      </div>
    );
  }

  if (status === 'error' || failedCount > 0) {
    return (
      <button
        type="button"
        onClick={handleManualSync}
        title="انقر لإعادة محاولة المزامنة"
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[11px] text-rose-400 hover:bg-rose-500/20 transition-colors ${className}`}
      >
        <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
        <span>تعثرت المزامنة (إعادة)</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleManualSync}
      title="المزامنة النشطة تعمل تلقائياً (انقر للمزامنة الفورية الآن)"
      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-[11px] text-emerald-400 transition-colors ${className}`}
    >
      {pendingCount > 0 ? (
        <>
          <Cloud className="w-3.5 h-3.5 text-amber-400" />
          <span className="text-amber-400 font-bold">{pendingCount} بالانتظار</span>
        </>
      ) : (
        <>
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
          <span>مزامنة نشطة</span>
        </>
      )}
    </button>
  );
};

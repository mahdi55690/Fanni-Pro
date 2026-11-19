import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { OnboardingWizard } from './components/OnboardingWizard';
import { NavigationShell } from './components/NavigationShell';
import { Wrench } from 'lucide-react';

const MainApp: React.FC = () => {
  const { isOnboarded, isLoading } = useApp();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-900 flex flex-col items-center justify-center p-4 text-slate-100">
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500 flex items-center justify-center animate-pulse mb-3">
          <Wrench className="w-6 h-6 text-emerald-400" />
        </div>
        <p className="text-sm font-bold text-slate-300">جاري تحميل فني برو...</p>
      </div>
    );
  }

  if (!isOnboarded) {
    return <OnboardingWizard />;
  }

  return <NavigationShell />;
};

export default function App() {
  return (
    <AppProvider>
      <MainApp />
    </AppProvider>
  );
}

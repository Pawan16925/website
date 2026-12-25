import React from 'react';
import { useGym } from '../../context/GymContext';
import { triggerSoftHaptic } from '../../utils/haptics';
import { Home, Users, Layers, CreditCard, MoreHorizontal } from 'lucide-react';

export const BottomNav: React.FC = () => {
  const { activeTab, setActiveTab, metrics } = useGym();

  const handleTabClick = (tabId: typeof activeTab) => {
    if (tabId !== activeTab) {
      triggerSoftHaptic();
      setActiveTab(tabId);
    }
  };

  const navItems = [
    {
      id: 'home' as const,
      label: 'Home',
      icon: Home,
      badge: metrics.expiringSoonMembers > 0 ? metrics.expiringSoonMembers : undefined,
      badgeColor: 'bg-amber-500'
    },
    {
      id: 'members' as const,
      label: 'Members',
      icon: Users,
      badge: undefined
    },
    {
      id: 'plans' as const,
      label: 'Plans',
      icon: Layers,
      badge: undefined
    },
    {
      id: 'payments' as const,
      label: 'Payments',
      icon: CreditCard,
      badge: metrics.paymentDueMembers > 0 ? metrics.paymentDueMembers : undefined,
      badgeColor: 'bg-rose-500'
    },
    {
      id: 'more' as const,
      label: 'More',
      icon: MoreHorizontal,
      badge: undefined
    }
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-lg select-none">
      <div className="max-w-md mx-auto flex items-center justify-around px-2 pt-1 pb-[max(0.375rem,env(safe-area-inset-bottom))]">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;

          return (
            <button
              key={item.id}
              onClick={() => handleTabClick(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center flex-1 py-1.5 px-1 rounded-xl transition-all duration-150 min-h-[48px] cursor-pointer ${
                isActive
                  ? 'text-brand-600 font-extrabold'
                  : 'text-slate-400 hover:text-slate-600 font-medium'
              }`}
            >
              <div className="relative">
                <Icon className={`w-5 h-5 transition-transform ${isActive ? 'stroke-[2.5px] scale-110' : 'stroke-2'}`} />
                {item.badge !== undefined && (
                  <span
                    className={`absolute -top-1 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-bold text-white flex items-center justify-center ${item.badgeColor || 'bg-brand-500'} shadow-sm`}
                  >
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="text-[11px] mt-1 tracking-tight">{item.label}</span>
              {isActive && (
                <span className="w-1.5 h-1.5 rounded-full bg-brand-600 mt-0.5" />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};

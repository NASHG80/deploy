import { NavLink } from 'react-router-dom';
import { Users, Map, Zap, Swords, LayoutDashboard } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function BottomNavbar() {
  const { t } = useTranslation();

  const NAV = [
    { to: '/community', icon: Users,           key: 'nav.community' },
    { to: '/map',       icon: Map,             key: 'nav.map'       },
    { to: '/live',      icon: Zap,             key: 'nav.live'      },
    { to: '/modes',     icon: Swords,          key: 'nav.modes'     },
    { to: '/dashboard', icon: LayoutDashboard, key: 'nav.dashboard' },
  ];

  return (
    <nav className="fixed bottom-0 left-0 right-0 h-[72px] bg-[#0a0a0a]/95 backdrop-blur-lg border-t border-white/5 flex items-center z-50">
      {NAV.map(({ to, icon: Icon, key }) => ( // eslint-disable-line no-unused-vars
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            `flex-1 flex flex-col items-center justify-center gap-[5px] py-2 no-underline transition-colors duration-200 ${
              isActive ? 'text-[#EB0003]' : 'text-[#78716c]'
            }`
          }
        >
          <Icon size={20} strokeWidth={2} />
          <span className="text-[8px] font-bold uppercase tracking-widest leading-none">{t(key)}</span>
        </NavLink>
      ))}
    </nav>
  );
}

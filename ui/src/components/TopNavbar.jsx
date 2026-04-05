import { useNavigate } from 'react-router-dom';
import { useEffect, useState } from 'react';
import fitnetLogo from '../assets/fitnet_logo.png';
import { getGlobalPoints, subscribePoints } from '../services/pointsStore';
import AccessibilityDropdown from './AccessibilityDropdown';
import useSettingsStore from '../store/settingsStore';
import { getUnreadCount, connectNotifications } from '../services/notificationApi';

/* ─── Animated Running Character ─── */
function RunningCharacter() {
  return (
    <svg width="32" height="32" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg" style={{ overflow: 'visible' }}>
      <style>{`
        @keyframes bodyBob { 0%,100% { transform: translateY(0px); } 50% { transform: translateY(-2px); } }
        @keyframes armFwd { 0%,100% { transform: rotate(-30deg); } 50% { transform: rotate(30deg); } }
        @keyframes armBwd { 0%,100% { transform: rotate(30deg); } 50% { transform: rotate(-30deg); } }
        @keyframes legFwd { 0%,100% { transform: rotate(-35deg); } 50% { transform: rotate(35deg); } }
        @keyframes legBwd { 0%,100% { transform: rotate(35deg); } 50% { transform: rotate(-35deg); } }
        .runner-body   { animation: bodyBob 0.5s ease-in-out infinite; }
        .arm-left      { transform-origin: 28px 26px; animation: armFwd 0.5s ease-in-out infinite; }
        .arm-right     { transform-origin: 36px 26px; animation: armBwd 0.5s ease-in-out infinite; }
        .leg-left      { transform-origin: 30px 40px; animation: legFwd 0.5s ease-in-out infinite; }
        .leg-right     { transform-origin: 34px 40px; animation: legBwd 0.5s ease-in-out infinite; }
      `}</style>
      <g className="runner-body">
        <circle cx="32" cy="14" r="7" fill="#EB0003" />
        <circle cx="30" cy="13" r="1" fill="white" />
        <circle cx="34" cy="13" r="1" fill="white" />
        <path d="M30 16 Q32 18 34 16" stroke="white" strokeWidth="1" strokeLinecap="round" fill="none"/>
        <rect x="26" y="22" width="12" height="14" rx="4" fill="#EB0003"/>
        <line className="arm-left" x1="28" y1="26" x2="20" y2="34" stroke="#EB0003" strokeWidth="3.5" strokeLinecap="round"/>
        <line className="arm-right" x1="36" y1="26" x2="44" y2="34" stroke="#EB0003" strokeWidth="3.5" strokeLinecap="round"/>
        <line className="leg-left" x1="30" y1="36" x2="24" y2="50" stroke="#EB0003" strokeWidth="3.5" strokeLinecap="round"/>
        <line className="leg-right" x1="34" y1="36" x2="40" y2="50" stroke="#EB0003" strokeWidth="3.5" strokeLinecap="round"/>
      </g>
    </svg>
  );
}

/* ─── Bell with dot ─── */
function BellIcon({ unreadCount }) {
  return (
    <div className="relative">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
        <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
      </svg>
      {unreadCount > 0 && (
        <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] rounded-full bg-[#EB0003] border border-black flex items-center justify-center px-1">
          <span className="text-[10px] font-black text-white">{unreadCount > 9 ? '9+' : unreadCount}</span>
        </span>
      )}
    </div>
  );
}

/* ─── TopNavbar ─── */
export default function TopNavbar() {
  const navigate = useNavigate();
  const [pts, setPts] = useState(getGlobalPoints());
  const { colorBlindMode } = useSettingsStore();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    // 1. Subscribe to points
    const unsubPoints = subscribePoints(setPts);
    
    // 2. Fetch initial unread count
    const fetchUnread = async () => {
      try {
        const res = await getUnreadCount();
        setUnread(res.count);
      } catch (err) { console.error(err); }
    };
    fetchUnread();

    // 3. Connect WebSocket for Real-time alerts
    const socket = connectNotifications((msg) => {
      // Logic for real-time alert (e.g. snackbar or sound)
      setUnread(prev => prev + 1);
      console.log("Real-time alert:", msg);
    });

    return () => {
      unsubPoints();
      socket?.close();
    };
  }, []);

  // Sync color-blind mode to body attribute (used by CSS + Mapbox layers)
  useEffect(() => {
    document.body.setAttribute('data-colorblind', colorBlindMode ? 'true' : 'false');
  }, [colorBlindMode]);

  return (
    <header className="flex items-center justify-between px-5 py-2.5 bg-black/95 border-b border-white/[0.06] sticky top-0 z-50 backdrop-blur-md">
      {/* Left — FitNet logo */}
      <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => navigate('/')}>
        <img src={fitnetLogo} alt="FitNet" className="w-8 h-8 rounded-lg object-cover" />
        <span className="text-[20px] font-black uppercase tracking-tight leading-none text-[#EB0003] italic">FitNet</span>
      </div>

      {/* Right — Points + Bell + Profile */}
      <div className="flex items-center gap-3">
        <div 
          onClick={() => navigate('/redeem')}
          className="flex items-center gap-1.5 bg-[#EB0003]/10 border border-[#EB0003]/25 px-3 py-1.5 rounded-full cursor-pointer hover:bg-[#EB0003]/20 transition-all"
        >
          <span className="text-[13px] font-black text-[#EB0003] italic tracking-tight leading-none">{pts.toLocaleString('en-IN')}</span>
          <span className="text-[8px] font-black text-white/60 uppercase tracking-widest">PTS</span>
        </div>

        <button
          onClick={() => navigate('/notifications')}
          className="text-[#a8a29e] hover:text-[#EB0003] transition-colors duration-200 bg-transparent p-1 relative"
          aria-label="Notifications"
        >
          <BellIcon unreadCount={unread} />
        </button>

        {/* Accessibility controls */}
        <AccessibilityDropdown />

        <button
          onClick={() => navigate('/profile')}
          className="w-10 h-10 rounded-full border-2 border-[#EB0003]/50 bg-[#1a1a1a] flex items-center justify-center hover:border-[#EB0003] transition-colors overflow-hidden flex-shrink-0"
          aria-label="Profile"
        >
          <RunningCharacter />
        </button>
      </div>
    </header>
  );
}



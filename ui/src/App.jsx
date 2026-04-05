import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Auth from './pages/common/Auth';
import Dashboard from './pages/user/Dashboard';
import LiveRun from './pages/user/LiveRun';
import MapScreen from './pages/user/MapScreen';
import Modes from './pages/user/Modes';
import Profile from './pages/user/Profile';
import Community from './pages/user/Community';
import History from './pages/user/History';
import BottomNavbar from './components/BottomNavbar';
import TopNavbar from './components/TopNavbar';
import RedeemMe from './pages/user/RedeemMe';
import Notifications from './pages/user/Notifications';

const PAGE_TITLES = {
  '/dashboard': { title: 'Hey Jeet 👋', subtitle: 'Ready to conquer today?' },
  '/modes': { title: 'Modes', subtitle: 'Group or Global warfare' },
  '/community': { title: 'Community', subtitle: "What's happening near you" },
  '/profile': { title: 'My Profile', subtitle: 'Stats & Rank' },
  '/redeem': { title: 'Rewards', subtitle: 'Redeem your Loyalty Points' },
  '/history': { title: 'History', subtitle: 'Past runs and conquests' },
  '/notifications': { title: 'Alerts', subtitle: 'Track activity & streaks' },
};

function AppLayout({ children, path }) {
  const meta = PAGE_TITLES[path] ?? {};
  const showTopNav = !!meta.title;

  return (
    <div className="flex flex-col min-h-screen bg-black">
      {showTopNav && <TopNavbar title={meta.title} subtitle={meta.subtitle} />}
      <div className="flex-1 overflow-y-auto pb-[72px]">
        {children}
      </div>
      <BottomNavbar />
    </div>
  );
}

// Full-screen layout for map-based pages — NO overflow-y-auto wrapper
function FullScreenLayout({ children }) {
  return (
    <div className="relative w-screen h-screen bg-black overflow-hidden">
      {children}
      {/* BottomNavbar floats above the map */}
      <div className="absolute bottom-0 left-0 right-0 z-50">
        <BottomNavbar />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Auth />} />
        <Route path="/dashboard" element={<AppLayout path="/dashboard"><Dashboard /></AppLayout>} />
        <Route path="/live" element={<AppLayout path="/live"><LiveRun /></AppLayout>} />
        <Route path="/map" element={<AppLayout path="/map"><MapScreen /></AppLayout>} />
        <Route path="/modes" element={<AppLayout path="/modes"><Modes /></AppLayout>} />
        <Route path="/profile" element={<AppLayout path="/profile"><Profile /></AppLayout>} />
        <Route path="/redeem" element={<AppLayout path="/redeem"><RedeemMe /></AppLayout>} />
        <Route path="/community" element={<AppLayout path="/community"><Community /></AppLayout>} />
        <Route path="/history" element={<AppLayout path="/history"><History /></AppLayout>} />
        <Route path="/notifications" element={<AppLayout path="/notifications"><Notifications /></AppLayout>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

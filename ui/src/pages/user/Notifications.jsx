import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Flame, Swords, Trophy, Check, X, ShieldAlert, ArrowLeft, RefreshCw, Trash2 } from 'lucide-react';
import { getNotifications, markAsRead, markAllAsRead } from '../../services/notificationApi';


const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

function FadeIn({ children, delay = 0 }) {
  return (
    <div style={{ 
      animation: `fadeIn 0.5s ease-out ${delay}ms both` 
    }}>
      {children}
    </div>
  );
}

export default function Notifications() {
  const navigate = useNavigate();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [recovering, setRecovering] = useState(null);

  const fetchNotifs = async () => {
    try {
      const data = await getNotifications();
      setNotifications(data);
    } catch (err) {
      console.error('Failed to fetch notifications', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifs();
  }, []);

  const handleMarkAllRead = async () => {
    await markAllAsRead();
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
  };

  const handleMarkRead = async (id) => {
    await markAsRead(id);
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
  };

  const handleRecover = async (id) => {
    setRecovering(id);
    try {
      const token = localStorage.getItem('auth_token');
      const res = await fetch(`${API_URL}/notifications/recover-streak`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` }
      });
      if (!res.ok) {
        const errorData = await res.json();
        throw new Error(errorData.detail || 'Insufficient points');
      }
      // Update the notification so it doesn't show recovery option again
      setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true, type: 'streak_recovered' } : n));
      alert('Streak Recovered! ⚡ (200 pts deducted)');
    } catch (err) {
      alert('Failed: ' + err.message);
    } finally {
      setRecovering(null);
    }
  };

  const filtered = notifications.filter(n => {
    if (filter === 'all') return true;
    if (filter === 'unread') return !n.read;
    return n.type === filter;
  });

  const getIcon = (type) => {
    switch (type) {
      case 'streak': return <Flame className="text-orange-500" />;
      case 'territory': return <ShieldAlert className="text-blue-500" />;
      case 'challenge': return <Trophy className="text-yellow-500" />;
      default: return <Bell className="text-gray-400" />;
    }
  };

  return (
    <div className="bg-[#050505] min-h-screen text-white pb-24">
      {/* ── Header ── */}
      <div className="bg-black/80 backdrop-blur-xl sticky top-0 z-30 border-b border-white/5 px-5 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate(-1)} className="p-2 hover:bg-white/5 rounded-full transition-colors">
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-xl font-black italic tracking-wide uppercase">Notifications</h1>
        </div>
        <button 
          onClick={handleMarkAllRead}
          className="text-[10px] font-bold text-[#EB0003] uppercase tracking-widest px-3 py-1.5 rounded-lg border border-[#EB0003]/20 hover:bg-[#EB0003]/10 transition-colors"
        >
          Mark all read
        </button>
      </div>

      {/* ── Filter Tabs ── */}
      <div className="flex gap-2 overflow-x-auto px-5 py-4 [&::-webkit-scrollbar]:hidden">
        {['all', 'unread', 'streak', 'territory', 'challenge'].map(t => (
          <button
            key={t}
            onClick={() => setFilter(t)}
            className={`px-4 py-2 rounded-full text-[11px] font-black uppercase tracking-widest whitespace-nowrap transition-all border ${
              filter === t 
                ? 'bg-[#EB0003] border-[#EB0003] text-white' 
                : 'bg-white/5 border-white/10 text-white/40 hover:border-white/20'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* ── List ── */}
      <div className="flex flex-col px-5 gap-3">
        {loading ? (
          <div className="py-20 flex flex-col items-center gap-4">
             <div className="w-10 h-10 border-4 border-[#EB0003] border-t-transparent rounded-full animate-spin" />
             <span className="text-[10px] font-bold text-white/50 uppercase tracking-widest">Scanning network...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-20 flex flex-col items-center gap-4 opacity-40">
             <Bell size={48} className="stroke-[1px]" />
             <span className="text-[11px] font-black uppercase tracking-widest">Digital silence</span>
          </div>
        ) : filtered.map((notif, i) => (
          <FadeIn key={notif.id} delay={i * 50}>
            <div className={`group relative p-4 rounded-2xl border transition-all duration-300 ${
              notif.read 
                ? 'bg-white/[0.02] border-white/5 opacity-60' 
                : 'bg-white/[0.05] border-[#EB0003]/30 shadow-[0_0_15px_rgba(235,0,3,0.1)]'
            }`}>
              
              <div className="flex items-start gap-4">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center border ${
                   notif.read ? 'bg-white/5 border-white/10' : 'bg-[#EB0003]/10 border-[#EB0003]/20'
                }`}>
                  {getIcon(notif.type)}
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex justify-between items-start mb-1">
                    <h3 className="text-[13px] font-black text-white leading-tight uppercase tracking-wide truncate pr-4">
                      {notif.title}
                    </h3>
                    {!notif.read && (
                      <button 
                        onClick={() => handleMarkRead(notif.id)}
                        className="p-1 text-white/20 hover:text-white transition-colors"
                      >
                        <Check size={14} />
                      </button>
                    )}
                  </div>
                  <p className="text-[12px] text-white/60 leading-snug mb-3">
                    {notif.message}
                  </p>

                  <div className="flex items-center justify-between">
                     <span className="text-[9px] font-bold text-white/20 uppercase tracking-widest">
                       {new Date(notif.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {notif.type}
                     </span>
                     
                     {/* Dynamic Actions Based on Type */}
                     {notif.type === 'streak' && !notif.read && (
                       <button 
                         disabled={recovering === notif.id}
                         onClick={() => handleRecover(notif.id)}
                         className="flex items-center gap-2 bg-[#EB0003] text-white text-[9px] font-black uppercase px-3 py-1.5 rounded-lg hover:shadow-[0_0_10px_rgba(235,0,3,0.4)] transition-all"
                       >
                         {recovering === notif.id ? <RefreshCw size={10} className="animate-spin" /> : <RefreshCw size={10} />}
                         Recover Streak (200 pts)
                       </button>
                     )}
                     
                     {notif.type === 'challenge' && (
                       <button 
                         onClick={() => navigate('/challenges')}
                         className="text-[#EB0003] text-[9px] font-black uppercase tracking-widest hover:underline"
                       >
                         View Challenge →
                       </button>
                     )}
                  </div>
                </div>
              </div>

              {!notif.read && (
                <div className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#EB0003]" />
              )}
            </div>
          </FadeIn>
        ))}
      </div>

      <style>{`
        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}

import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const historyData = [
  { id: 1, title: 'Sector 7 Sweep', date: 'Yesterday', dist: '5.2 KM', time: '42:10', speed: '7.4 km/h', territory: '+0.8 KM²', performance: 'Top 10% Pace', img: 'https://images.unsplash.com/photo-1571019613454-1cb2f99b2d8b?auto=format&fit=crop&q=80&w=600' },
  { id: 2, title: 'Harbor Push',    date: '2 Days Ago', dist: '12.1 KM', time: '1:15:20', speed: '9.6 km/h', territory: '+2.4 KM²', performance: 'Personal Best', img: 'https://images.unsplash.com/photo-1542282088-fe8426682b8f?auto=format&fit=crop&q=80&w=600' },
  { id: 3, title: 'Neon Sprint',    date: '4 Days Ago', dist: '8.4 KM', time: '55:30', speed: '9.0 km/h', territory: 'Defended', performance: 'Solid Effort', img: 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&q=80&w=600' },
  { id: 4, title: 'Midnight Run',   date: 'Oct 12',     dist: '6.5 KM', time: '48:15', speed: '8.1 km/h', territory: '+1.1 KM²', performance: 'Consistent', img: 'https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?auto=format&fit=crop&q=80&w=600' },
  { id: 5, title: 'Dawn Patrol',    date: 'Oct 09',     dist: '10.2 KM', time: '1:02:40', speed: '9.8 km/h', territory: '+1.9 KM²', performance: 'Speed Demon', img: 'https://images.unsplash.com/photo-1502224562085-639556652f33?auto=format&fit=crop&q=80&w=600' },
];

export default function History() {
  const navigate = useNavigate();

  return (
    <div className="bg-[#050505] min-h-screen text-white font-sans selection:bg-[#EB0003] selection:text-white px-5 lg:px-8 py-6 pb-32">
       {/* Top Header */}
       <div className="flex items-center gap-4 mb-8">
          <button onClick={() => navigate('/dashboard')} className="w-10 h-10 rounded-full bg-[#1a1a1a] border border-white/10 flex items-center justify-center text-[#a8a29e] hover:text-white hover:border-[#EB0003] transition-all group">
             <ArrowLeft size={18} className="group-hover:-translate-x-0.5 transition-transform" />
          </button>
          <div>
            <h1 className="text-[24px] md:text-[28px] font-black italic tracking-tight uppercase leading-none">Past Runs</h1>
            <p className="text-[11px] font-bold text-[#78716c] tracking-widest uppercase mt-1">Full History</p>
          </div>
       </div>

       <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-[1200px] mx-auto">
          {historyData.map(item => (
            <div key={item.id} className="w-full bg-gradient-to-b from-[#1a1a1a] to-[#0a0a0a] rounded-[24px] overflow-hidden border border-white/[0.04] hover:border-white/[0.1] hover:shadow-2xl hover:-translate-y-1.5 transition-all duration-300 group">
              <div className="relative h-[160px] overflow-hidden p-2">
                <div className="w-full h-full rounded-2xl overflow-hidden border-2 border-[#EB0003]/30 group-hover:border-[#EB0003]/60 transition-colors relative bg-gradient-to-br from-[#1a0505] to-[#0a0000] flex flex-col items-center justify-center">
                  <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(235,0,3,0.15)_0%,transparent_70%)] group-hover:bg-[radial-gradient(circle_at_center,rgba(235,0,3,0.25)_0%,transparent_70%)] transition-colors" />
                  
                  <span className="text-[10px] font-black text-[#EB0003] uppercase tracking-[3px] mb-1 z-10">Occupied Area</span>
                  <span className="text-[32px] md:text-[36px] font-black text-white z-10 drop-shadow-[0_0_20px_rgba(235,0,3,0.5)] leading-none group-hover:scale-110 transition-transform duration-500">{item.territory}</span>
                  
                  <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/20 to-transparent pointer-events-none" />
                  <div className="absolute bottom-2.5 left-3 right-3 flex justify-between items-end z-10">
                    <span className="text-[16px] md:text-[18px] font-black text-white truncate drop-shadow-md">{item.title}</span>
                    <span className="text-[10px] md:text-[11px] font-bold text-[#d6d3d1] whitespace-nowrap bg-black/60 px-2.5 py-1 rounded-md backdrop-blur-sm border border-white/10">{item.date}</span>
                  </div>
                </div>
              </div>
              <div className="px-4 pb-4 pt-2 flex flex-col gap-3">
                <div className="grid grid-cols-3 gap-2">
                  {[{ label: 'Dist', value: item.dist }, { label: 'Time', value: item.time }, { label: 'Speed', value: item.speed }].map((s) => (
                    <div key={s.label} className="bg-white/[0.02] rounded-xl p-2.5 text-center border border-white/[0.02] group-hover:bg-white/[0.04] transition-colors">
                      <div className="text-[9px] font-black text-[#78716c] uppercase tracking-wider">{s.label}</div>
                      <div className="text-[12px] md:text-[14px] font-black mt-0.5 text-white">{s.value}</div>
                    </div>
                  ))}
                </div>
                <div className="bg-[#111] rounded-xl px-4 py-3 border border-white/[0.04] flex flex-col gap-1.5">
                  <div className="flex justify-between items-center">
                     <span className="text-[10px] font-black text-[#78716c] uppercase tracking-wider">Status</span>
                     <span className={`text-[11px] font-black ${item.territory.includes('+') ? 'text-[#EB0003]' : 'text-[#3b82f6]'}`}>
                       {item.territory.includes('+') ? 'Captured' : 'Defended'}
                     </span>
                  </div>
                  <div className="flex justify-between items-center">
                     <span className="text-[10px] font-black text-[#78716c] uppercase tracking-wider">Performance</span>
                     <span className="text-[11px] font-black text-[#10b981]">{item.performance}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
       </div>
    </div>
  );
}

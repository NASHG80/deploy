import { useState, useRef, useEffect } from 'react';
import { Flame, ArrowLeft, Tag, ShieldCheck, Ticket } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getGlobalPoints, setGlobalPoints, subscribePoints } from '../../services/pointsStore';

function FadeIn({ children, delay = 0 }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.opacity = '0';
    el.style.transform = 'translateY(12px)';
    el.style.transition = `opacity 0.4s ease ${delay}ms, transform 0.4s ease ${delay}ms`;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.opacity = '1'; el.style.transform = 'translateY(0)';
    }));
  }, [delay]);
  return <div ref={ref}>{children}</div>;
}

const REWARDS = [
  {
    id: 1,
    title: 'Time Travel Power-Up',
    desc: 'Turn back the clock to maintain a broken streak. Legendary drop.',
    price: 3500,
    image: '/rewards/time_travel.png',
    tag: 'Power-Up'
  },
  {
    id: 2,
    title: 'Guardian Shield',
    desc: 'Protect your captured land from rival users for a set time limit.',
    price: 2000,
    image: '/rewards/shield.png',
    tag: 'Power-Up'
  },
  {
    id: 3,
    title: '10-Pointers Protein',
    desc: 'Premium post-workout recovery formula. Shipped to your base.',
    price: 8000,
    image: '/rewards/protein.png',
    tag: 'Physical'
  },
  {
    id: 4,
    title: 'Stealth Gym Shorts',
    desc: 'High-performance athletic workout shorts with geometric red accents.',
    price: 5500,
    image: '/rewards/shorts.png',
    tag: 'Merch'
  },
  {
    id: 5,
    title: 'Armory Gym T-Shirt',
    desc: 'Dark breathable fabric with the signature glowing red insignia.',
    price: 4500,
    image: '/rewards/tshirt.png',
    tag: 'Merch'
  }
];

export default function RedeemMe() {
  const navigate = useNavigate();
  const [promoCode, setPromoCode] = useState('');
  // Read from the shared global store — same source as TopNavbar's points pill
  const [loyaltyPoints, setLoyaltyPoints] = useState(getGlobalPoints());
  const [redeemingId, setRedeemingId] = useState(null);

  useEffect(() => subscribePoints(setLoyaltyPoints), []);

  const handleManualRedeem = (e) => {
    e.preventDefault();
    if (!promoCode.trim()) return;
    alert(`Testing promo code: ${promoCode}`);
    setPromoCode('');
  };

  const handleRedeem = async (reward) => {
    if (loyaltyPoints < reward.price) return;
    setRedeemingId(reward.id);
    try {
      // Deduct from the global store (TopNavbar points pill updates instantly too)
      setGlobalPoints(loyaltyPoints - reward.price);

      if (reward.tag === 'Power-Up') {
        alert(`Successfully acquired ${reward.title}! It has been added to your profile inventory.`);
      } else {
        alert(`Successfully claimed ${reward.title}! It will be delivered to your address on file.`);
      }
    } catch (err) {
      alert(err.message || 'Failed to redeem reward.');
    } finally {
      setRedeemingId(null);
    }
  };

  return (
    <div className="bg-[#0a0a0a] min-h-screen pb-[120px]">
      
      {/* ── HEADER ── */}
      <div className="sticky top-0 z-50 bg-[#0a0a0a]/90 backdrop-blur-md border-b border-white/5 pt-5 pb-4 px-5">
        <div className="flex items-center justify-between mb-2 mt-2">
          <button onClick={() => navigate(-1)} className="w-8 h-8 rounded-full bg-[#111] flex items-center justify-center text-[#a8a29e] hover:text-white transition-colors border border-white/5">
            <ArrowLeft size={16} />
          </button>
          <div className="text-[12px] font-black text-white uppercase tracking-widest leading-none mt-1">Armory</div>
          <div className="w-8" /> {/* Balance spacer */}
        </div>
        
        <div className="bg-gradient-to-r from-[#111] to-[#1a1a1a] rounded-[20px] p-4 mt-4 border border-[#EB0003]/20 flex items-center justify-between shadow-[0_4px_24px_rgba(235,0,3,0.08)]">
          <div>
            <div className="text-[10px] font-bold text-[#78716c] uppercase tracking-[2px] mb-0.5">Available Balance</div>
            <div className={`text-[28px] font-black text-white italic tracking-tight leading-none ${loyaltyPoints === 0 ? 'animate-pulse text-white/50' : ''}`}>
              {loyaltyPoints === 0 ? '...' : loyaltyPoints.toLocaleString()} <span className="text-[11px] font-bold text-[#EB0003] not-italic ml-1">COINS</span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-full bg-[#EB0003]/10 border border-[#EB0003]/30 flex items-center justify-center shadow-[inset_0_0_12px_rgba(235,0,3,0.4)]">
            <Flame size={20} className="text-[#EB0003] animate-[pulse_2s_ease-in-out_infinite]" />
          </div>
        </div>
      </div>

      {/* ── STORE CATALOG ── */}
      <div className="px-5 pt-6 flex flex-col gap-5 relative">
        {/* Glow backdrop behind cards */}
        <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[250px] h-[300px] bg-[#EB0003]/10 blur-[100px] rounded-full pointer-events-none" />

        <div className="flex items-center gap-2 mb-1 px-1">
          <ShieldCheck size={14} className="text-[#EB0003]" />
          <h2 className="text-[13px] font-black text-white uppercase italic tracking-wide">Featured Drops</h2>
        </div>

        {REWARDS.map((reward, i) => {
          const canAfford = loyaltyPoints >= reward.price;
          return (
            <FadeIn key={reward.id} delay={i * 100}>
              <div className="bg-[#111] rounded-[24px] border border-white/5 overflow-hidden flex flex-col group relative">
                
                {/* Image hero */}
                <div className="h-[140px] w-full relative">
                  {/* Keep opacity drop for unaffordable, but remove grayscale to retain the premium look */}
                  <img src={reward.image} alt={reward.title} className={`w-full h-full object-cover transition-transform duration-700 group-hover:scale-[1.05] ${!canAfford ? 'opacity-70' : ''}`} />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#111] via-[#111]/40 to-transparent" />
                  
                  {/* Tag */}
                  <div className="absolute top-3 left-3 bg-black/60 backdrop-blur-md px-2.5 py-1 rounded-md border border-white/10 flex items-center gap-1.5">
                    <Tag size={10} className="text-[#a8a29e]" />
                    <span className="text-[9px] font-bold text-white uppercase tracking-wider">{reward.tag}</span>
                  </div>

                  {/* Price Badge (Gold/Red style) */}
                  <div className={`absolute bottom-3 right-3 px-3 py-1.5 rounded-xl border flex items-center gap-1.5 backdrop-blur-md shadow-lg ${canAfford ? 'bg-[#EB0003]/90 border-[#ff4b4b]' : 'bg-black/60 border-white/10'}`}>
                    <Flame size={12} className={canAfford ? 'text-white' : 'text-[#78716c]'} />
                    <span className={`text-[12px] font-black tracking-widest ${canAfford ? 'text-white' : 'text-[#a8a29e]'}`}>{reward.price}</span>
                  </div>
                </div>

                {/* Info block */}
                <div className="p-4 pt-1">
                  <h3 className="text-[15px] font-black text-white leading-tight mb-1">{reward.title}</h3>
                  <p className="text-[11px] text-[#78716c] leading-[1.4] mb-4">{reward.desc}</p>
                  
                  <button 
                    onClick={() => handleRedeem(reward)}
                    disabled={!canAfford || redeemingId === reward.id}
                    className={`w-full py-3 rounded-xl text-[11px] font-black uppercase tracking-[2px] transition-all duration-200 border-none ${
                       canAfford && redeemingId !== reward.id
                        ? 'bg-[#EB0003] text-white hover:bg-[#ff1a1a] shadow-[0_4px_16px_rgba(235,0,3,0.3)] cursor-pointer' 
                        : 'bg-[#1a1a1a] text-[#57534e] cursor-not-allowed'
                    }`}
                  >
                    {redeemingId === reward.id ? 'Processing...' : (canAfford ? 'Claim Reward' : 'Insufficient Coins')}
                  </button>
                </div>
              </div>
            </FadeIn>
          );
        })}
      </div>

      {/* ── MANUAL REDEMPTION ── */}
      <div className="px-5 mt-10">
        <div className="bg-gradient-to-tr from-[#111] to-[#1a1a1a] rounded-[24px] p-5 border border-white/5 relative overflow-hidden">
          <div className="absolute -right-4 -top-8 w-24 h-24 bg-[#EB0003]/10 rounded-full blur-xl" />
          
          <div className="flex items-center gap-2 mb-3 relative z-10">
            <Ticket size={16} className="text-[#a8a29e]" />
            <span className="text-[12px] font-black text-white uppercase italic tracking-wide">Have a Promo Code?</span>
          </div>
          
          <form onSubmit={handleManualRedeem} className="flex gap-2 relative z-10">
            <div className="flex-1 bg-black/40 border border-white/10 rounded-full px-4 overflow-hidden focus-within:border-[#EB0003]/50 transition-colors">
              <input 
                type="text" 
                placeholder="ENTER CODE" 
                value={promoCode}
                onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                className="w-full h-full bg-transparent border-none outline-none text-[12px] font-bold text-white uppercase tracking-widest placeholder:text-[#44403c] py-3.5"
              />
            </div>
            <button 
              type="submit"
              disabled={!promoCode.trim()}
              className="bg-white text-black px-5 rounded-full text-[11px] font-black uppercase tracking-[1.5px] disabled:opacity-50 disabled:cursor-not-allowed transition-opacity border-none cursor-pointer hover:bg-[#f5f5f5]"
            >
              Apply
            </button>
          </form>
        </div>
      </div>

    </div>
  );
}

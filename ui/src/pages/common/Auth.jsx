import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { login, signup, saveToken, saveUser } from '../../services/authApi';
import { useTranslation } from 'react-i18next';
import SplashScreen from '../../components/SplashScreen';

function FadeIn({ children, delay = 0 }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.opacity = '0';
    el.style.transform = 'translateY(16px)';
    el.style.transition = `opacity 0.5s ease ${delay}ms, transform 0.5s ease ${delay}ms`;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        el.style.opacity = '1';
        el.style.transform = 'translateY(0)';
      })
    );
  }, [delay]);
  return <div ref={ref}>{children}</div>;
}

function InputField({ label, placeholder, type = 'text', id, value, onChange }) {
  const [focused, setFocused] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[10px] font-bold text-[#a8a29e] uppercase tracking-[3px] ml-1">
        {label}
      </label>
      <div className={`rounded-full border bg-[#0f0f0f] overflow-hidden transition-colors duration-200 ${focused ? 'border-[#EB0003]' : 'border-white/[0.08]'}`}>
        <input
          id={id}
          type={type}
          placeholder={placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          autoCapitalize="none"
          className="w-full bg-transparent border-none outline-none text-white text-[13px] px-[22px] py-4 placeholder:text-[#44403c]"
        />
      </div>
    </div>
  );
}

export default function Auth() {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const [showSplash, setShowSplash] = useState(true);
  const [mode, setMode] = useState('login');
  const [loading, setLoading] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [signupName, setSignupName] = useState('');
  const [signupEmail, setSignupEmail] = useState('');
  const [signupPassword, setSignupPassword] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!loginEmail.trim() || !loginPassword) { alert(t('auth.errEmailPwd')); return; }
    setLoading(true);
    try {
      const data = await login(loginEmail.trim().toLowerCase(), loginPassword);
      saveToken(data.access_token);
      saveUser({ user_id: data.user_id, email: data.email, name: data.name || '' });
      navigate('/community');
    } catch (err) {
      alert(err?.message ?? t('auth.errLogin'));
    } finally { setLoading(false); }
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    if (!signupName.trim()) { alert(t('auth.errName')); return; }
    if (!signupEmail.trim() || !signupPassword) { alert(t('auth.errEmailRequired')); return; }
    if (signupPassword.length < 6) { alert(t('auth.errPwdLength')); return; }
    setLoading(true);
    try {
      const data = await signup(signupEmail.trim().toLowerCase(), signupPassword, signupName.trim());
      saveToken(data.access_token);
      saveUser({ user_id: data.user_id, email: data.email, name: data.name || signupName.trim() });
      navigate('/dashboard');
    } catch (err) {
      alert(err?.message ?? t('auth.errSignup'));
    } finally { setLoading(false); }
  };

  const handleFinishSplash = useCallback(() => setShowSplash(false), []);

  if (showSplash) {
    return <SplashScreen onFinish={handleFinishSplash} />;
  }

  return (
    <div className="min-h-screen bg-black flex items-center justify-center px-6">
      <div className="w-full max-w-[440px]">

        {/* Branding */}
        <FadeIn delay={0}>
          <div className="text-center mb-10">
            <h1 className="text-[56px] font-black text-[#EB0003] uppercase italic tracking-[-2px] leading-none">
              {t('app.name')}
            </h1>
            <p className="text-[10px] font-bold text-[#78716c] uppercase tracking-[5px] mt-1.5">
              {t('app.tagline')}
            </p>
          </div>
        </FadeIn>

        {/* Auth Card */}
        <FadeIn delay={100}>
          <div className="relative border border-[#EB0003]/30 bg-black p-7 rounded-[32px] overflow-hidden shadow-[0_8px_32px_rgba(235,0,3,0.08)]">
            {/* Glow accents */}
            <div className="absolute w-[140px] h-[140px] rounded-full bg-[#EB0003]/8 -top-[50px] -left-[50px] pointer-events-none" />
            <div className="absolute w-[140px] h-[140px] rounded-full bg-[#EB0003]/8 -bottom-[50px] -right-[50px] pointer-events-none" />

            {/* Segmented Control */}
            <div className="flex bg-[#1c1917] rounded-full p-1 mb-7">
              {[['login', t('auth.login')], ['signup', t('auth.signup')]].map(([m, label]) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`flex-1 py-3 rounded-full text-[12px] font-bold uppercase tracking-wide cursor-pointer transition-all duration-200 border-none ${
                    mode === m
                      ? 'bg-[#EB0003] text-white shadow-[0_2px_8px_rgba(235,0,3,0.3)]'
                      : 'bg-transparent text-[#78716c]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Form */}
            <form onSubmit={mode === 'login' ? handleLogin : handleSignup} className="flex flex-col gap-5 mb-7">
              {mode === 'signup' && (
                <InputField id="signup-name" label={t('auth.fullName')} placeholder={t('auth.namePlaceholder')} value={signupName} onChange={setSignupName} />
              )}
              <InputField
                id={mode === 'login' ? 'login-email' : 'signup-email'}
                label={t('auth.email')} type="email" placeholder={t('auth.emailPlaceholder')}
                value={mode === 'login' ? loginEmail : signupEmail}
                onChange={mode === 'login' ? setLoginEmail : setSignupEmail}
              />
              <InputField
                id={mode === 'login' ? 'login-password' : 'signup-password'}
                label={t('auth.password')} type="password" placeholder="••••••••"
                value={mode === 'login' ? loginPassword : signupPassword}
                onChange={mode === 'login' ? setLoginPassword : setSignupPassword}
              />
              {mode === 'login' && (
                <div className="text-right">
                  <button type="button" className="text-[11px] font-black text-[#EB0003] uppercase tracking-wide cursor-pointer bg-transparent border-none">
                    {t('auth.forgotPassword')}
                  </button>
                </div>
              )}
              <button
                type="submit"
                disabled={loading}
                className={`bg-[#EB0003] text-white py-[18px] rounded-full text-[12px] font-black uppercase tracking-[3px] cursor-pointer border-none shadow-[0_4px_14px_rgba(235,0,3,0.4)] transition-opacity duration-200 ${loading ? 'opacity-60' : 'opacity-100 hover:opacity-90'}`}
              >
                {loading ? t('auth.loading') : mode === 'login' ? t('auth.login').toUpperCase() : t('auth.createAccount').toUpperCase()}
              </button>
            </form>

            {/* Divider */}
            <div className="flex items-center gap-3 mb-5">
              <div className="flex-1 h-px bg-[#292524]" />
              <span className="text-[9px] font-bold text-[#78716c] uppercase tracking-[2px]">{t('auth.orContinueWith')}</span>
              <div className="flex-1 h-px bg-[#292524]" />
            </div>

            {/* Social Buttons */}
            <div className="flex gap-3">
              {['Google', 'Facebook'].map((s) => (
                <button key={s} className="flex-1 flex items-center justify-center gap-2 border border-[#292524] py-[14px] rounded-full text-[11px] font-bold text-white uppercase tracking-wide cursor-pointer bg-transparent hover:border-[#78716c] transition-colors duration-200">
                  {s}
                </button>
              ))}
            </div>
          </div>
        </FadeIn>

        {/* Footer */}
        <FadeIn delay={200}>
          <div className="mt-8 text-center px-4">
            {mode === 'login' ? (
              <p className="text-[10px] text-[#78716c] uppercase tracking-wide leading-[1.8]">
                {t('auth.termsPrefix')}{' '}
                <span className="text-[#EB0003] font-black cursor-pointer">{t('auth.termsLink')}</span>{' '}{t('auth.and')}{' '}
                <span className="text-[#EB0003] font-black cursor-pointer">{t('auth.privacyLink')}</span>
              </p>
            ) : (
              <p className="text-[10px] text-[#78716c] uppercase tracking-wide">
                {t('auth.alreadyAccount')}{' '}
                <span className="text-[#EB0003] font-black cursor-pointer" onClick={() => setMode('login')}>{t('auth.login')}</span>
              </p>
            )}
          </div>
        </FadeIn>
      </div>
    </div>
  );
}